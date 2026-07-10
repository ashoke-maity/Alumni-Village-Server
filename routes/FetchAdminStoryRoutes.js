const express = require('express');
const router = express.Router();
const fetchAdminStories = require('../controllers/FetchAdminStoryController');

// Public route for users to fetch admin stories
router.get('/admin-stories', fetchAdminStories);

module.exports = router;
