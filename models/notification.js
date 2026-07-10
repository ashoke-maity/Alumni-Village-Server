const { createPgModel } = require('../utils/pgModel');

const Notification = createPgModel('notifications', 'notification_id');

module.exports = Notification;
