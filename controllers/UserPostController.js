const mongoose = require("mongoose");
const UserPost = require("../models/UserPostModel");
const AdminJob = require("../models/AdminJobModel");
const AdminEvent = require("../models/AdminEventModel");
const AdminStory = require("../models/AdminStoryModel");
const AdminAnnouncement = require("../models/AdminAnnouncementModel");
const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");
const Notification = require("../models/notification");
const { createAndEmitNotification } = require("../utils/notificationHelper");
const { isControlEnabled } = require("./ControlRoomController");

// Create a new post
const createPost = async (req, res) => {
  try {
    const { postType = "regular", content } = req.body;
    const userId = req.user.id;

    if (postType === "donation") {
      const donationsOn = await isControlEnabled("admin_donations_enabled");
      if (!donationsOn) {
        return res.status(403).json({
          status: 0,
          success: false,
          code: "CONTROL_DISABLED",
          controlKey: "admin_donations_enabled",
          msg: "Donations are temporarily disabled by the Super Admin.",
        });
      }
    }

    // Parse job and event details from form data
    const jobDetails = req.body.jobDetails
      ? JSON.parse(req.body.jobDetails)
      : null;
    const eventDetails = req.body.eventDetails
      ? JSON.parse(req.body.eventDetails)
      : null;
    const donationDetails = req.body.donationDetails
      ? JSON.parse(req.body.donationDetails)
      : null;

    let postData = {
      userId,
      postType,
      content,
    };

    // Add the details based on post type
    if (postType === "job" && jobDetails) {
      postData.jobDetails = {
        jobTitle: jobDetails.jobTitle,
        companyName: jobDetails.companyName,
        location: jobDetails.location,
        jobType: jobDetails.jobType,
        salary: jobDetails.salary,
        requirements: jobDetails.requirements,
        deadline: jobDetails.deadline,
      };
    }

    if (postType === "event" && eventDetails) {
      postData.eventDetails = {
        eventName: eventDetails.eventName,
        eventDate: eventDetails.eventDate,
        location: eventDetails.location,
        summary: eventDetails.summary,
      };
    }

    if (postType === "donation" && donationDetails) {
      postData.donationDetails = {
        donationTitle: donationDetails.donationTitle,
        goal: donationDetails.goal,
        purpose: donationDetails.purpose,
      };
    }

    if (req.file) {
      try {
        const resourceType = req.file.mimetype.startsWith("video/")
          ? "video"
          : "image";
        const uploadResult = await new Promise((resolve, reject) => {
          const uploadStream = cloudinary.uploader.upload_stream(
            {
              resource_type: resourceType,
              folder: "alumni_connect",
              format: resourceType === "video" ? "mp4" : undefined,
              allowed_formats:
                resourceType === "video"
                  ? undefined // Allow all video uploads, they will be converted to mp4
                  : ["jpg", "jpeg", "png", "gif", "webp"],
            },
            (error, result) => {
              if (error) {
                console.error("Cloudinary upload error:", error);
                reject(error);
              } else {
                resolve(result);
              }
            }
          );

          streamifier.createReadStream(req.file.buffer).pipe(uploadStream);
        });

        postData.mediaUrl = uploadResult.secure_url;
      } catch (uploadError) {
        console.error("Media upload error:", uploadError);
        return res.status(500).json({
          message: "Failed to upload media",
          error: uploadError.message,
        });
      }
    }

    let newPost = new UserPost(postData);
    await newPost.save();

    // Populate user info before sending response
    newPost = await newPost.populate(
      "userId",
      "FirstName LastName profileImage"
    );

    req.app.get("io").emit("newPost", newPost);

    res.status(201).json({
      message: "Post created successfully",
      post: newPost,
    });
  } catch (err) {
    console.error("Create post error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// Get all posts for other users (excluding current user)
const getUserPosts = async (req, res) => {
  try {
    const userId = req.user.id;

    // Find posts where userId is NOT current user, and populate user details
    const posts = await UserPost.find()
      .sort({ createdAt: -1 })
      .populate("userId", "FirstName LastName profileImage") // <-- populate userId with these fields only
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post.toObject(),
      isLiked: post.likes.some(
        (like) => like._id.toString() === userId.toString()
      ),
    }));

    res.status(200).json(postsWithLikeStatus);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch posts" });
  }
};

// Get all posts for feed (admin/user)
const getAllPosts = async (req, res) => {
  try {
    const userId = req.user.id;
    const posts = await UserPost.find()
      .sort({ createdAt: -1 })
      .populate({
        path: "userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "likes",
        select: "FirstName LastName Email profileImage",
      })
      .populate({
        path: "comments.userId",
        model: "User",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        model: "User",
        select: "FirstName LastName profileImage",
      })
      .lean();


    const postsWithDetails = posts.map((post) => {
      const postObj = post.toObject();
      return {
        ...postObj,
        isLiked: post.likes.some(
          (like) => like._id.toString() === userId.toString()
        ),
        comments: post.comments.map((comment) => ({
          _id: comment._id,
          text: comment.text,
          createdAt: comment.createdAt,
          userId: comment.userId && typeof comment.userId === 'object' ? {
            _id: comment.userId._id || comment.userId.id,
            FirstName: comment.userId.FirstName,
            LastName: comment.userId.LastName,
            profileImage: comment.userId.profileImage || "",
          } : {
            _id: comment.userId || "",
            FirstName: "Anonymous",
            LastName: "User",
            profileImage: "",
          },
        })),
      };
    });

    res.status(200).json(postsWithDetails);
  } catch (err) {
    console.error("Error fetching posts:", err);
    res.status(500).json({ message: "Failed to fetch posts" });
  }
};

// Delete a post
const deletePost = async (req, res) => {
  try {
    const post = await UserPost.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.mediaUrl) {
      const urlParts = post.mediaUrl.split("/");
      // Find the index of "upload"
      const uploadIndex = urlParts.indexOf("upload");
      // The next part is the version (e.g., v1748693040), so skip it
      const publicIdParts = urlParts.slice(uploadIndex + 2); // +2 skips "upload" and version
      const fileNameWithExt = publicIdParts[publicIdParts.length - 1];
      const fileName = fileNameWithExt.split(".")[0];
      const folderParts = publicIdParts.slice(0, publicIdParts.length - 1);
      const publicId =
        folderParts.length > 0
          ? folderParts.join("/") + "/" + fileName
          : fileName;

      // Determine resource type
      let resourceType = "image";
      if (
        ["mp4", "mov", "avi", "webm"].includes(
          fileNameWithExt.split(".")[1]?.toLowerCase() || ""
        )
      ) {
        resourceType = "video";
      } else if (
        ["pdf", "doc", "docx", "xls", "xlsx"].includes(
          fileNameWithExt.split(".")[1]?.toLowerCase() || ""
        )
      ) {
        resourceType = "raw";
      }

      try {
        await cloudinary.uploader.destroy(publicId, {
          resource_type: resourceType,
        });
      } catch (error) {
        return res.status(500).json({
          message: "Failed to delete media",
          error: error.message,
        });
      }
    }
    // Now delete the post from MongoDB
    await UserPost.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    // Emit socket event to all connected clients
    req.app.get("io").emit("postDeleted", req.params.id);

    res.status(200).json({ message: "Post deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete post" });
  }
};

// edit a post
const editPost = async (req, res) => {
  try {
    const { content } = req.body;
    const update = {};
    if (content) update.content = content;
    // Add media update logic if needed

    let post = await UserPost.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: update },
      { new: true }
    );
    if (!post)
      return res
        .status(404)
        .json({ success: false, message: "Post not found" });

    post = await post.populate("userId", "FirstName LastName profileImage");
    req.app.get("io").emit("postEdited", post);

    res.status(200).json({ success: true, post });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to update post" });
  }
};

// like a post
const likePost = async (req, res) => {
  try {
    const post = await UserPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });

    // Check if user already liked the post
    if (post.likes.includes(req.user.id)) {
      // If already liked, unlike it
      post.likes.pull(req.user.id);
      await post.save();

      const populatedPost = await UserPost.findById(post._id).populate(
        "likes",
        "FirstName LastName profileImage"
      );

      req.app.get("io").emit("postInteraction", {
        postId: post._id || post.id,
        likes: populatedPost.likes
      });

      return res.status(200).json({
        message: "Post unliked successfully",
        likeCount: populatedPost.likes.length,
        likedUsers: populatedPost.likes,
        isLiked: false,
      });
    }

    // If not liked, add the like
    post.likes.push(req.user.id);
    await post.save();

    // Populate the likes array with user information
    const populatedPost = await UserPost.findById(post._id).populate(
      "likes",
      "FirstName LastName profileImage"
    );

    req.app.get("io").emit("postInteraction", {
      postId: post._id || post.id,
      likes: populatedPost.likes
    });

    // Notification Logic
    if (post.userId.toString() !== req.user.id) {
      await createAndEmitNotification(req.app.get("io"), {
        recipient: post.userId,
        sender: req.user.id,
        type: "like",
        message: `${req.user.FirstName} ${req.user.LastName} liked your post`, // we use req.user because that's the logged in user performing the action
      });
    }

    res.status(200).json({
      message: "Post liked successfully",
      likeCount: populatedPost.likes.length,
      likedUsers: populatedPost.likes,
      isLiked: true,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to like post" });
  }
};

// unlike a post
const unlikePost = async (req, res) => {
  try {
    const post = await UserPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });

    // Check if user has liked the post
    if (!post.likes.includes(req.user.id)) {
      return res.status(400).json({ message: "Post not liked yet" });
    }

    // Remove the like
    post.likes.pull(req.user.id);
    await post.save();

    // Populate the likes array with user information
    const populatedPost = await UserPost.findById(post._id).populate(
      "likes",
      "FirstName LastName profileImage"
    );

    req.app.get("io").emit("postInteraction", {
      postId: post._id || post.id,
      likes: populatedPost.likes
    });

    res.status(200).json({
      message: "Post unliked successfully",
      likeCount: populatedPost.likes.length,
      likedUsers: populatedPost.likes,
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to unlike post" });
  }
};

// comment on a post
const commentOnPost = async (req, res) => {
  try {
    const post = await UserPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const { commentText } = req.body;
    if (!commentText) {
      return res.status(400).json({ message: "Comment text is required" });
    }

    // Create new comment with user details
    const newComment = {
      _id: require('crypto').randomUUID(),
      userId: req.user.id,
      text: commentText,
      createdAt: new Date(),
      // userDetails: {
      //   FirstName: req.user.FirstName,
      //   LastName: req.user.LastName,
      //   profileImage: req.user.profileImage || "",
      // },
    };

    post.comments.push(newComment);
    await post.save();

    const populatedPost = await UserPost.findById(post._id)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: post._id || post.id,
      comments: populatedPost.comments
    });

    // Notification Logic
    if (post.userId.toString() !== req.user.id) {
      await createAndEmitNotification(req.app.get("io"), {
        recipient: post.userId,
        sender: req.user.id,
        type: "comment",
        message: `${req.user.FirstName} ${req.user.LastName} commented on your post`,
      });
    }

    const savedComment = populatedPost.comments.id(newComment._id);

    // Send response with complete user information
    res.status(201).json({
      message: "Comment added successfully",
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
  } catch (err) {
    console.error("Comment error:", err);
    res.status(500).json({ message: "Failed to add comment" });
  }
};

// Reply to a comment
const replyToComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const { replyText } = req.body;

    if (!replyText) {
      return res.status(400).json({ message: "Reply text is required" });
    }

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const newReply = {
      _id: require('crypto').randomUUID(),
      userId: req.user.id,
      text: replyText,
      likes: [],
      createdAt: new Date(),
    };

    comment.replies.push(newReply);
    await post.save();

    // Populate user details for the reply
    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    // Notification Logic
    if (comment.userId.toString() !== req.user.id) {
      await createAndEmitNotification(req.app.get("io"), {
        recipient: comment.userId,
        sender: req.user.id,
        type: "reply",
        message: `${req.user.FirstName} ${req.user.LastName} replied to your comment`,
      });
    }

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
  } catch (err) {
    console.error("Reply error:", err);
    res.status(500).json({ message: "Failed to add reply" });
  }
};

// Delete a reply
const deleteReply = async (req, res) => {
  try {
    const { postId, commentId, replyId } = req.params;

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const reply = comment.replies.id(replyId);
    if (!reply) return res.status(404).json({ message: "Reply not found" });

    // Check permissions: Post author, Reply author, or Parent Comment author
    const isPostAuthor = post.userId.toString() === req.user.id;
    const isReplyAuthor = reply.userId.toString() === req.user.id;
    const isCommentAuthor = comment.userId.toString() === req.user.id;

    if (!isPostAuthor && !isReplyAuthor && !isCommentAuthor) {
      return res
        .status(403)
        .json({ message: "Unauthorized to delete this reply" });
    }

    comment.replies.pull(replyId);
    await post.save();

    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    res.status(200).json({ message: "Reply deleted successfully" });
  } catch (err) {
    console.error("Delete reply error:", err);
    res.status(500).json({ message: "Failed to delete reply" });
  }
};



// Edit a reply
const editReply = async (req, res) => {
  try {
    const { postId, commentId, replyId } = req.params;
    const { replyText } = req.body;

    if (!replyText) {
      return res.status(400).json({ message: "Reply text is required" });
    }

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const reply = comment.replies.id(replyId);
    if (!reply) return res.status(404).json({ message: "Reply not found" });

    // Check permissions: Reply author only
    if (reply.userId.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Unauthorized to edit this reply" });
    }

    reply.text = replyText;
    await post.save();

    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    res.status(200).json({
      message: "Reply updated successfully",
      reply: reply,
    });
  } catch (err) {
    console.error("Edit reply error:", err);
    res.status(500).json({ message: "Failed to edit reply" });
  }
};

// Toggle like on a comment
const toggleCommentLike = async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const userId = req.user.id;

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    if (!comment.likes) comment.likes = [];

    const likeIndex = comment.likes.findIndex(
      (id) => id.toString() === userId.toString()
    );

    if (likeIndex > -1) {
      // Unlike
      comment.likes.splice(likeIndex, 1);
    } else {
      // Like
      comment.likes.push(userId);
    }

    await post.save();

    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    res.status(200).json({
      message: likeIndex > -1 ? "Comment unliked" : "Comment liked",
      likes: comment.likes,
      likeCount: comment.likes.length,
    });
  } catch (err) {
    console.error("Toggle comment like error:", err);
    res.status(500).json({ message: "Failed to toggle comment like" });
  }
};

// Edit a comment
const editComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const { commentText } = req.body;

    if (!commentText) {
      return res.status(400).json({ message: "Comment text is required" });
    }

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    // Check permissions: Comment author only
    if (comment.userId.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ message: "Unauthorized to edit this comment" });
    }

    comment.text = commentText;
    await post.save();

    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    res.status(200).json({
      message: "Comment updated successfully",
      comment: {
        _id: comment._id,
        text: comment.text,
        createdAt: comment.createdAt,
        userId: comment.userId
      },
    });
  } catch (err) {
    console.error("Edit comment error:", err);
    res.status(500).json({ message: "Failed to edit comment" });
  }
};


// Toggle like on a reply
const toggleReplyLike = async (req, res) => {
  try {
    const { postId, commentId, replyId } = req.params;
    const userId = req.user.id;

    const post = await UserPost.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const comment = post.comments.id(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const reply = comment.replies.id(replyId);
    if (!reply) return res.status(404).json({ message: "Reply not found" });

    if (!reply.likes) reply.likes = [];

    const likeIndex = reply.likes.findIndex(
      (id) => id.toString() === userId.toString()
    );

    if (likeIndex > -1) {
      // Unlike
      reply.likes.splice(likeIndex, 1);
    } else {
      // Like
      reply.likes.push(userId);
    }

    await post.save();

    const populatedPost = await UserPost.findById(postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: postId,
      comments: populatedPost.comments
    });

    res.status(200).json({
      message: likeIndex > -1 ? "Reply unliked" : "Reply liked",
      likes: reply.likes,
      likeCount: reply.likes.length,
    });
  } catch (err) {
    console.error("Toggle reply like error:", err);
    res.status(500).json({ message: "Failed to toggle reply like" });
  }
};

// Update the deleteComment function
const deleteComment = async (req, res) => {
  try {
    const post = await UserPost.findById(req.params.postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const commentId = req.params.commentId;
    const commentIndex = post.comments.findIndex(
      (c) => c._id.toString() === commentId
    );

    if (commentIndex === -1)
      return res.status(404).json({ message: "Comment not found" });

    // Check if the user is authorized to delete the comment (Post Author or Comment Author)
    const isPostAuthor = post.userId.toString() === req.user.id;
    const isCommentAuthor = post.comments[commentIndex].userId.toString() === req.user.id;

    if (!isPostAuthor && !isCommentAuthor) {
      return res
        .status(403)
        .json({ message: "Unauthorized to delete this comment" });
    }

    post.comments.splice(commentIndex, 1);
    await post.save();

    const populatedPost = await UserPost.findById(req.params.postId)
      .populate({
        path: "comments.userId",
        select: "FirstName LastName _id profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    req.app.get("io").emit("postInteraction", {
      postId: req.params.postId,
      comments: populatedPost.comments
    });

    res.status(200).json({ message: "Comment deleted successfully" });
  } catch (err) {
    console.error("Delete comment error:", err);
    res.status(500).json({ message: "Failed to delete comment" });
  }
};

// save a post
const savePost = async (req, res) => {
  try {
    const userId = req.user.id;
    const postId = req.params.id;

    let post = await UserPost.findById(postId);
    if (!post) post = await AdminJob.findById(postId);
    if (!post) post = await AdminEvent.findById(postId);
    if (!post) post = await AdminStory.findById(postId);
    if (!post) post = await AdminAnnouncement.findById(postId);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    // Check if already saved
    if (post.savedBy.includes(userId)) {
      return res.status(400).json({ message: "Post already saved" });
    }

    // Add to savedBy array
    post.savedBy.push(userId);
    await post.save();

    req.app.get("io").emit("postSaved", {
      postId,
      userId,
      savedCount: post.savedBy.length
    });

    res.status(200).json({
      message: "Post saved successfully",
      saved: true,
      savedCount: post.savedBy.length,
      status: 1,
    });
  } catch (err) {
    console.error("Save error:", err);
    res.status(500).json({ message: "Failed to save post" });
  }
};

// fetch the saved posts of the user (UserPosts, AdminJobs, AdminEvents, AdminStories, AdminAnnouncements)
const getSavedPosts = async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. User Posts
    const userPosts = await UserPost.find({ savedBy: userId })
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const formattedUserPosts = userPosts.map((post) => ({
      ...post,
      _postType: "userPost", // identify as user post
      isLiked: post.likes.some(
        (like) => String(like._id) === String(userId)
      ),
    }));

    // 2. Admin Jobs
    const adminJobs = await AdminJob.find({ savedBy: userId })
      .populate("postedByAdmin", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const formattedAdminJobs = adminJobs.map((job) => ({
      ...job,
      _postType: "adminJob",
      isLiked: job.likes.some(
        (like) => String(like._id) === String(userId)
      ),
    }));

    // 3. Admin Events
    const adminEvents = await AdminEvent.find({ savedBy: userId })
      .populate("adminId", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const formattedAdminEvents = adminEvents.map((event) => ({
      ...event,
      _postType: "adminEvent",
      postType: "event",
      adminProfile: event.adminId, // For Web PostCard compatibility
      isLiked: event.likes.some(
        (like) => String(like._id) === String(userId)
      ),
    }));

    // 4. Admin Stories
    const adminStories = await AdminStory.find({ savedBy: userId })
      .populate("adminId", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const formattedAdminStories = adminStories.map((story) => ({
      ...story,
      _postType: "adminStory",
      postType: "story",
      adminProfile: story.adminId, // For Web PostCard compatibility
      isLiked: story.likes.some(
        (like) => String(like._id) === String(userId)
      ),
    }));

    // 5. Admin Announcements
    const adminAnnouncements = await AdminAnnouncement.find({ savedBy: userId })
      .populate("adminId", "FirstName LastName")
      .populate("developerId", "FirstName LastName")
      .lean();

    const formattedAnnouncements = adminAnnouncements.map((item) => ({
      ...item,
      _postType: "adminAnnouncement",
      postType: "announcement",
      adminProfile: item.adminId || item.developerId,
      content: item.content,
      likes: [],
      comments: []
    }));

    // Combine and Sort
    const allSavedPosts = [
      ...formattedUserPosts,
      ...formattedAdminJobs,
      ...formattedAdminEvents,
      ...formattedAdminStories,
      ...formattedAnnouncements
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.status(200).json(allSavedPosts);
  } catch (err) {
    console.error("Fetch saved posts error:", err);
    res.status(500).json({ message: "Failed to fetch saved posts" });
  }
};

// unsave post
const unsavePost = async (req, res) => {
  try {
    const userId = req.user.id;
    const postId = req.params.id;

    let post = await UserPost.findById(postId);
    if (!post) post = await AdminJob.findById(postId);
    if (!post) post = await AdminEvent.findById(postId);
    if (!post) post = await AdminStory.findById(postId);
    if (!post) post = await AdminAnnouncement.findById(postId);

    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    // Check if post is saved
    const savedIndex = post.savedBy.indexOf(userId);
    if (savedIndex === -1) {
      return res.status(400).json({ message: "Post is not saved" });
    }

    // Remove from savedBy array
    post.savedBy.splice(savedIndex, 1);
    await post.save();

    req.app.get("io").emit("postUnsaved", {
      postId,
      userId,
      savedCount: post.savedBy.length
    });

    res.status(200).json({
      message: "Post unsaved successfully",
      saved: false,
      savedCount: post.savedBy.length,
      status: 1,
    });
  } catch (err) {
    console.error("Unsave error:", err);
    res.status(500).json({ message: "Failed to unsave post" });
  }
};

// only fetch my post (for my posts section)
const getMyPosts = async (req, res) => {
  try {
    const userId = req.user.id;
    const posts = await UserPost.find({ userId })
      .sort({ createdAt: -1 })
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post.toObject(),
      isLiked: post.likes.some(
        (like) => like._id.toString() === userId.toString()
      ),
    }));

    res.status(200).json(postsWithLikeStatus);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch posts" });
  }
};

// // get event posts (all events created by users / admins)
const getEventPosts = async (req, res) => {
  try {
    const posts = await UserPost.find({ postType: "event" })
      .sort({ createdAt: -1 })
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post.toObject(),
      isLiked: post.likes.some(
        (like) => like._id.toString() === req.user.id.toString()
      ),
    }));

    res.status(200).json(postsWithLikeStatus);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch event posts" });
  }
};

// get job posts (all jobs created by users / admins)
const getJobPosts = async (req, res) => {
  try {
    const posts = await UserPost.find({ postType: "job" })
      .sort({ createdAt: -1 })
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post.toObject(),
      isLiked: post.likes.some(
        (like) => like._id.toString() === req.user.id.toString()
      ),
    }));

    res.status(200).json(postsWithLikeStatus);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch job posts" });
  }
};

// Fetch all posts by a specific userId (for public profile viewing)
const getPostsByUserId = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }
    const posts = await UserPost.find({ userId })
      .sort({ createdAt: -1 })
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        model: "User",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        model: "User",
        select: "FirstName LastName profileImage",
      });
    res.status(200).json(posts);
  } catch (err) {
    console.error("Error fetching posts by userId:", err);
    res.status(500).json({ message: "Failed to fetch posts by user" });
  }
};
// Get user activities (posts liked or commented by the user)
const getUserActivities = async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. User Posts
    const userPosts = await UserPost.find()
      .populate("userId", "FirstName LastName profileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const activeUserPosts = userPosts.filter(post => 
      (post.likes && post.likes.some(like => String(like._id || like) === String(userId))) ||
      (post.comments && post.comments.some(c => String(c.userId?._id || c.userId || c.user_id) === String(userId)))
    ).map((post) => ({
      ...post,
      _postType: "userPost",
      isLiked: post.likes?.some(like => String(like._id || like) === String(userId)) || false,
      isSaved: post.savedBy?.some(id => String(id) === String(userId)) || false,
    }));

    // 2. Admin Jobs
    const adminJobs = await AdminJob.find()
      .populate("postedByAdmin", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const activeAdminJobs = adminJobs.filter(job => 
      (job.likes && job.likes.some(like => String(like._id || like) === String(userId))) ||
      (job.comments && job.comments.some(c => String(c.userId?._id || c.userId || c.user_id) === String(userId)))
    ).map((job) => ({
      ...job,
      _postType: "adminJob",
      isLiked: job.likes?.some(like => String(like._id || like) === String(userId)) || false,
      isSaved: job.savedBy?.some(id => String(id) === String(userId)) || false,
    }));

    // 3. Admin Events
    const adminEvents = await AdminEvent.find()
      .populate("adminId", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const activeAdminEvents = adminEvents.filter(event => 
      (event.likes && event.likes.some(like => String(like._id || like) === String(userId))) ||
      (event.comments && event.comments.some(c => String(c.userId?._id || c.userId || c.user_id) === String(userId)))
    ).map((event) => ({
      ...event,
      _postType: "adminEvent",
      postType: "event",
      adminProfile: event.adminId,
      isLiked: event.likes?.some(like => String(like._id || like) === String(userId)) || false,
      isSaved: event.savedBy?.some(id => String(id) === String(userId)) || false,
    }));

    // 4. Admin Stories
    const adminStories = await AdminStory.find()
      .populate("adminId", "FirstName LastName Email Role ProfileImage")
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage",
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage",
      })
      .lean();

    const activeAdminStories = adminStories.filter(story => 
      (story.likes && story.likes.some(like => String(like._id || like) === String(userId))) ||
      (story.comments && story.comments.some(c => String(c.userId?._id || c.userId || c.user_id) === String(userId)))
    ).map((story) => ({
      ...story,
      _postType: "adminStory",
      postType: "story",
      adminProfile: story.adminId,
      isLiked: story.likes?.some(like => String(like._id || like) === String(userId)) || false,
      isSaved: story.savedBy?.some(id => String(id) === String(userId)) || false,
    }));

    // Combine and Sort
    const allActivities = [
      ...activeUserPosts,
      ...activeAdminJobs,
      ...activeAdminEvents,
      ...activeAdminStories,
    ].sort((a, b) => new Date(b.createdAt || b.created_at) - new Date(a.createdAt || a.created_at));

    res.status(200).json(allActivities);
  } catch (err) {
    console.error("Fetch user activities error:", err);
    res.status(500).json({ message: "Failed to fetch user activities" });
  }
};

module.exports = {
  createPost,
  getUserPosts,
  getAllPosts,
  deletePost,
  likePost,
  unlikePost,
  commentOnPost,
  replyToComment,
  deleteComment,
  editComment,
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
  toggleCommentLike,
  getUserActivities,
  toggleReplyLike,
};
