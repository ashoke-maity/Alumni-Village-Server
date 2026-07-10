const express = require("express");
const router = express.Router();
const verifyUserToken = require("../middlewares/userAuthMiddleware");
const {
    likeAdminPost,
    commentOnAdminPost,
    replyToAdminPostComment,
    deleteAdminPostComment,
    saveAdminPost,
    unsaveAdminPost,
} = require("../controllers/AdminPostUserInteractionController");

// Like: /user/admin/like/:type/:id
router.post("/user/admin/like/:type/:id", verifyUserToken, likeAdminPost);

// Comment: /user/admin/comment/:type/:id
router.post("/user/admin/comment/:type/:id", verifyUserToken, commentOnAdminPost);

// Reply: /user/admin/reply/:type/:postId/:commentId
router.post("/user/admin/reply/:type/:postId/:commentId", verifyUserToken, replyToAdminPostComment);

// Delete Comment: /user/admin/delete/comment/:type/:postId/:commentId
router.delete("/user/admin/delete/comment/:type/:postId/:commentId", verifyUserToken, deleteAdminPostComment);

// Save: /user/admin/save/:type/:id
router.post("/user/admin/save/:type/:id", verifyUserToken, saveAdminPost);

// Unsave: /user/admin/unsave/:type/:id
router.post("/user/admin/unsave/:type/:id", verifyUserToken, unsaveAdminPost);

module.exports = router;
