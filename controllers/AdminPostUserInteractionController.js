const mongoose = require("mongoose");
const AdminJob = require("../models/AdminJobModel");
const AdminEvent = require("../models/AdminEventModel");
const AdminStory = require("../models/AdminStoryModel");

const getModelByType = (type) => {
    switch (type) {
        case "job":
            return AdminJob;
        case "event":
            return AdminEvent;
        case "story":
            return AdminStory;
        default:
            return null;
    }
};

// Like Admin Post
const likeAdminPost = async (req, res) => {
    try {
        const { type, id } = req.params;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });

        const post = await Model.findById(id);
        if (!post) return res.status(404).json({ message: "Post not found" });

        const isLiked = post.likes.includes(userId);
        if (isLiked) {
            post.likes.pull(userId);
        } else {
            post.likes.push(userId);
        }
        await post.save();

        const updatedPost = await Model.findById(id).populate("likes", "FirstName LastName profileImage");

        res.status(200).json({
            isLiked: !isLiked,
            likeCount: updatedPost.likes.length,
            likedUsers: updatedPost.likes,
        });
    } catch (error) {
        console.error("Like admin post error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Comment on Admin Post
const commentOnAdminPost = async (req, res) => {
    try {
        const { type, id } = req.params;
        const { commentText } = req.body;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });
        if (!commentText) return res.status(400).json({ message: "Comment required" });

        const post = await Model.findById(id);
        if (!post) return res.status(404).json({ message: "Post not found" });

        const newComment = {
            _id: require('crypto').randomUUID(),
            userId,
            text: commentText,
            createdAt: new Date(),
        };

        post.comments.push(newComment);
        await post.save();

        const populatedPost = await Model.findById(id).populate({
            path: "comments.userId",
            select: "FirstName LastName _id profileImage",
        });

        const savedComment = populatedPost.comments.id(newComment._id);

        res.status(201).json({
            message: "Comment added",
            comment: {
                _id: savedComment?._id || newComment._id,
                text: savedComment?.text || newComment.text,
                createdAt: savedComment?.createdAt || newComment.createdAt,
                userId: {
                    _id: savedComment?.userId?._id || req.user.id,
                    FirstName: savedComment?.userId?.FirstName || req.user.FirstName,
                    LastName: savedComment?.userId?.LastName || req.user.LastName,
                    profileImage: savedComment?.userId?.profileImage || req.user.profileImage || "",
                },
            },
        });
    } catch (error) {
        console.error("Comment admin post error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Reply to Comment on Admin Post
const replyToAdminPostComment = async (req, res) => {
    try {
        const { type, postId, commentId } = req.params;
        const { replyText } = req.body;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });
        if (!replyText) return res.status(400).json({ message: "Reply text required" });

        const post = await Model.findById(postId);
        if (!post) return res.status(404).json({ message: "Post not found" });

        const comment = post.comments.id(commentId);
        if (!comment) return res.status(404).json({ message: "Comment not found" });

        const newReply = {
            _id: require('crypto').randomUUID(),
            userId,
            text: replyText,
            likes: [],
            createdAt: new Date(),
        };

        if (!comment.replies) comment.replies = [];
        comment.replies.push(newReply);
        await post.save();

        const populatedPost = await Model.findById(postId).populate({
            path: "comments.replies.userId",
            select: "FirstName LastName profileImage"
        });

        const updatedComment = populatedPost.comments.id(commentId);
        const savedReply = updatedComment?.replies?.id ? updatedComment.replies.id(newReply._id) : null;

        res.status(201).json({
            message: "Reply added successfully",
            reply: {
                _id: savedReply?._id || newReply._id,
                text: savedReply?.text || newReply.text,
                createdAt: savedReply?.createdAt || newReply.createdAt,
                userId: {
                    _id: savedReply?.userId?._id || req.user.id,
                    FirstName: savedReply?.userId?.FirstName || req.user.FirstName,
                    LastName: savedReply?.userId?.LastName || req.user.LastName,
                    profileImage: savedReply?.userId?.profileImage || req.user.profileImage || "",
                },
            },
        });

    } catch (error) {
        console.error("Reply admin post error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Delete Comment on Admin Post
const deleteAdminPostComment = async (req, res) => {
    try {
        const { type, postId, commentId } = req.params;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });

        const post = await Model.findById(postId);
        if (!post) return res.status(404).json({ message: "Post not found" });

        const comment = post.comments.id(commentId);
        if (!comment) return res.status(404).json({ message: "Comment not found" });

        // Allow comment owner or post admin to delete? 
        // For admin posts, maybe only the commenter can delete their comment?
        // Or admin can delete any comment (but admin uses different routes usually).
        // Here we implement user deleting their own comment.
        if (comment.userId.toString() !== userId) {
            return res.status(403).json({ message: "Not authorized" });
        }

        const commentIndex = post.comments.findIndex(c => String(c._id || c.commentId || c.comment_id) === String(commentId));
        if (commentIndex > -1) {
            post.comments.splice(commentIndex, 1);
        }

        await post.save();

        res.status(200).json({ message: "Comment deleted" });
    } catch (error) {
        console.error("Delete comment error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Save Admin Post
const saveAdminPost = async (req, res) => {
    try {
        const { type, id } = req.params;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });

        const post = await Model.findById(id);
        if (!post) return res.status(404).json({ message: "Post not found" });

        if (post.savedBy.includes(userId)) {
            return res.status(400).json({ message: "Post already saved", saved: true });
        }

        post.savedBy.push(userId);
        await post.save();

        res.status(200).json({ message: "Post saved", saved: true });
    } catch (error) {
        console.error("Save admin post error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Unsave Admin Post
const unsaveAdminPost = async (req, res) => {
    try {
        const { type, id } = req.params;
        const userId = req.user.id;
        const Model = getModelByType(type);

        if (!Model) return res.status(400).json({ message: "Invalid post type" });

        const post = await Model.findById(id);
        if (!post) return res.status(404).json({ message: "Post not found" });

        if (!post.savedBy.includes(userId)) {
            return res.status(400).json({ message: "Post is not saved", saved: false });
        }

        post.savedBy.pull(userId);
        await post.save();

        res.status(200).json({ message: "Post unsaved", saved: false });
    } catch (error) {
        console.error("Unsave admin post error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    likeAdminPost,
    commentOnAdminPost,
    replyToAdminPostComment,
    deleteAdminPostComment,
    saveAdminPost,
    unsaveAdminPost,
};
