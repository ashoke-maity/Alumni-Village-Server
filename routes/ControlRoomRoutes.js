const express = require('express');
const router = express.Router();
const {
  getSystemStatus,
  getPublicSystemStatus,
  streamSystemControls,
  updateControl,
  getServerLogs,
  clearLogs,
} = require('../controllers/ControlRoomController');
const verifyToken = require('../middlewares/developerAuthMiddleware');

// System controls (Super Admin)
router.get('/developer/control-room/status', verifyToken, getSystemStatus);
router.post('/developer/control-room/update', verifyToken, updateControl);

// Server logs (Super Admin)
router.get('/developer/control-room/logs', verifyToken, getServerLogs);
router.delete('/developer/control-room/logs', verifyToken, clearLogs);

// Public read-only controls snapshot + SSE live push stream for Admin & User portals
const publicControlRouter = express.Router();
publicControlRouter.get('/system-controls', getPublicSystemStatus);
publicControlRouter.get('/system-controls/stream', streamSystemControls);

module.exports = router;
module.exports.publicControlRouter = publicControlRouter;
