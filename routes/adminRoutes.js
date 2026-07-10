const express = require("express");
const router = express.Router();
const {
  adminLogin,
  adminRegistration,
  adminDashboard,
  changeAdminPassword,

  adminProfileUpdate,
  deleteAdminProfileImage,
  adminLogout,
} = require("../controllers/adminController");
const verifyToken = require("../middlewares/adminAuthMiddleware");
const upload = require("../middlewares/uploadMiddleware");

// login
router.post("/admin/login", adminLogin);

// logout
router.post("/admin/logout", verifyToken, adminLogout);

// register
router.post("/admin/register", adminRegistration);

// admin dashboard (profile section)
router.get("/admin/dashboard", verifyToken, adminDashboard);

// admin pass-change
router.put(
  "/admin/change-password",
  verifyToken,
  upload.single("profilePic"),
  changeAdminPassword
);



// admin profile update
router.put(
  "/admin/update-profile",
  verifyToken,
  upload.single("profilePic"),
  adminProfileUpdate
);

// admin deletion profile image
router.delete("/admin/profile-image", verifyToken, deleteAdminProfileImage);

module.exports = router;
