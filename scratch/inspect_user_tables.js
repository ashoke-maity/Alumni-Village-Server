const { dbConnect } = require('../config/db');
const { Pool } = require('pg');
require('dotenv').config();

async function test() {
  const pool = new Pool({
    connectionString: process.env.DATABASE,
    ssl: { rejectUnauthorized: false }
  });

  try {
    const resInv = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'alumni_village' AND table_name = 'user_invitations'
    `);
    console.log("=== COLUMNS IN alumni_village.user_invitations ===");
    resInv.rows.forEach(row => {
      console.log(`${row.column_name}: ${row.data_type}`);
    });

    const resUsers = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'alumni_village' AND table_name = 'users'
    `);
    console.log("\n=== COLUMNS IN alumni_village.users ===");
    resUsers.rows.forEach(row => {
      console.log(`${row.column_name}: ${row.data_type}`);
    });
  } catch (err) {
    console.error("ERROR:", err);
  }
  await pool.end();
  process.exit(0);
}

test();
