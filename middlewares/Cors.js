const dotenv = require('dotenv').config();

const allowedOrigins = [
  process.env.CLIENT_ROUTE,
  process.env.ADMIN_CLIENT_ROUTE || 'http://localhost:5174',
  process.env.SUPERADMIN_CLIENT_ROUTE || 'http://localhost:5175'
].filter(Boolean);

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, curl, or postman)
    if (!origin) return callback(null, true);
    
    // Check if the origin matches any of the allowed origins or matches local development patterns
    if (allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  credentials: true
};

module.exports = corsOptions;