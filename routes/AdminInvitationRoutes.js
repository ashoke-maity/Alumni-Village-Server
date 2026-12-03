const express = require("express");
const router = express.Router();
const {
  sendInvitationController,
  getAllInvitationsController,
  cancelInvitationController,
  verifyInvitationController,
  validateInvitationController,
  registerWithInvitationController
} = require("../controllers/AdminInvitationController");
const verifyToken = require("../middlewares/adminAuthMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");

// Send invitation (requires admin auth)
router.post("/admin/send-invitation", verifyToken, sendInvitationController);

// Get all invitations (requires admin auth)
router.get("/admin/invitations", verifyToken, getAllInvitationsController);

// Cancel invitation (requires admin auth)
router.delete("/admin/cancel-invitation/:invitationId", verifyToken, cancelInvitationController);

// Verify invitation token (public route)
router.get("/admin/verify-invitation/:token", requireControl("admin_login_enabled", "Admin portal access is temporarily disabled by the Super Admin."), verifyInvitationController);

// Validate invitation token (public route)
router.get("/admin/validate-invitation/:token", requireControl("admin_login_enabled", "Admin portal access is temporarily disabled by the Super Admin."), validateInvitationController);

// Register admin with invitation (public route)
router.post("/admin/register-with-invitation", requireControl("admin_login_enabled", "Admin login and registration are temporarily disabled by the Super Admin."), registerWithInvitationController);

module.exports = router; 