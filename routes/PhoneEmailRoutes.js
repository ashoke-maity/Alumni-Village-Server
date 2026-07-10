const express = require('express');
const router = express.Router();
const verifyUserToken = require('../middlewares/userAuthMiddleware');
const { fetchPhoneEmail } = require('../controllers/PhoneEmailController');

// Route to fetch phone/email data from external JSON
router.post('/user/phone-email', verifyUserToken, fetchPhoneEmail);

module.exports = router;