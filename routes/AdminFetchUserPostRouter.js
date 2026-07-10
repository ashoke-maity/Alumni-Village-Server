const express = require('express');
const router = express.Router();
const { fetchUserPostsForAdmin, AdminDeleteUserPost } = require('../controllers/AdminFetchUserPost');
const verifyToken = require("../middlewares/adminAuthMiddleware");

router.get('/admin/view/user-posts', verifyToken, fetchUserPostsForAdmin);
router.delete('/admin/delete/user-post/:postId', verifyToken, AdminDeleteUserPost);

module.exports = router;
