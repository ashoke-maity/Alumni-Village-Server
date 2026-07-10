const { createPgModel } = require('../utils/pgModel');

const Story = createPgModel('stories', 'story_id');

module.exports = Story;
