const { createPgModel } = require('../utils/pgModel');

const UserPost = createPgModel('posts', 'post_id');

module.exports = UserPost;