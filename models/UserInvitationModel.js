const { createPgModel } = require('../utils/pgModel');

const UserInvitation = createPgModel('user_invitations', 'user_invitation_id');

module.exports = UserInvitation;
