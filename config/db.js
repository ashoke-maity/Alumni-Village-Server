const { Pool: PgPool } = require('pg');
const { Pool: NeonPool, neonConfig } = require('@neondatabase/serverless');
require('dotenv').config();

const connectionString = process.env.DATABASE || '';
const isNeon = /neon\.tech/i.test(connectionString);

if (isNeon && typeof globalThis.WebSocket === 'undefined') {
  neonConfig.webSocketConstructor = require('ws');
}

const pool = isNeon
  ? new NeonPool({ connectionString })
  : new PgPool({
      connectionString,
      ssl: {
        rejectUnauthorized: false
      }
    });

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err);
});

async function dbConnect() {
  try {
    const client = await pool.connect();
    console.log("Database Connected to NeonDB successfully.");
    client.release();
  } catch (err) {
    console.error("Database connection error:", err);
    process.exit(1);
  }
}

module.exports = {
  dbConnect,
  pool
};
