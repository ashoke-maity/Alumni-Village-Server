const { createPgModel } = require('../utils/pgModel');

const AdminInvitation = createPgModel('admin_invitations', 'admin_invitation_id');

module.exports = AdminInvitation;