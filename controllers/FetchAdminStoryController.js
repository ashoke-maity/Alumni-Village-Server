const Story = require('../models/AdminStoryModel');
const Admin = require('../models/adminModel');

// Fetch all admin stories for users, including admin profile info if available
const fetchAdminStories = async (req, res) => {
  try {
    // Fetch stories and populate admin info
    const stories = await Story.find()
      .sort({ createdAt: -1 })
      .populate({
        path: 'adminId',
        select: 'FirstName LastName Email Role ProfileImage'
      })
      .populate({
        path: 'developerId',
        select: 'FirstName LastName Email Role ProfileImage'
      })
      .populate("likes", "FirstName LastName profileImage")
      .populate({
        path: "comments.userId",
        select: "FirstName LastName profileImage"
      })
      .populate({
        path: "comments.replies.userId",
        select: "FirstName LastName profileImage"
      })
      .lean();
    // Attach postedByAdmin/postedByDeveloper for each story
    const storiesWithAdmin = stories.map(story => {
      let postedByAdmin = null;
      let postedByDeveloper = null;
      if (story.adminId) {
        postedByAdmin = {
          FirstName: story.adminId.FirstName,
          LastName: story.adminId.LastName,
          Email: story.adminId.Email,
          Role: story.adminId.Role,
          ProfileImage: story.adminId.ProfileImage || '',
        };
      }
      if (story.developerId) {
        postedByDeveloper = {
          FirstName: story.developerId.FirstName,
          LastName: story.developerId.LastName,
          Email: story.developerId.Email,
          Role: story.developerId.Role,
          ProfileImage: story.developerId.ProfileImage || '',
        };
      }
      return { ...story, postedByAdmin, postedByDeveloper };
    });
    res.status(200).json({ success: true, stories: storiesWithAdmin });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch admin stories', error: error.message });
  }
};

module.exports = fetchAdminStories;
