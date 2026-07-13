const { pool } = require('../config/db');

async function createTables() {
  try {
    console.log("Creating post_likes and post_comments tables in NeonDB...");
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS alumni_village.post_likes (
          post_id UUID REFERENCES alumni_village.posts(post_id) ON DELETE CASCADE,
          user_id UUID REFERENCES alumni_village.users(user_id) ON DELETE CASCADE,
          PRIMARY KEY (post_id, user_id)
      );
    `);
    console.log("post_likes table created or already exists.");

    await pool.query(`
      CREATE TABLE IF NOT EXISTS alumni_village.post_comments (
          comment_id UUID PRIMARY KEY,
          post_id UUID REFERENCES alumni_village.posts(post_id) ON DELETE CASCADE,
          user_id UUID REFERENCES alumni_village.users(user_id) ON DELETE CASCADE,
          text TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("post_comments table created or already exists.");

  } catch (err) {
    console.error("Failed to create tables:", err);
  } finally {
    await pool.end();
  }
}

createTables();
