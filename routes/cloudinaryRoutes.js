const express = require('express');
const router = express.Router();
const { uploadImage } = require('../controllers/cloudinaryController');
const upload = require('../middlewares/uploadMiddleware');
const verifyUserToken = require('../middlewares/userAuthMiddleware');
const verifyToken = require('../middlewares/adminAuthMiddleware');
const { requireControl } = require('../middlewares/systemControlMiddleware');

// Admin upload
router.post('/admin/upload', verifyToken, upload.single('image'), uploadImage);

// User upload
router.post('/user/upload', verifyUserToken, requireControl('user_posting_enabled', 'User posting & uploads are temporarily disabled by the Super Admin.'), upload.single('image'), uploadImage);

module.exports = router;
