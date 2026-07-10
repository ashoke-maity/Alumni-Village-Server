const express = require("express");
const router = express.Router();
const {
  developerLogin,
  developerRegistration,
  developerDashboard,
  changeDeveloperPassword,
  developerProfileUpdate,
  deleteDeveloperProfileImage,
  developerLogout,
  getAllDevelopers,
} = require("../controllers/developerController");
const verifyToken = require("../middlewares/developerAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");

// login
router.post("/developer/login", developerLogin);

// logout
router.post("/developer/logout", verifyToken, developerLogout);

// register
router.post("/developer/register", developerRegistration);

// developer dashboard (profile section)
router.get("/developer/dashboard", verifyToken, developerDashboard);

// developer pass-change
router.put(
  "/developer/change-password",
  verifyToken,
  upload.single("profilePic"),
  changeDeveloperPassword
);



// developer profile update
router.put(
  "/developer/update-profile",
  verifyToken,
  upload.single("profilePic"),
  developerProfileUpdate
);

// developer deletion profile image
router.delete("/developer/profile-image", verifyToken, deleteDeveloperProfileImage);

// get all developers
router.get("/developer/all", verifyToken, getAllDevelopers);

module.exports = router;
