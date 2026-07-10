const mongoose = require("mongoose");
const Event = require('../models/AdminEventModel');
const Admin = require('../models/adminModel');

// Controller to fetch events posted by admin for users
const UserFetchAdminEvents = async (req, res) => {
  try {
    // Fetch all events and populate admin info
    const events = await Event.find().sort({ eventDate: -1 })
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
    // Attach postedByAdmin/postedByDeveloper for each event
    const eventsWithAdmin = events.map(event => {
      let postedByAdmin = null;
      let postedByDeveloper = null;
      if (event.adminId) {
        postedByAdmin = {
          FirstName: event.adminId.FirstName,
          LastName: event.adminId.LastName,
          Email: event.adminId.Email,
          Role: event.adminId.Role,
          ProfileImage: event.adminId.ProfileImage || '',
        };
      }
      if (event.developerId) {
        postedByDeveloper = {
          FirstName: event.developerId.FirstName,
          LastName: event.developerId.LastName,
          Email: event.developerId.Email,
          Role: event.developerId.Role,
          ProfileImage: event.developerId.ProfileImage || '',
        };
      }
      return { ...event, postedByAdmin, postedByDeveloper };
    });
    res.status(200).json({ success: true, events: eventsWithAdmin });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch admin events', error: error.message });
  }
};

module.exports = UserFetchAdminEvents;
