const express = require('express');
const router = express.Router();
const {
  getSystemStatus,
  updateControl,
  getServerLogs,
  clearLogs,
} = require('../controllers/ControlRoomController');
const verifyToken = require('../middlewares/developerAuthMiddleware');

// System controls
router.get('/developer/control-room/status',  verifyToken, getSystemStatus);
router.post('/developer/control-room/update', verifyToken, updateControl);

// Server logs
router.get('/developer/control-room/logs',   verifyToken, getServerLogs);
router.delete('/developer/control-room/logs', verifyToken, clearLogs);

module.exports = router;
