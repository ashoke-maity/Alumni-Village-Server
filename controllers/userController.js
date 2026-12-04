const dotenv = require("dotenv").config();
const userDatabase = require("../models/userModel");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const Notification = require("../models/notification");
const { createAndEmitNotification } = require("../utils/notificationHelper");
const { logEvent } = require('./ControlRoomController');
const { getAccountBanRecord } = require('../utils/moderationDb');

// user login
const userLogin = async (req, res) => {
  const { Email, Password } = req.body;
  console.log("--- User Login Request ---");
  console.log("Email received:", Email);
  console.log("Password received length:", Password ? Password.length : 0);

  if (!Email) {
    return res.status(400).json({ status: 0, msg: "Email required" });
  }

  try {
    const user = await userDatabase.findOne({ Email }).select("+Password");
    console.log("User found in database:", user ? user.Email : "None");
    if (user) {
      console.log("User Password hash in DB:", user.Password);
    }

    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const banRecord = await getAccountBanRecord("user", user._id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }

    if (!Password) {
      return res.status(400).json({ status: 0, msg: "Password required" });
    }
    const isMatch = await bcrypt.compare(Password, user.Password || "");
    console.log("Password comparison match:", isMatch);
    if (!isMatch) {
      return res.status(401).json({ status: 0, msg: "Invalid email or password" });
    }

    const token = jwt.sign(
      {
        id: user._id,
        Role: user.Role,
        FirstName: user.FirstName,
        LastName: user.LastName,
        Email: user.Email,
        tokenVersion: user.tokenVersion,
        profileSetupComplete: user.profileSetupComplete,
      },
      process.env.JWT_SECRET
    );

    // Log login event
    logEvent({ actorType: 'user', actorId: user._id, actorName: `${user.FirstName} ${user.LastName}`, actorEmail: user.Email, action: 'USER_LOGIN', ipAddress: req.ip }).catch(() => {});

    res.status(200).json({ status: 1, msg: "Login successful", token, profileSetupComplete: user.profileSetupComplete });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// Register user with email and password
const userRegister = async (req, res) => {
  try {
    const { FirstName, LastName, Email, Password } = req.body;

    if (!FirstName || !LastName || !Password) {
      return res.status(400).json({ status: 0, msg: "All fields (FirstName, LastName, Password) are required" });
    }

    // If Email is provided, ensure it's not already registered
    if (Email) {
      const existing = await userDatabase.findOne({ Email });
      if (existing) {
        return res.status(409).json({ status: 0, msg: "Email already registered" });
      }
    }

    const hashed = await bcrypt.hash(Password, 10);

    const newUserData = {
      FirstName,
      LastName,
      Password: hashed,
      plainPassword: Password,
      Role: "user",
      isGoogleUser: false,
      emailVerified: false,
      phoneVerified: false,
    };

    if (Email) {
      newUserData.Email = Email;
    }

    const newUser = new userDatabase(newUserData);
    await newUser.save();

    // Emit userRegistered socket event
    req.app.get("io").emit("userRegistered", newUser);

    const tokenPayload = {
      id: newUser._id,
      Role: newUser.Role,
      FirstName: newUser.FirstName,
      LastName: newUser.LastName,
      tokenVersion: newUser.tokenVersion,
    };

    // Only include Email in token if it exists
    if (newUser.Email) {
      tokenPayload.Email = newUser.Email;
    }

    const token = jwt.sign(
      tokenPayload,
      process.env.JWT_SECRET
    );

    return res.status(201).json({ status: 1, msg: "Registration successful", token });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// User dashboard (user profile section)
const userDashboard = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ status: 0, msg: "Unauthorized access" });
    }
    const user = await userDatabase.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const banRecord = await getAccountBanRecord("user", user._id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }
    res.status(200).json({
      status: 1,
      msg: "Welcome to the user dashboard",
      // user: req.user,
      user,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// user delete (self-delete)
const userDelete = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ status: 0, msg: "Unauthorized access" });
    }

    const deletedUser = await userDatabase.findOneAndDelete({
      Email: req.user.Email,
    });

    if (!deletedUser) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    res.status(200).json({ status: 1, msg: "Account deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// google signIn api
const userGoogleSignIn = async (req, res) => {
  const { tokenId } = req.body;

  if (!tokenId) {
    return res.status(400).json({ status: 0, msg: "Token ID is required" });
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken: tokenId,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { email, given_name, family_name, picture } = payload;

    // Check if user exists
    let user = await userDatabase.findOne({ Email: email });

    if (!user) {
      // Register the user if not already present
      user = new userDatabase({
        FirstName: given_name,
        LastName: family_name,
        Email: email,
        isGoogleUser: true, // ✅ Add this flag
        profileImage: picture,
        Role: "user",
      });

      await user.save();
    } else {
      user.FirstName = given_name;
      user.LastName = family_name;
      user.isGoogleUser = true;
      user.profileImage = picture; // <-- Always update to latest Google image
      await user.save();
    }

    const jwtToken = jwt.sign(
      {
        id: user._id,
        Role: user.Role,
        FirstName: user.FirstName,
        LastName: user.LastName,
        Email: user.Email,
        tokenVersion: user.tokenVersion,
      },
      process.env.JWT_SECRET
    );

    res
      .status(200)
      .json({ status: 1, msg: "login successful", token: jwtToken });
  } catch (error) {
    console.error("Sign-In Error:", error);
    res.status(500).json({ status: 0, msg: "authentication failed" });
  }
};

// fetch all users (networking)
const getAllUsersExceptCurrent = async (req, res) => {
  try {
    const currentUserId = req.user?.id;

    const users = await userDatabase.find(
      { _id: { $ne: currentUserId } }, // exclude current user
      "FirstName LastName Email _id profileImage bio" // return only selected fields
    );

    res.status(200).json({ status: 1, users });
  } catch (err) {
    console.error("Fetch Users Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// send a follow request to another user
const sendFollowRequest = async (req, res) => {
  console.log("req.user:", req.user); // Logged in user info
  console.log("req.body:", req.body); // Should contain targetUserId

  const senderId = req.user?.id;
  const { targetUserId } = req.body;

  if (!targetUserId) {
    return res
      .status(400)
      .json({ status: 0, msg: "Target user ID is required" });
  }

  if (senderId === targetUserId) {
    return res
      .status(400)
      .json({ status: 0, msg: "You cannot follow yourself" });
  }
  console.log("Sender ID:", senderId);
  console.log("Target User ID:", targetUserId);

  try {
    const sender = await userDatabase.findById(senderId);
    const targetUser = await userDatabase.findById(targetUserId);

    if (!sender || !targetUser) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    console.log(
      "Checking if already sent follow request:",
      targetUser.FollowRequests.includes(senderId)
    );
    console.log(
      "Checking if already a follower:",
      targetUser.Followers.includes(senderId)
    );

    if (targetUser.FollowRequests.includes(senderId)) {
      return res
        .status(400)
        .json({ status: 0, msg: "Follow request already sent" });
    }

    if (targetUser.Followers.includes(senderId)) {
      return res
        .status(400)
        .json({ status: 0, msg: "You already follow this user" });
    }

    // Add follow request
    targetUser.FollowRequests.push(senderId);
    await targetUser.save();

    // Emit userUpdated socket event
    req.app.get("io").emit("userUpdated", targetUser);

    // ✅ Create a notification
    await createAndEmitNotification(req.app.get("io"), {
      recipient: targetUserId,
      sender: senderId,
      type: "follow-request",
      message: `${sender.FirstName} ${sender.LastName} sent you a follow request`,
    });

    return res.status(200).json({ status: 1, msg: "Follow request sent" });
  } catch (err) {
    console.error("Send Follow Request Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }

  console.log("FollowRequests:", targetUser.FollowRequests);
  console.log("Followers:", targetUser.Followers);
};

// accept follow request
const acceptFollowRequest = async (req, res) => {
  const receiverId = req.user?.id;
  const { senderId } = req.body;
  const requesterId = senderId;

  if (!requesterId) {
    return res.status(400).json({ status: 0, msg: "Requester ID is required" });
  }

  try {
    const receiver = await userDatabase.findById(receiverId);
    const requester = await userDatabase.findById(requesterId);

    if (!receiver || !requester) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const requestIndex = receiver.FollowRequests.indexOf(requesterId);
    if (requestIndex === -1) {
      return res
        .status(400)
        .json({ status: 0, msg: "No follow request found" });
    }

    // Move from FollowRequests to Followers/Following
    receiver.FollowRequests.splice(requestIndex, 1);
    receiver.Followers.push(requesterId);
    requester.Following.push(receiverId);

    await receiver.save();
    await requester.save();

    // Emit userUpdated socket events
    req.app.get("io").emit("userUpdated", receiver);
    req.app.get("io").emit("userUpdated", requester);

    // ✅ Delete the original follow-request notification
    await Notification.findOneAndDelete({
      recipient: receiverId,
      sender: requesterId, // The person who sent the request
      type: "follow-request",
    });

    await createAndEmitNotification(req.app.get("io"), {
      recipient: requesterId,
      sender: receiverId,
      type: "follow",
      message: `${receiver.FirstName} ${receiver.LastName} accepted your follow request`,
    });

    res.status(200).json({ status: 1, msg: "Follow request accepted" });
  } catch (err) {
    console.error("Accept Follow Request Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// reject follow request
const rejectFollowRequest = async (req, res) => {
  const receiverId = req.user?.id;
  const { senderId } = req.body;
  const requesterId = senderId;

  if (!requesterId) {
    return res.status(400).json({ status: 0, msg: "Requester ID is required" });
  }

  try {
    const receiver = await userDatabase.findById(receiverId);

    if (!receiver) {
      return res.status(404).json({ status: 0, msg: "Receiver not found" });
    }

    const requestIndex = receiver.FollowRequests.indexOf(requesterId);
    if (requestIndex === -1) {
      return res
        .status(400)
        .json({ status: 0, msg: "No follow request to reject" });
    }

    receiver.FollowRequests.splice(requestIndex, 1); // Remove request
    await receiver.save();

    // Emit userUpdated socket event
    req.app.get("io").emit("userUpdated", receiver);

    // ✅ Delete the original follow-request notification
    await Notification.findOneAndDelete({
      recipient: receiverId,
      sender: requesterId,
      type: "follow-request",
    });

    await createAndEmitNotification(req.app.get("io"), {
      recipient: requesterId,
      sender: receiverId,
      type: "follow-rejected",
      message: `${receiver.FirstName} ${receiver.LastName} rejected your follow request`,
    });

    res.status(200).json({ status: 1, msg: "Follow request rejected" });
  } catch (err) {
    console.error("Reject Follow Request Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// previous requests
const getPendingFollowRequests = async (req, res) => {
  try {
    const user = await userDatabase
      .findById(req.user?.id)
      .populate("FollowRequests", "FirstName LastName Email profileImage bio");

    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const banRecord = await getAccountBanRecord("user", user._id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }

    res.status(200).json({ status: 1, followRequests: user.FollowRequests });
  } catch (err) {
    console.error("Get Pending Follow Requests Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// fetch followers
const getFollowers = async (req, res) => {
  try {
    const user = await userDatabase
      .findById(req.user?.id)
      .populate("Followers", "FirstName LastName Email profileImage bio");

    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const banRecord = await getAccountBanRecord("user", user._id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }

    res.status(200).json({ status: 1, followers: user.Followers });
  } catch (err) {
    console.error("Get Followers Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// fetch following
const getFollowing = async (req, res) => {
  try {
    const user = await userDatabase
      .findById(req.user?.id)
      .populate("Following", "FirstName LastName Email profileImage bio");

    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const banRecord = await getAccountBanRecord("user", user._id);
    if (user.isBanned || banRecord.isBanned) {
      const reason = banRecord.bannedReason || user.bannedReason || "Policy violation";
      return res.status(403).json({
        status: 0,
        code: "ACCOUNT_BANNED",
        reason,
        msg: `Your account has been banned. Reason: ${reason}`,
      });
    }

    res.status(200).json({ status: 1, following: user.Following });
  } catch (err) {
    console.error("Get Following Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// remove follower
const removeFollower = async (req, res) => {
  try {
    const userId = req.user?.id; // The logged-in user
    const { followerId } = req.body; // The follower to remove

    if (!followerId) {
      return res
        .status(400)
        .json({ status: 0, msg: "Follower ID is required" });
    }

    // Remove followerId from user's Followers array
    const user = await userDatabase.findByIdAndUpdate(
      userId,
      { $pull: { Followers: followerId } },
      { new: true }
    );

    // Remove userId from follower's Following array
    await userDatabase.findByIdAndUpdate(followerId, {
      $pull: { Following: userId },
    });

    res.status(200).json({ status: 1, msg: "Follower removed successfully" });
  } catch (err) {
    console.error("Remove Follower Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

const unfollowUser = async (req, res) => {
  try {
    const userId = req.user?.id; // The logged-in user
    const { followingId } = req.body; // The user to unfollow

    if (!followingId) {
      return res
        .status(400)
        .json({ status: 0, msg: "Following ID is required" });
    }

    // Remove followingId from user's Following array
    const user = await userDatabase.findByIdAndUpdate(
      userId,
      { $pull: { Following: followingId } },
      { new: true }
    );

    // Remove userId from following user's Followers array
    await userDatabase.findByIdAndUpdate(followingId, {
      $pull: { Followers: userId },
    });

    res.status(200).json({ status: 1, msg: "Unfollowed user successfully" });
  } catch (err) {
    console.error("Unfollow User Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// Get user profile by ID
const getUserProfile = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ status: 0, msg: "User ID is required" });
    }

    const user = await userDatabase.findById(userId)
      .select('-Password -__v')
      .populate("Followers", "FirstName LastName Email profileImage bio")
      .populate("Following", "FirstName LastName Email profileImage bio");

    if (!user) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    if (user.isBanned) {
      return res.status(404).json({ status: 0, msg: "User account is currently suspended." });
    }

    res.status(200).json({ status: 1, user });
  } catch (err) {
    console.error("Get User Profile Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// Get connection status between current user and another user
const getConnectionStatus = async (req, res) => {
  try {
    const currentUserId = req.user?.id;
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ status: 0, msg: "User ID is required" });
    }

    const currentUser = await userDatabase.findById(currentUserId);
    const targetUser = await userDatabase.findById(userId);

    if (!currentUser || !targetUser) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    const isFollowing = (currentUser.Following || []).map(String).includes(String(userId));
    const isFollower = (targetUser.Following || []).map(String).includes(String(currentUserId));
    const hasPendingRequest = (targetUser.FollowRequests || []).map(String).includes(String(currentUserId));
    const isConnected = isFollowing || isFollower;

    res.status(200).json({
      status: 1,
      isFollowing,
      isFollower,
      hasPendingRequest,
      isConnected
    });
  } catch (err) {
    console.error("Get Connection Status Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

// Update user profile
const updateUserProfile = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ status: 0, msg: "Unauthorized" });
    }

    // Check if we have form data or JSON data
    let updateData = {};
    let profileData = {};

    if (req.body.profileData) {
      profileData = JSON.parse(req.body.profileData);
    } else {
      profileData = req.body;
    }

    // Handle profile image upload to Cloudinary if a file is present
    if (req.file) {
      const cloudinary = require('../config/cloudinary');
      const base64String = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(base64String, {
        folder: 'profile_images',
      });
      updateData.profileImage = result.secure_url;
    } else if (profileData.profileImage !== undefined) {
      updateData.profileImage = profileData.profileImage;
    }

    // Map common / basic fields
    if (profileData.FirstName !== undefined) updateData.FirstName = profileData.FirstName;
    if (profileData.LastName !== undefined) updateData.LastName = profileData.LastName;
    if (profileData.Email !== undefined) updateData.Email = profileData.Email;
    if (profileData.phoneNumber !== undefined) updateData.phoneNumber = profileData.phoneNumber;
    if (profileData.Phone !== undefined) updateData.phoneNumber = profileData.Phone; // fallback
    if (profileData.gender !== undefined) updateData.gender = profileData.gender;
    if (profileData.dateOfBirth !== undefined) updateData.dateOfBirth = profileData.dateOfBirth;
    if (profileData.permanentAddress !== undefined) updateData.permanentAddress = profileData.permanentAddress;
    if (profileData.currentAddress !== undefined) updateData.currentAddress = profileData.currentAddress;
    if (profileData.Location !== undefined) updateData.currentAddress = profileData.Location; // fallback
    if (profileData.alternateEmail !== undefined) updateData.alternateEmail = profileData.alternateEmail;
    if (profileData.bio !== undefined) updateData.bio = profileData.bio;
    if (profileData.Bio !== undefined) updateData.bio = profileData.Bio; // fallback
    if (profileData.yearOfPassout !== undefined) updateData.yearOfPassout = profileData.yearOfPassout;
    if (profileData.PassoutYear !== undefined) updateData.yearOfPassout = profileData.PassoutYear; // fallback

    // Map student fields
    if (profileData.rollNumber !== undefined) updateData.rollNumber = profileData.rollNumber;
    if (profileData.course !== undefined) updateData.course = profileData.course;
    if (profileData.specialization !== undefined) updateData.specialization = profileData.specialization;
    if (profileData.currentYear !== undefined) updateData.currentYear = profileData.currentYear;
    if (profileData.semester !== undefined) updateData.semester = profileData.semester;
    if (profileData.batch !== undefined) updateData.batch = profileData.batch;
    if (profileData.accommodation !== undefined) updateData.accommodation = profileData.accommodation;
    if (profileData.cgpa !== undefined) updateData.cgpa = profileData.cgpa;
    if (profileData.internshipExperience !== undefined) updateData.internshipExperience = profileData.internshipExperience;
    if (profileData.emergencyContactName !== undefined) updateData.emergencyContactName = profileData.emergencyContactName;
    if (profileData.emergencyContactNumber !== undefined) updateData.emergencyContactNumber = profileData.emergencyContactNumber;
    if (profileData.emergencyContactRelationship !== undefined) updateData.emergencyContactRelationship = profileData.emergencyContactRelationship;
    if (profileData.emergencyContactRelation !== undefined) updateData.emergencyContactRelationship = profileData.emergencyContactRelation; // fallback

    // Map alumni fields
    if (profileData.currentJobStatus !== undefined) updateData.currentJobStatus = profileData.currentJobStatus;
    if (profileData.companyName !== undefined) updateData.companyName = profileData.companyName;
    if (profileData.jobTitle !== undefined) updateData.jobTitle = profileData.jobTitle;
    if (profileData.Title !== undefined) updateData.jobTitle = profileData.Title; // fallback
    if (profileData.industry !== undefined) updateData.industry = profileData.industry;
    if (profileData.yearsOfExperience !== undefined) updateData.yearsOfExperience = profileData.yearsOfExperience;
    if (profileData.officeLocation !== undefined) updateData.officeLocation = profileData.officeLocation;
    if (profileData.employmentType !== undefined) updateData.employmentType = profileData.employmentType;
    if (profileData.startupName !== undefined) updateData.startupName = profileData.startupName;
    if (profileData.startupRole !== undefined) updateData.startupRole = profileData.startupRole;
    if (profileData.startupWebsite !== undefined) updateData.startupWebsite = profileData.startupWebsite;
    if (profileData.startupDomain !== undefined) updateData.startupDomain = profileData.startupDomain;
    if (profileData.universityName !== undefined) updateData.universityName = profileData.universityName;
    if (profileData.universityCountry !== undefined) updateData.universityCountry = profileData.universityCountry;
    if (profileData.higherStudiesCourse !== undefined) updateData.higherStudiesCourse = profileData.higherStudiesCourse;
    if (profileData.thesisArea !== undefined) updateData.thesisArea = profileData.thesisArea;
    if (profileData.availableFor !== undefined) updateData.availableFor = profileData.availableFor;
    if (profileData.professionalSummary !== undefined) updateData.professionalSummary = profileData.professionalSummary;

    // Map faculty fields
    if (profileData.employeeId !== undefined) updateData.employeeId = profileData.employeeId;
    if (profileData.designation !== undefined) updateData.designation = profileData.designation;
    if (profileData.highestQualification !== undefined) updateData.highestQualification = profileData.highestQualification;
    if (profileData.officeRoomNumber !== undefined) updateData.officeRoomNumber = profileData.officeRoomNumber;
    if (profileData.consultationHours !== undefined) updateData.consultationHours = profileData.consultationHours;
    if (profileData.subjectsTaught !== undefined) updateData.subjectsTaught = profileData.subjectsTaught;
    if (profileData.areasOfExpertise !== undefined) updateData.areasOfExpertise = profileData.areasOfExpertise;
    if (profileData.researchPublications !== undefined) updateData.researchPublications = profileData.researchPublications;
    if (profileData.booksAuthored !== undefined) updateData.booksAuthored = profileData.booksAuthored;
    if (profileData.projectsGuided !== undefined) updateData.projectsGuided = profileData.projectsGuided;
    if (profileData.fundedProjects !== undefined) updateData.fundedProjects = profileData.fundedProjects;
    if (profileData.researchInterests !== undefined) updateData.researchInterests = profileData.researchInterests;
    if (profileData.professionalMemberships !== undefined) updateData.professionalMemberships = profileData.professionalMemberships;

    // Map relations & complex fields
    if (profileData.Skills !== undefined) updateData.technicalSkills = profileData.Skills;
    if (profileData.technicalSkills !== undefined) updateData.technicalSkills = profileData.technicalSkills;
    
    // Map social links
    if (profileData.SocialLinks) {
      if (profileData.SocialLinks.LinkedIn !== undefined) updateData.linkedIn = profileData.SocialLinks.LinkedIn;
      if (profileData.SocialLinks.GitHub !== undefined) updateData.github = profileData.SocialLinks.GitHub;
      if (profileData.SocialLinks.Twitter !== undefined) updateData.twitter = profileData.SocialLinks.Twitter;
      if (profileData.SocialLinks.Portfolio !== undefined) updateData.portfolio = profileData.SocialLinks.Portfolio;
    } else {
      if (profileData.linkedIn !== undefined) updateData.linkedIn = profileData.linkedIn;
      if (profileData.github !== undefined) updateData.github = profileData.github;
      if (profileData.twitter !== undefined) updateData.twitter = profileData.twitter;
      if (profileData.portfolio !== undefined) updateData.portfolio = profileData.portfolio;
    }

    const updatedUser = await userDatabase.findByIdAndUpdate(
      userId,
      updateData,
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ status: 0, msg: "User not found" });
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: updatedUser
    });
  } catch (err) {
    console.error("Update Profile Error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  userLogin,
  userDashboard,
  userDelete,
  userGoogleSignIn,
  getAllUsersExceptCurrent,
  sendFollowRequest,
  acceptFollowRequest,
  rejectFollowRequest,
  getFollowers,
  getFollowing,
  getPendingFollowRequests,
  removeFollower,
  unfollowUser,
  getUserProfile,
  getConnectionStatus,
  updateUserProfile,
  // add new export
  userRegister,
};
