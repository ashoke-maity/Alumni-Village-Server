const { createPgModel } = require('../utils/pgModel');

const userDatabase = createPgModel('users', 'user_id');

module.exports = userDatabase;
