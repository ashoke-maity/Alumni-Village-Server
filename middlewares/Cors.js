const dotenv = require('dotenv').config();

function normalizeOrigin(url) {
  return String(url || '').trim().replace(/\/+$/, '').toLowerCase();
}

function getAllowedOrigins() {
  const raw = [
    process.env.CLIENT_ROUTE,
    process.env.ADMIN_CLIENT_ROUTE,
    process.env.SUPERADMIN_CLIENT_ROUTE,
    process.env.CORS_ORIGINS,
  ]
    .filter(Boolean)
    .flatMap((v) => String(v).split(','))
    .map(normalizeOrigin)
    .filter(Boolean);
  return Array.from(new Set(raw));
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  const norm = normalizeOrigin(origin);
  if (norm.startsWith('http://localhost:') || norm.startsWith('http://127.0.0.1:')) {
    return true;
  }
  const allowedOrigins = getAllowedOrigins();
  return allowedOrigins.includes(norm);
}

const corsOptions = {
  origin: function (origin, callback) {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Not allowed by CORS: ${origin}`));
    }
  },
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  credentials: true,
};

module.exports = corsOptions;
module.exports.isOriginAllowed = isOriginAllowed;
module.exports.getAllowedOrigins = getAllowedOrigins;
