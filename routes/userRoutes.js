const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");

// Configure multer for file uploads in memory (uploaded to Cloudinary)
const storage = multer.memoryStorage();

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB file size limit
  fileFilter: function (req, file, cb) {
    const filetypes = /jpeg|jpg|png|gif/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error("Only images are allowed"));
    }
  }
});

const {
  userLogin,
  userDashboard,
  userDelete,
  // userGoogleSignIn removed
  
  // other controllers
  getAllUsersExceptCurrent,
  sendFollowRequest,
  acceptFollowRequest,
  rejectFollowRequest,
  getPendingFollowRequests,
  getFollowers,
  getFollowing,
  removeFollower,
  unfollowUser,
  getUserProfile,
  getConnectionStatus,
  updateUserProfile,
  userRegister,
} = require("../controllers/userController");
const { setupProfile } = require("../controllers/profileSetupController");
const verifyUserToken = require("../middlewares/userAuthMiddleware");
const { getUserActivities } = require("../controllers/UserPostController");
const { requireControl } = require("../middlewares/systemControlMiddleware");
const checkProfileControl = requireControl("user_profile_updates_enabled", "Profile editing has been temporarily disabled by the Super Admin.");

// register
router.post("/user/register", requireControl("user_registration_enabled", "New user registrations are temporarily disabled by the Super Admin."), userRegister);

// login
router.post("/user/login", requireControl("user_login_enabled", "User login is temporarily disabled by the Super Admin."), userLogin);

// Google Sign-In
// router.post("/user/google-signin", userGoogleSignIn);

// Profile setup (protected)
router.post("/user/setup-profile", verifyUserToken, checkProfileControl, setupProfile);

// user dashboard (profile section)
router.get("/user/dashboard", verifyUserToken, userDashboard);

// self delete
router.delete("/user/delete", verifyUserToken, userDelete);

// user can see other users account
router.get("/all-users", verifyUserToken, getAllUsersExceptCurrent);

// send follow request
router.post("/follow-request", verifyUserToken, sendFollowRequest);

// send accept request
router.post("/accept-follow", verifyUserToken, acceptFollowRequest);

// reject a request
router.post("/reject-request", verifyUserToken, rejectFollowRequest)

// get all the pending request
router.get("/all-request", verifyUserToken, getPendingFollowRequests);

// fetch followers
router.get("/followers", verifyUserToken, getFollowers);

// fetch following
router.get("/following", verifyUserToken, getFollowing);

// remove follower
router.post("/remove-follower", verifyUserToken, removeFollower);

//  unfollow user
router.post("/unfollow", verifyUserToken, unfollowUser);

// get user activities (posts liked or commented by the user)
router.get("/user/activities", verifyUserToken, getUserActivities);

// get user profile
router.get("/user/:userId", verifyUserToken, getUserProfile);

// get connection status
router.get("/connection-status/:userId", verifyUserToken, getConnectionStatus);

// update user profile
router.put(
  "/user/profile/update",
  verifyUserToken,
  checkProfileControl,
  (req, res, next) => {
    upload.single("profileImage")(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ success: false, message: "Image file size exceeds the 10MB limit." });
          }
          return res.status(400).json({ success: false, message: err.message });
        }
        return res.status(400).json({ success: false, message: err.message || "File upload failed" });
      }
      next();
    });
  },
  updateUserProfile
);

module.exports = router;
