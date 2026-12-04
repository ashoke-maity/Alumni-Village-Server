const express = require('express');
const verifyUserToken = require('../middlewares/userAuthMiddleware');
const {
  getDirectConversations,
  getDirectThread,
  sendDirectMessage,
  blockUser,
  unblockUser,
  reportUserOrMessage,
} = require('../controllers/DirectMessageController');

const directMessageRouter = express.Router();

directMessageRouter.get('/user/p2p/conversations', verifyUserToken, getDirectConversations);
directMessageRouter.get('/user/p2p/messages/:peerId', verifyUserToken, getDirectThread);
directMessageRouter.post('/user/p2p/messages/:peerId', verifyUserToken, sendDirectMessage);
directMessageRouter.post('/user/p2p/block/:peerId', verifyUserToken, blockUser);
directMessageRouter.delete('/user/p2p/block/:peerId', verifyUserToken, unblockUser);
directMessageRouter.post('/user/p2p/report', verifyUserToken, reportUserOrMessage);

module.exports = directMessageRouter;
