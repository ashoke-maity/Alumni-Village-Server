const { createPgModel } = require('../utils/pgModel');

const AdminJob = createPgModel('admin_jobs', 'job_id');

module.exports = AdminJob;
