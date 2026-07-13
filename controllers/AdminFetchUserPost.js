const mongoose = require('mongoose');
const UserPost = require('../models/UserPostModel');
const Admin = require('../models/adminModel');
const cloudinary = require("../config/cloudinary");
// Fetch all user posts and populate admin info
const fetchUserPostsForAdmin = async (req, res) => {
  try {
    const userPosts = await UserPost.find()
      .sort({ createdAt: -1 })
      .populate({
        path: 'userId',
        select: 'FirstName LastName Email',
      })
      .populate({
        path: 'likes',
        select: 'FirstName LastName Email',
      })
      .populate({
        path: 'comments.userId',
        select: 'FirstName LastName Email',
      });

    // Group posts by userId
    const userMap = new Map();
    userPosts.forEach(post => {
      const userKey = post.userId ? post.userId._id.toString() : 'unknown';
      if (!userMap.has(userKey)) {
        userMap.set(userKey, {
          user: post.userId ? {
            _id: post.userId._id,
            FirstName: post.userId.FirstName,
            LastName: post.userId.LastName,
            Email: post.userId.Email,
          } : null,
          posts: []
        });
      }
      let title = "";
      if (post.postType === "job" && post.jobDetails) {
        title = post.jobDetails.jobTitle;
      } else if (post.postType === "event" && post.eventDetails) {
        title = post.eventDetails.eventName;
      } else if (post.postType === "regular" || post.postType === "media") {
        title = post.content ? post.content.substring(0, 40) : "";
      }
      userMap.get(userKey).posts.push({
        _id: post._id,
        title,
        content: post.content,
        createdAt: post.createdAt,
        postType: post.postType,
        mediaUrl: post.mediaUrl,
        jobDetails: post.jobDetails || null,
        eventDetails: post.eventDetails || null,
        comments: post.comments || [],
        likes: post.likes || [],
        savedBy: post.savedBy || [],
      });
    });

    const result = Array.from(userMap.values());
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error('Error fetching user posts for admin:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const AdminDeleteUserPost = async (req,res) => {
    try {
        const { postId } = req.params;
    
        // Check if the post exists
        const post = await UserPost.findById(postId);
        if (!post) {
        return res.status(404).json({ success: false, message: 'Post not found' });
        }

        // Delete image from Cloudinary if mediaUrl exists and is a Cloudinary URL
        if (post.mediaUrl && post.mediaUrl.includes("cloudinary.com")) {
            // Extract public_id from the URL
            const matches = post.mediaUrl.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
            const publicId = matches ? matches[1] : null;
            if (publicId) {
                try {
                    await cloudinary.uploader.destroy(publicId);
                } catch (cloudErr) {
                    console.error('Cloudinary deletion error:', cloudErr);
                }
            }
        }
    
        // Delete the post
        await UserPost.findByIdAndDelete(postId);

        // Emit socket event for real-time update
        req.app.get("io").emit("postDeleted", postId);
    
        res.status(200).json({ success: true, message: 'Post deleted successfully' });
    } catch (error) {
        console.error('Error deleting user post:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
}

module.exports = {
    fetchUserPostsForAdmin,
    AdminDeleteUserPost
};