const express = require("express");
const verifyAdminToken = require("../middlewares/adminAuthMiddleware");
const verifyDeveloperToken = require("../middlewares/developerAuthMiddleware");
const verifyUserToken = require("../middlewares/userAuthMiddleware");
const { requireControl } = require("../middlewares/systemControlMiddleware");
const checkAdminAnnControl = requireControl("admin_announcements_enabled", "Admin announcements and messaging are temporarily disabled by the Super Admin.");
const checkUserReplyControl = requireControl("user_comments_enabled", "Replies and comments are temporarily disabled by the Super Admin.");
const {
  getAlumniBatches,
  sendBatchOrAlumniMessage,
  getSentBatchMessages,
  deleteBatchMessage,
  getUserInboxMessages,
  markUserMessageRead,
  markAllUserMessagesRead,
  replyToPersonalMessageAsUser,
  replyToPersonalMessageAsStaff,
} = require("../controllers/BatchMessageController");

const adminBatchRouter = express.Router();
adminBatchRouter.get("/admin/batches", verifyAdminToken, getAlumniBatches);
adminBatchRouter.post("/admin/batch-messages", verifyAdminToken, checkAdminAnnControl, sendBatchOrAlumniMessage);
adminBatchRouter.get("/admin/batch-messages", verifyAdminToken, getSentBatchMessages);
adminBatchRouter.post("/admin/batch-messages/:messageId/reply", verifyAdminToken, checkAdminAnnControl, replyToPersonalMessageAsStaff);
adminBatchRouter.delete("/admin/batch-messages/:messageId", verifyAdminToken, checkAdminAnnControl, deleteBatchMessage);

const developerBatchRouter = express.Router();
developerBatchRouter.get("/developer/batches", verifyDeveloperToken, getAlumniBatches);
developerBatchRouter.post("/developer/batch-messages", verifyDeveloperToken, sendBatchOrAlumniMessage);
developerBatchRouter.get("/developer/batch-messages", verifyDeveloperToken, getSentBatchMessages);
developerBatchRouter.post("/developer/batch-messages/:messageId/reply", verifyDeveloperToken, replyToPersonalMessageAsStaff);
developerBatchRouter.delete("/developer/batch-messages/:messageId", verifyDeveloperToken, deleteBatchMessage);

const userMessageRouter = express.Router();
userMessageRouter.get("/user/messages", verifyUserToken, getUserInboxMessages);
userMessageRouter.put("/user/messages/read-all", verifyUserToken, markAllUserMessagesRead);
userMessageRouter.put("/user/messages/:recipientEntryId/read", verifyUserToken, markUserMessageRead);
userMessageRouter.post("/user/messages/:recipientEntryId/reply", verifyUserToken, checkUserReplyControl, replyToPersonalMessageAsUser);

module.exports = {
  adminBatchRouter,
  developerBatchRouter,
  userMessageRouter,
};
