const { createPgModel } = require('../utils/pgModel');

const adminDatabase = createPgModel('admins', 'admin_id');

module.exports = adminDatabase;
