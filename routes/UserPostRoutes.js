const express = require("express");
const router = express.Router();
const verifyUserToken = require("../middlewares/userAuthMiddleware");
const {
  createPost,
  getUserPosts,
  getAllPosts,
  deletePost,
  likePost,
  unlikePost,
  commentOnPost,
  replyToComment,
  deleteComment,
  savePost,
  unsavePost,
  editPost,
  getMyPosts,
  getSavedPosts,
  getEventPosts,
  getJobPosts,
  getPostsByUserId,
  deleteReply,
  editReply,
  editComment,
  toggleCommentLike,
  toggleReplyLike,
  getUserActivities,
} = require("../controllers/UserPostController");
const upload = require("../middlewares/uploadMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");
const checkPostingControl = requireControl("user_posting_enabled", "Creating and managing posts is temporarily disabled by the Super Admin.");
const checkCommentControl = requireControl("user_comments_enabled", "Comments and replies are temporarily disabled by the Super Admin.");

// create post
router.post("/create/post", verifyUserToken, checkPostingControl, upload.single("media"), createPost);

// see the other users posts in the feed
router.get("/view/others", verifyUserToken, getUserPosts);

// see own post in the feed
router.get("/view/post", verifyUserToken, getAllPosts);

// see own post in the (my posts) section
router.get("/view/my/posts", verifyUserToken, getMyPosts);

// delete post
router.delete("/delete/post/:id", verifyUserToken, checkPostingControl, deletePost);

// like a post
router.post("/user/like/post/:id", verifyUserToken, likePost);

// unlike a post
router.post("/unlike/post/:id", verifyUserToken, unlikePost);

// comment on a post
router.post(
  "/user/comment/post/:id",
  verifyUserToken,
  checkCommentControl,
  commentOnPost
);

// like/unlike a comment
router.post(
  "/user/like/comment/:postId/:commentId",
  verifyUserToken,
  checkCommentControl,
  toggleCommentLike
);

// like/unlike a reply
router.post(
  "/user/like/reply/:postId/:commentId/:replyId",
  verifyUserToken,
  checkCommentControl,
  toggleReplyLike
);

// reply to a comment
router.post(
  "/user/comment/reply/:postId/:commentId",
  verifyUserToken,
  checkCommentControl,
  replyToComment
);

// delete a comment
router.delete(
  "/user/delete/comment/:postId/:commentId",
  verifyUserToken,
  checkCommentControl,
  deleteComment
);

// delete a reply
router.delete(
  "/user/delete/reply/:postId/:commentId/:replyId",
  verifyUserToken,
  checkCommentControl,
  deleteReply
);

// edit a comment
router.put(
  "/user/edit/comment/:postId/:commentId",
  verifyUserToken,
  checkCommentControl,
  editComment
);

// edit a reply
router.put(
  "/user/edit/reply/:postId/:commentId/:replyId",
  verifyUserToken,
  checkCommentControl,
  editReply
);

// edit a post
router.put(
  "/user/edit/post/:id",
  verifyUserToken,
  checkPostingControl,
  upload.single("media"),
  editPost
);

// save a post
router.post("/user/save/post/:id", verifyUserToken, savePost);

// unsave a post
router.post("/user/unsave/post/:id", verifyUserToken, unsavePost);

// get saved posts
router.get("/user/saved/posts", verifyUserToken, getSavedPosts);

// get user activities (posts liked or commented by the user)
router.get("/user/activities", verifyUserToken, getUserActivities);

// get posts related to events
router.get("/user/event/posts", verifyUserToken, getEventPosts);

// get posts related to jobs
router.get("/user/job/posts", verifyUserToken, getJobPosts);

// fetch all posts by a specific user (for public profile viewing)
router.get("/user/posts/:userId", verifyUserToken, getPostsByUserId);

module.exports = router;