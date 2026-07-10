const { createPgModel } = require('../utils/pgModel');

const Announcement = createPgModel('admin_announcements', 'announcement_id');

module.exports = Announcement;