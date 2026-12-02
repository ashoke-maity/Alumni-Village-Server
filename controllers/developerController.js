const dotenv = require("dotenv").config();
const developerDatabase = require("../models/developerModel");
const cloudinary = require("../config/cloudinary");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const generateComplexPassword = require('../utils/passwordGenerator');
const { logEvent } = require('./ControlRoomController');

// login
const developerLogin = async (req, res) => {
  try {
    const { DeveloperID, Email, Password } = req.body;

    let developer;

    // Check if login is by email or DeveloperID
    if (Email) {
      developer = await developerDatabase.findOne({ Email: Email.toLowerCase() });
    } else if (DeveloperID) {
      developer = await developerDatabase.findOne({ DeveloperID });
    } else {
      return res.status(400).json({
        status: 0,
        msg: "Please provide either DeveloperID or Email",
      });
    }

    if (!developer) {
      return res.status(404).json({
        status: 0,
        msg: "Developer not found!",
      });
    }

    const isMatch = await bcrypt.compare(Password, developer.Password);
    if (!isMatch) {
      return res.status(400).json({
        status: 0,
        msg: "Invalid Credentials",
      });
    }

    // Update online status
    developer.isOnline = true;
    developer.lastSeen = null;
    await developer.save();

    const token = jwt.sign(
      { id: developer._id, Role: developer.Role, tokenVersion: developer.tokenVersion },
      process.env.JWT_SECRET
    );

    // Log superadmin login
    logEvent({ actorType: 'superadmin', actorId: developer._id, actorName: `${developer.FirstName} ${developer.LastName}`, actorEmail: developer.Email, action: 'SUPERADMIN_LOGIN', ipAddress: req.ip }).catch(() => {});

    res.status(200).json({
      status: 1,
      token,
      admin: { // Keeping key as 'admin' for frontend compatibility if needed, but ideally should be 'developer'
        id: developer._id,
        firstName: developer.FirstName,
        lastName: developer.LastName,
        email: developer.Email,
        adminID: developer.DeveloperID, // Mapping DeveloperID to adminID prop for frontend generic usage
        useEmailLogin: developer.useEmailLogin,
        Role: developer.Role
      }
    });
  } catch (error) {
    console.error("Developer login error:", error);
    res.status(500).json({
      status: 0,
      msg: "Something went wrong!",
    });
  }
};

// register
const developerRegistration = async (req, res) => {
  try {
    const { FirstName, LastName, Email, Password } = req.body;

    let finalPassword;
    let tempPassword = null;

    if (Password) {
      finalPassword = Password;
    } else {
      finalPassword = generateComplexPassword();
      tempPassword = finalPassword;
    }

    // 2. Hash the password
    const hashedPassword = await bcrypt.hash(finalPassword, 10);
    // 3. Prepare developer entity
    const developerEntity = {
      FirstName,
      LastName,
      Email,
      Password: hashedPassword,
      Role: "developer",
    };
    // 4. Save developer to DB
    const developer = new developerDatabase(developerEntity);
    const developerData = await developer.save();

    // Response
    const responseData = {
      msg: "Developer registered successfully.",
      developerData,
    };

    if (tempPassword) {
      responseData.tempPassword = tempPassword;
    }

    res.send(responseData);
  } catch (error) {
    console.error(error);
    res.status(500).send({ msg: "Registration failed." });
  }
};

// developer dashboard
const developerDashboard = async (req, res) => {
  try {
    if (!req.developer) {
      return res.status(401).json({ status: 0, msg: "Unauthorized access" });
    }

    res.status(200).json({
      status: 1,
      msg: `Welcome, ${req.developer.FirstName} ${req.developer.LastName} `,
      admin: req.developer, // Returning as 'admin' to reuse frontend code expecting 'admin' key
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// change developer password
const changeDeveloperPassword = async (req, res) => {
  try {
    const developerId = req.developer.id;
    const { currentPassword, newPassword } = req.body;
    const file = req.file; // multer puts the file here

    const developer = await developerDatabase.findById(developerId);
    if (!developer) return res.status(404).json({ msg: "Developer not found" });

    const isMatch = await bcrypt.compare(currentPassword, developer.Password);
    if (!isMatch) return res.status(400).json({ msg: "Current password is incorrect" });

    // If a file is uploaded
    if (file) {
      try {
        // Convert buffer to base64 string and prepare data URI for Cloudinary
        const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const uploadRes = await cloudinary.uploader.upload(dataUri, {
          folder: "developer_profiles",
          public_id: `${developer.DeveloperID}_profile`,
          overwrite: true,
        });
        developer.ProfileImage = uploadRes.secure_url;
      } catch (uploadErr) {
        console.error("Cloudinary Upload Error:", uploadErr);
        return res.status(500).json({ msg: "Image upload failed" });
      }
    }

    // Update password
    if (newPassword) {
      developer.Password = await bcrypt.hash(newPassword, 10);
    }
    await developer.save();
    res.status(200).json({ msg: "Password and profile image updated successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ msg: "Server error" });
  }
};



// developer profile-update
const developerProfileUpdate = async (req, res) => {
  try {
    const developerId = req.developer.id; // assuming you have developer from auth middleware
    const { FirstName, LastName } = req.body;
    const file = req.file; // multer file

    // Find developer in DB
    const developer = await developerDatabase.findById(developerId);
    if (!developer) {
      return res.status(404).json({ msg: "Developer not found" });
    }

    // Update fields
    if (FirstName) developer.FirstName = FirstName;
    if (LastName) developer.LastName = LastName;

    // Handle profile image upload if file provided
    if (file) {
      try {
        const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const uploadRes = await cloudinary.uploader.upload(dataUri, {
          folder: "developer_profiles",
          public_id: `${developer.DeveloperID}_profile`,
          overwrite: true,
        });
        developer.ProfileImage = uploadRes.secure_url;
      } catch (uploadErr) {
        console.error("Cloudinary Upload Error:", uploadErr);
        return res.status(500).json({ msg: "Image upload failed" });
      }
    }

    await developer.save();

    res.status(200).json({
      msg: "Profile updated successfully",
      admin: { // Reusing 'admin' key for frontend compatibility
        FirstName: developer.FirstName,
        LastName: developer.LastName,
        ProfileImage: developer.ProfileImage,
      },
    });
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ msg: "Failed to update profile." });
  }
};

// profile image deletion
const deleteDeveloperProfileImage = async (req, res) => {
  try {
    const developerId = req.developer.id;
    const developer = await developerDatabase.findById(developerId);
    if (!developer) {
      return res.status(404).json({ msg: "Developer not found" });
    }

    const publicId = `developer_profiles/${developer.DeveloperID}_profile`;

    // Call Cloudinary to delete the image
    const result = await cloudinary.uploader.destroy(publicId);

    if (result.result !== "ok" && result.result !== "not found") {
      // "not found" means image already doesn't exist, so still can continue
      return res.status(500).json({ msg: "Failed to delete image from Cloudinary" });
    }

    // Remove profile image URL from developer in DB
    developer.ProfileImage = null;
    await developer.save();

    res.status(200).json({ msg: "Profile image deleted successfully" });
  } catch (error) {
    console.error("Delete profile image error:", error);
    res.status(500).json({ msg: "Failed to delete profile image" });
  }
};

// get all developers
const getAllDevelopers = async (req, res) => {
  try {
    const developers = await developerDatabase.find({}, {
      _id: 1,
      FirstName: 1,
      LastName: 1,
      DeveloperID: 1,
      Email: 1,
      isOnline: 1,
      createdAt: 1,
      ProfileImage: 1
    });

    res.status(200).json({
      status: 1,
      developers
    });
  } catch (error) {
    console.error("Get all developers error:", error);
    res.status(500).json({
      status: 0,
      msg: "Failed to fetch developers",
    });
  }
};

// logout
const developerLogout = async (req, res) => {
  try {
    const developerId = req.developer._id;
    // Increment tokenVersion to invalidate all previous tokens
    await developerDatabase.findByIdAndUpdate(developerId, {
      isOnline: false,
      lastSeen: new Date(),
      $inc: { tokenVersion: 1 }
    });
    res.status(200).json({
      status: 1,
      msg: "Logged out successfully"
    });
  } catch (error) {
    console.error("Developer logout error:", error);
    res.status(500).json({
      status: 0,
      msg: "Something went wrong!",
    });
  }
};

module.exports = {
  developerLogin,
  developerRegistration,
  developerDashboard,
  changeDeveloperPassword,

  developerProfileUpdate,
  deleteDeveloperProfileImage,
  developerLogout,
  getAllDevelopers,
};
