const express = require("express");
const router = express.Router();
const { sendUserInvitationController, acceptUserInvitationController, getAllInvitationsController, deleteUserInvitationController } = require("../controllers/UserInvitationController");
const verifyToken = require("../middlewares/adminAuthMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");

// Route to send invitation (called by Admin)
router.post("/admin/create/user", verifyToken, sendUserInvitationController);

// Route to get all invitations (called by Admin)
router.get("/admin/user-invitations", verifyToken, getAllInvitationsController);

// Route to delete invitation (called by Admin)
router.delete("/admin/user-invitation/:invitationId", verifyToken, deleteUserInvitationController);

// Route to accept invitation (called by User/Public)
router.post("/user/accept-invite", requireControl("user_registration_enabled", "New user registrations are temporarily disabled by the Super Admin."), acceptUserInvitationController);

module.exports = router;
