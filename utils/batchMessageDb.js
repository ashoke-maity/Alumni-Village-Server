const { pool } = require("../config/db");

let initPromise = null;

/**
 * Ensures the batch messaging tables and indexes exist in alumni_village.
 */
async function ensureBatchMessageTables() {
  if (!initPromise) {
    initPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.batch_messages (
          message_id UUID PRIMARY KEY,
          sender_type TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          target_type TEXT NOT NULL,
          batch_key TEXT NOT NULL,
          recipient_user_id TEXT,
          recipient_name TEXT,
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.batch_message_recipients (
          recipient_entry_id UUID PRIMARY KEY,
          message_id UUID NOT NULL REFERENCES alumni_village.batch_messages(message_id) ON DELETE CASCADE,
          user_id TEXT NOT NULL,
          is_read BOOLEAN DEFAULT FALSE,
          read_at TIMESTAMPTZ,
          notification_dismissed BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE (message_id, user_id)
        )
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_batch_msg_recipients_user
        ON alumni_village.batch_message_recipients (user_id, created_at DESC)
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_batch_messages_created
        ON alumni_village.batch_messages (created_at DESC)
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.batch_message_replies (
          reply_id UUID PRIMARY KEY,
          message_id UUID NOT NULL REFERENCES alumni_village.batch_messages(message_id) ON DELETE CASCADE,
          sender_type TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_batch_msg_replies_msg
        ON alumni_village.batch_message_replies (message_id, created_at ASC)
      `);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}

/**
 * Resolves an alumnus's batch key primarily from year_of_passout, falling back to batch.
 */
function resolveBatchKey(row) {
  if (
    row.year_of_passout !== null &&
    row.year_of_passout !== undefined &&
    String(row.year_of_passout).trim() !== ""
  ) {
    return String(row.year_of_passout).trim();
  }
  if (
    row.batch !== null &&
    row.batch !== undefined &&
    String(row.batch).trim() !== ""
  ) {
    return String(row.batch).trim();
  }
  return "Unassigned";
}

function formatBatchLabel(batchKey) {
  if (!batchKey || batchKey === "Unassigned") return "Unassigned Batch";
  return /^\d{4}$/.test(batchKey) ? `Batch of ${batchKey}` : `Batch ${batchKey}`;
}

function isAlumnusRow(row) {
  if (!row) return false;
  const status = String(row.college_status || "").trim().toLowerCase();
  const role = String(row.role || "user").trim().toLowerCase();
  return status === "alumni" && role === "user";
}

function mapAlumnusRow(row) {
  return {
    _id: row.user_id,
    id: row.user_id,
    FirstName: row.first_name || "",
    LastName: row.last_name || "",
    Email: row.email || "",
    profileImage: row.profile_image || "",
    collegeStatus: row.college_status || "",
    yearOfPassout: row.year_of_passout ?? null,
    startingYear: row.starting_year ?? null,
    batch: row.batch || "",
    department: row.department || "",
    course: row.course || "",
    specialization: row.specialization || "",
    rollNumber: row.roll_number || "",
    companyName: row.company_name || "",
    jobTitle: row.job_title || "",
    createdAt: row.created_at || null,
  };
}

module.exports = {
  ensureBatchMessageTables,
  resolveBatchKey,
  formatBatchLabel,
  isAlumnusRow,
  mapAlumnusRow,
};
