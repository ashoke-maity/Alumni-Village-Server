const Notification = require("../models/notification");

const User = require("../models/userModel");

const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const { unread } = req.query;

    const query = { recipient: userId };
    if (unread === "true") query.isRead = false;

    let notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .populate("sender", "FirstName LastName");

    // Fetch the current user to check pending requests
    const user = await User.findById(userId).select("FollowRequests");

    if (user) {
      const validNotifications = [];
      const notificationsToDelete = [];

      for (const notif of notifications) {
        if (notif.type === "follow-request" && notif.sender) {
          // If the sender is NOT in FollowRequests, it means the request is already handled (accepted/rejected)
          const isPending = user.FollowRequests.includes(notif.sender._id);

          if (!isPending) {
            notificationsToDelete.push(notif._id);
            continue; // Skip adding to valid list
          }
        }
        validNotifications.push(notif);
      }

      // Bulk delete stale notifications
      if (notificationsToDelete.length > 0) {
        await Notification.deleteMany({ _id: { $in: notificationsToDelete } });
        console.log(`Cleaned up ${notificationsToDelete.length} stale notifications.`);
        notifications = validNotifications;
      }
    }

    res.status(200).json({ status: 1, notifications });
  } catch (err) {
    console.error("Fetch Notifications Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;

    await Notification.findByIdAndUpdate(notificationId, { isRead: true });

    res.status(200).json({ status: 1, msg: "Notification marked as read" });
  } catch (err) {
    console.error("Mark Read Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;

    await Notification.findByIdAndDelete(notificationId);

    res.status(200).json({ status: 1, msg: "Notification deleted" });
  } catch (err) {
    console.error("Delete Notification Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

module.exports = {
  getNotifications,
  markNotificationAsRead,
  deleteNotification,
};