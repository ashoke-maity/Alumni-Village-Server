const express = require('express');
const router = express.Router();
const multer = require('multer');
const {
    DeveloperCreateEvent,
    DeveloperGetEvents,
    DeveloperUpdateEvent,
    DeveloperDeleteEvent
} = require('../controllers/DeveloperEventController');
const verifyToken = require('../middlewares/developerAuthMiddleware');

const upload = require('../middlewares/uploadMiddleware');

// Create new event
router.post('/developer/event', verifyToken, upload.single('media'), DeveloperCreateEvent);

// Get all developer events
// Mapping to /admin/view/events logic if applicable, but here it was /admin/events
// Note: Frontend dashboard might expect /developer/events
router.get('/developer/events', verifyToken, DeveloperGetEvents);

// Update an event by ID
router.put('/developer/event/:id', verifyToken, upload.single('media'), DeveloperUpdateEvent);

// Delete an event by ID
router.delete('/developer/event/:id', verifyToken, DeveloperDeleteEvent);

module.exports = router;
