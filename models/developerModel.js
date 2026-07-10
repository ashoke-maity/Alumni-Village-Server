const { createPgModel } = require('../utils/pgModel');

const developerDatabase = createPgModel('super_admins', 'super_admin_id');

module.exports = developerDatabase;
