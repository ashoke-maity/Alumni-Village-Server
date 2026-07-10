const https = require('https');
const { URL } = require('url');
const userDatabase = require('../models/userModel');

// Fetch phone/email related user data from external JSON URL and return it
const fetchPhoneEmail = (req, res) => {
  // Prefer URL from client (popup) if provided, otherwise fall back to env
  const userJsonUrl = req.body?.user_json_url || process.env.PHONE_EMAIL_URL || process.env.USER_JSON_URL;
  if (!userJsonUrl) {
    return res.status(500).json({ status: 0, msg: 'Missing user_json_url or PHONE_EMAIL_URL/USER_JSON_URL is not configured.' });
  }

  // Optional authentication headers from env (support multiple naming conventions)
  const clientKey =
    process.env.PHONE_EMAIL_CLIENT_SECRET ||
    process.env.PHONE_EMAIL_CLIENT_KEY ||
    process.env.PHONE_EMAIL_CLIENT_ID ||
    process.env.PHONE_EMAIL_CLIENT ||
    process.env.phone_email_client ||
    null;

  const apiKey =
    process.env.PHONE_EMAIL_API_KEY ||
    process.env.PHONE_EMAIL_KEY ||
    process.env.phone_email ||
    null;

  // Ensure we have an authenticated user (from verifyUserToken middleware)
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ status: 0, msg: 'Unauthorized' });
  }

  let options;
  try {
    const urlObj = new URL(userJsonUrl);
    options = {
      protocol: urlObj.protocol,
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname + (urlObj.search || ''),
      method: 'GET',
      headers: {
        accept: 'application/json',
      },
    };

    // Include auth headers only if provided
    if (clientKey) options.headers['x-client-key'] = clientKey;
    if (apiKey) options.headers['x-api-key'] = apiKey;
  } catch (err) {
    return res.status(500).json({ status: 0, msg: 'Invalid user_json_url/PHONE_EMAIL_URL/USER_JSON_URL', error: err.message });
  }

  const request = https.request(options, (resp) => {
    let data = '';

    resp.on('data', (chunk) => {
      data += chunk;
    });

    resp.on('end', async () => {
      if (resp.statusCode < 200 || resp.statusCode >= 300) {
        return res.status(resp.statusCode).json({ status: 0, msg: `Upstream responded with status ${resp.statusCode}`, body: data });
      }

      try {
        const jsonData = JSON.parse(data);

        // Access fields from the JSON, with fallbacks for common naming variations
        const user_country_code =
          jsonData.user_country_code || jsonData.country_code || jsonData.countryCode || jsonData.country || null;
        const user_phone_number =
          jsonData.user_phone_number || jsonData.phone_number || jsonData.phoneNumber || jsonData.phone || null;
        const user_first_name = jsonData.user_first_name || jsonData.first_name || jsonData.firstName || null;
        const user_last_name = jsonData.user_last_name || jsonData.last_name || jsonData.lastName || null;
        const user_email = jsonData.user_email || jsonData.email || jsonData.Email || null;

        // Sanitize values
        const sanitizedPhone = user_phone_number ? String(user_phone_number).replace(/\D/g, '') : '';
        const sanitizedCountry = user_country_code ? String(user_country_code).replace(/[^+\d]/g, '') : '';
        const sanitizedEmail = user_email ? String(user_email).trim().toLowerCase() : '';

        // Persist into user profile
        let updatedUser = null;
        try {
          const update = {};
          if (sanitizedPhone) {
            update.phoneNumber = sanitizedPhone;
            update.phoneVerified = true;
          }
          if (sanitizedCountry) update.countryCode = sanitizedCountry;
          if (sanitizedEmail) {
            update.Email = sanitizedEmail; // optional: update email if verified by phone.email
            update.emailVerified = true;
          }
          if (Object.keys(update).length > 0) {
            updatedUser = await userDatabase.findByIdAndUpdate(userId, update, { new: true });
          }
        } catch (dbErr) {
          return res.status(500).json({ status: 0, msg: 'Failed to persist phone/email data', error: dbErr.message });
        }

        return res.status(200).json({
          status: 1,
          msg: 'Fetched and persisted phone/email data',
          data: {
            user_country_code: sanitizedCountry || null,
            user_phone_number: sanitizedPhone || null,
            user_first_name,
            user_last_name,
            user_email: sanitizedEmail || null,
          },
          user: updatedUser
            ? {
                _id: updatedUser._id,
                FirstName: updatedUser.FirstName,
                LastName: updatedUser.LastName,
                Email: updatedUser.Email,
                phoneNumber: updatedUser.phoneNumber,
                countryCode: updatedUser.countryCode || '',
                emailVerified: updatedUser.emailVerified || false,
                phoneVerified: updatedUser.phoneVerified || false,
                profileImage: updatedUser.profileImage || '',
              }
            : null,
        });
      } catch (err) {
        return res.status(500).json({ status: 0, msg: 'Invalid JSON response from upstream', error: err.message });
      }
    });
  });

  request.on('error', (err) => {
    return res.status(500).json({ status: 0, msg: 'Error fetching JSON from upstream', error: err.message });
  });

  request.end();
};

module.exports = { fetchPhoneEmail };
