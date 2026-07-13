const { pool } = require('../config/db');

async function inspect() {
  try {
    const res = await pool.query(`
      SELECT 
        conname AS constraint_name, 
        contype AS constraint_type,
        pg_get_constraintdef(c.oid) AS constraint_definition
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname = 'alumni_village' AND conrelid = 'alumni_village.users'::regclass;
    `);
    console.log("users constraints:", res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

inspect();
