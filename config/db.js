const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE,
  ssl: {
    rejectUnauthorized: false
  }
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
