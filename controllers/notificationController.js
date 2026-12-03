const Notification = require("../models/notification");
const User = require("../models/userModel");
const { pool } = require("../config/db");
const { ensureBatchMessageTables } = require("../utils/batchMessageDb");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    // Merge non-dismissed admin/super-admin message notifications
    await ensureBatchMessageTables();
    const msgParams = [String(userId)];
    const unreadClause = unread === "true" ? "AND r.is_read = FALSE" : "";
    const msgRes = await pool.query(
      `
      SELECT
        r.recipient_entry_id,
        r.is_read,
        m.message_id,
        m.sender_type,
        m.sender_name,
        m.subject,
        m.created_at
      FROM alumni_village.batch_message_recipients r
      INNER JOIN alumni_village.batch_messages m
        ON m.message_id = r.message_id
      WHERE r.user_id = $1
        AND r.notification_dismissed = FALSE
        ${unreadClause}
      ORDER BY m.created_at DESC
    `,
      msgParams
    );

    const adminMessageNotifs = msgRes.rows.map((row) => {
      const roleLabel = row.sender_type === "developer" ? "Super Admin" : "Admin";
      return {
        _id: row.recipient_entry_id,
        type: "admin-message",
        message: `${roleLabel} (${row.sender_name}): ${row.subject}`,
        isRead: Boolean(row.is_read),
        createdAt: row.created_at,
        messageId: row.message_id,
      };
    });

    const combined = [...notifications, ...adminMessageNotifs].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );

    res.status(200).json({ status: 1, notifications: combined });
  } catch (err) {
    console.error("Fetch Notifications Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = String(req.user.id);

    await Notification.findByIdAndUpdate(notificationId, { isRead: true });

    if (UUID_REGEX.test(notificationId)) {
      await ensureBatchMessageTables();
      await pool.query(
        `
        UPDATE alumni_village.batch_message_recipients
        SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
        WHERE recipient_entry_id = $1 AND user_id = $2
      `,
        [notificationId, userId]
      );
    }

    res.status(200).json({ status: 1, msg: "Notification marked as read" });
  } catch (err) {
    console.error("Mark Read Error:", err);
    res.status(500).json({ status: 0, msg: "Server error" });
  }
};

const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = String(req.user.id);

    await Notification.findByIdAndDelete(notificationId);

    if (UUID_REGEX.test(notificationId)) {
      await ensureBatchMessageTables();
      await pool.query(
        `
        UPDATE alumni_village.batch_message_recipients
        SET notification_dismissed = TRUE
        WHERE recipient_entry_id = $1 AND user_id = $2
      `,
        [notificationId, userId]
      );
    }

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