const express = require('express');
const router = express.Router();
const {
    fetchUserData,
    fetchAllUsers,
    adminDeleteUser,
    adminUpdateUser
} = require('../controllers/fetchUserDataController');
const {
    fetchUserPostsForAdmin,
    AdminDeleteUserPost
} = require('../controllers/AdminFetchUserPost');
const {
    sendUserInvitationController,
    getAllInvitationsController,
    deleteUserInvitationController
} = require('../controllers/UserInvitationController');
const {
    getAllAdminsController,
    deleteAdminController,
    changeAdminPasswordController,
    sendInvitationController: sendAdminInvitationController,
    getAllInvitationsController: getAllAdminInvitationsController,
    cancelInvitationController
} = require('../controllers/DeveloperAdminManagementController');
const verifyToken = require('../middlewares/developerAuthMiddleware');

// User Management Routes
router.get("/developer/users", verifyToken, fetchAllUsers);
router.get("/developer/user/:userID", verifyToken, fetchUserData);
router.delete("/developer/delete/user", verifyToken, adminDeleteUser);
router.put("/developer/update/user", verifyToken, adminUpdateUser);

// User Post Management Routes
router.get('/developer/view/user-posts', verifyToken, fetchUserPostsForAdmin);
router.delete('/developer/delete/user-post/:postId', verifyToken, AdminDeleteUserPost);

// User Invitation Routes
router.post("/developer/create/user", verifyToken, sendUserInvitationController);
router.get("/developer/user-invitations", verifyToken, getAllInvitationsController);
router.delete("/developer/user-invitation/:invitationId", verifyToken, deleteUserInvitationController);

// Admin Management Routes
router.get("/developer/admin/all-admins", verifyToken, getAllAdminsController);
router.delete("/developer/admin/delete-admin/:adminId", verifyToken, deleteAdminController);
router.put("/developer/admin/change-password/:adminId", verifyToken, changeAdminPasswordController);

// Admin Invitation Routes
router.post("/developer/admin/send-invitation", verifyToken, sendAdminInvitationController);
router.get("/developer/admin/invitations", verifyToken, getAllAdminInvitationsController);
router.delete("/developer/admin/cancel-invitation/:invitationId", verifyToken, cancelInvitationController);
router.get("/developer/admin/next-id", verifyToken, require('../controllers/DeveloperAdminManagementController').getNextAdminIdController);

module.exports = router;
