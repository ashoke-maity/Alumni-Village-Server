const dotenv = require("dotenv").config();
const adminDatabase = require("../models/adminModel");
const cloudinary = require("../config/cloudinary");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const generateComplexPassword = require('../utils/passwordGenerator');
const { logEvent } = require('./ControlRoomController');
const { getAccountBanRecord } = require('../utils/moderationDb');

// login
const adminLogin = async (req, res) => {
  try {
    const { AdminID, Email, Password } = req.body;

    let admin;

    // Check if login is by email or AdminID
    if (Email) {
      admin = await adminDatabase.findOne({ Email: Email.toLowerCase() });
    } else if (AdminID) {
      admin = await adminDatabase.findOne({ AdminID });
    } else {
      return res.status(400).json({
        status: 0,
        msg: "Please provide either AdminID or Email",
      });
    }

    if (!admin) {
      return res.status(404).json({
        status: 0,
        msg: "Admin not found!",
      });
    }

    const banRecord = await getAccountBanRecord('admin', admin._id);
    if (admin.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || admin.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your admin account has been banned. Reason: ${reason}`,
      });
    }

    const isMatch = await bcrypt.compare(Password, admin.Password);
    if (!isMatch) {
      return res.status(400).json({
        status: 0,
        msg: "Invalid Credentials",
      });
    }

    // Update online status
    admin.isOnline = true;
    admin.lastSeen = null;
    await admin.save();

    const token = jwt.sign(
      { id: admin._id, Role: admin.Role, tokenVersion: admin.tokenVersion },
      process.env.JWT_SECRET
    );

    // Log admin login
    logEvent({ actorType: 'admin', actorId: admin._id, actorName: `${admin.FirstName} ${admin.LastName}`, actorEmail: admin.Email, action: 'ADMIN_LOGIN', ipAddress: req.ip }).catch(() => {});

    res.status(200).json({
      status: 1,
      token,
      admin: {
        id: admin._id,
        firstName: admin.FirstName,
        lastName: admin.LastName,
        email: admin.Email,
        adminID: admin.AdminID,
        useEmailLogin: admin.useEmailLogin
      }
    });
  } catch (error) {
    console.error("Admin login error:", error);
    res.status(500).json({
      status: 0,
      msg: "Something went wrong!",
    });
  }
};

// register
const adminRegistration = async (req, res) => {
  try {
    const { FirstName, LastName, Email } = req.body;
    // 1. Generate a strong one-time password
    const rawPassword = generateComplexPassword();
    // 2. Hash the password
    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    // 3. Prepare admin entity
    const adminEntity = {
      FirstName,
      LastName,
      Email,
      Password: hashedPassword,
      plainPassword: rawPassword,
    };
    // 4. Save admin to DB
    const admin = new adminDatabase(adminEntity);
    const adminData = await admin.save();
    // 5. Send credentials email - REMOVED as per request to remove unnecessary invitations
    // await sendAdminCredentials({
    //   to: Email,
    //   name: `${ FirstName } ${ LastName } `,
    //   adminID: adminData.AdminID,
    //   password: rawPassword,
    // });
    res.send({
      msg: "Admin registered successfully.",
      adminData,
      tempPassword: rawPassword // Returning it here since email is removed
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({ msg: "Registration failed." });
  }
};

// admin dashboard
const adminDashboard = async (req, res) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ status: 0, msg: "Unauthorized access" });
    }

    res.status(200).json({
      status: 1,
      msg: `Welcome, ${req.admin.FirstName} ${req.admin.LastName} `,
      admin: req.admin,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// change admin password
const changeAdminPassword = async (req, res) => {
  try {
    const adminId = req.admin.id;
    const { currentPassword, newPassword } = req.body;
    const file = req.file; // multer puts the file here

    const admin = await adminDatabase.findById(adminId);
    if (!admin) return res.status(404).json({ msg: "Admin not found" });

    const isMatch = await bcrypt.compare(currentPassword, admin.Password);
    if (!isMatch) return res.status(400).json({ msg: "Current password is incorrect" });

    // If a file is uploaded
    if (file) {
      try {
        // Convert buffer to base64 string and prepare data URI for Cloudinary
        const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;

        const uploadRes = await cloudinary.uploader.upload(dataUri, {
          folder: "admin_profiles",
          public_id: `${admin.AdminID}_profile`,
          overwrite: true,
        });
        admin.ProfileImage = uploadRes.secure_url;
      } catch (uploadErr) {
        console.error("Cloudinary Upload Error:", uploadErr);
        return res.status(500).json({ msg: "Image upload failed" });
      }
    }

    // Update password
    if (newPassword) {
      admin.Password = await bcrypt.hash(newPassword, 10);
      admin.plainPassword = newPassword;
    }
    await admin.save();
    res.status(200).json({ msg: "Password and profile image updated successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ msg: "Server error" });
  }
};



// admin profile-update
const adminProfileUpdate = async (req, res) => {
  try {
    const adminId = req.admin.id; // assuming you have admin from auth middleware
    const { FirstName, LastName } = req.body;
    const file = req.file; // multer file

    // Find admin in DB
    const admin = await adminDatabase.findById(adminId);
    if (!admin) {
      return res.status(404).json({ msg: "Admin not found" });
    }

    // Update fields
    if (FirstName) admin.FirstName = FirstName;
    if (LastName) admin.LastName = LastName;

    // Handle profile image upload if file provided
    if (file) {
      try {
        const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const uploadRes = await cloudinary.uploader.upload(dataUri, {
          folder: "admin_profiles",
          public_id: `${admin.AdminID}_profile`,
          overwrite: true,
        });
        admin.ProfileImage = uploadRes.secure_url;
      } catch (uploadErr) {
        console.error("Cloudinary Upload Error:", uploadErr);
        return res.status(500).json({ msg: "Image upload failed" });
      }
    }

    await admin.save();

    res.status(200).json({
      msg: "Profile updated successfully",
      admin: {
        FirstName: admin.FirstName,
        LastName: admin.LastName,
        ProfileImage: admin.ProfileImage,
      },
    });
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ msg: "Failed to update profile." });
  }
};

// profile image deletion
const deleteAdminProfileImage = async (req, res) => {
  try {
    const adminId = req.admin.id;
    const admin = await adminDatabase.findById(adminId);
    if (!admin) {
      return res.status(404).json({ msg: "Admin not found" });
    }

    const publicId = `admin_profiles / ${admin.AdminID} _profile`;

    // Call Cloudinary to delete the image
    const result = await cloudinary.uploader.destroy(publicId);

    if (result.result !== "ok" && result.result !== "not found") {
      // "not found" means image already doesn't exist, so still can continue
      return res.status(500).json({ msg: "Failed to delete image from Cloudinary" });
    }

    // Remove profile image URL from admin in DB
    admin.ProfileImage = null;
    await admin.save();

    res.status(200).json({ msg: "Profile image deleted successfully" });
  } catch (error) {
    console.error("Delete profile image error:", error);
    res.status(500).json({ msg: "Failed to delete profile image" });
  }
};

// logout
const adminLogout = async (req, res) => {
  try {
    const adminId = req.admin._id;
    // Increment tokenVersion to invalidate all previous tokens
    await adminDatabase.findByIdAndUpdate(adminId, {
      isOnline: false,
      lastSeen: new Date(),
      $inc: { tokenVersion: 1 }
    });
    res.status(200).json({
      status: 1,
      msg: "Logged out successfully"
    });
  } catch (error) {
    console.error("Admin logout error:", error);
    res.status(500).json({
      status: 0,
      msg: "Something went wrong!",
    });
  }
};

module.exports = {
  adminLogin,
  adminRegistration,
  adminDashboard,
  changeAdminPassword,

  adminProfileUpdate,
  deleteAdminProfileImage,
  adminLogout,
};
