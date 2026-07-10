const { createPgModel } = require('../utils/pgModel');

const Event = createPgModel('events', 'event_id');

module.exports = Event;