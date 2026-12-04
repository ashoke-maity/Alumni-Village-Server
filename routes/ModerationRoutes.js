const express = require('express');
const verifyAdminToken = require('../middlewares/adminAuthMiddleware');
const verifyDeveloperToken = require('../middlewares/developerAuthMiddleware');
const verifyUserToken = require('../middlewares/userAuthMiddleware');
const {
  getModerationUsers,
  getModerationAdmins,
  banAccount,
  unbanAccount,
  getReports,
  updateReportStatus,
  getBanHistory,
  getAccountStatus,
} = require('../controllers/ModerationController');

const adminModerationRouter = express.Router();
adminModerationRouter.get('/admin/account-status', verifyAdminToken, getAccountStatus);
adminModerationRouter.get('/admin/moderation/users', verifyAdminToken, getModerationUsers);
adminModerationRouter.post('/admin/moderation/ban/:targetType/:targetId', verifyAdminToken, banAccount);
adminModerationRouter.post('/admin/moderation/unban/:targetType/:targetId', verifyAdminToken, unbanAccount);
adminModerationRouter.get('/admin/moderation/reports', verifyAdminToken, getReports);
adminModerationRouter.patch('/admin/moderation/reports/:reportId', verifyAdminToken, updateReportStatus);
adminModerationRouter.get('/admin/moderation/history', verifyAdminToken, getBanHistory);

const developerModerationRouter = express.Router();
developerModerationRouter.get('/developer/moderation/users', verifyDeveloperToken, getModerationUsers);
developerModerationRouter.get('/developer/moderation/admins', verifyDeveloperToken, getModerationAdmins);
developerModerationRouter.post('/developer/moderation/ban/:targetType/:targetId', verifyDeveloperToken, banAccount);
developerModerationRouter.post('/developer/moderation/unban/:targetType/:targetId', verifyDeveloperToken, unbanAccount);
developerModerationRouter.get('/developer/moderation/reports', verifyDeveloperToken, getReports);
developerModerationRouter.patch('/developer/moderation/reports/:reportId', verifyDeveloperToken, updateReportStatus);
developerModerationRouter.get('/developer/moderation/history', verifyDeveloperToken, getBanHistory);

const userStatusRouter = express.Router();
userStatusRouter.get('/user/account-status', verifyUserToken, getAccountStatus);

module.exports = {
  adminModerationRouter,
  developerModerationRouter,
  userStatusRouter,
};
