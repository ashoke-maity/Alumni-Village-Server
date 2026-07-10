const { createPgModel } = require('../utils/pgModel');

const UserJob = createPgModel('admin_jobs', 'job_id');

module.exports = UserJob;
