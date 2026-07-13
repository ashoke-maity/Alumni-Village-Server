const Notification = require("../models/notification");

/**
 * Creates a notification in the database and emits it in real-time
 * to the recipient user's private socket room.
 * 
 * @param {object} io - Socket.io server instance
 * @param {object} data - Notification fields (recipient, sender, type, message)
 */
const createAndEmitNotification = async (io, data) => {
  try {
    const notif = await Notification.create(data);
    
    // Fetch and populate the sender's info for UI display
    const populatedNotif = await Notification.findById(notif._id || notif.id)
      .populate("sender", "FirstName LastName profileImage");

    if (io && data.recipient) {
      const room = data.recipient.toString();
      io.to(room).emit("newNotification", populatedNotif);
      console.log(`Live notification emitted to room ${room}: ${data.message}`);
    }
    
    return notif;
  } catch (err) {
    console.error("Error in createAndEmitNotification:", err);
  }
};

module.exports = { createAndEmitNotification };
