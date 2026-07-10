const express = require("express");
const router = express.Router();
const {
  getAllAdminsController,
  updateAdminOnlineStatusController,
  deleteAdminController,
  changeAdminPasswordController
} = require("../controllers/AdminManagementController");
const verifyToken = require("../middlewares/adminAuthMiddleware");

// Get all admins (requires admin auth)
router.get("/admin/all-admins", verifyToken, getAllAdminsController);

// Update admin online status (requires admin auth)
router.put("/admin/update-online-status", verifyToken, updateAdminOnlineStatusController);

// Delete admin (requires admin auth)
router.delete("/admin/delete-admin/:adminId", verifyToken, deleteAdminController);

// Change admin password (requires admin auth)
router.put("/admin/change-password/:adminId", verifyToken, changeAdminPasswordController);

module.exports = router; 