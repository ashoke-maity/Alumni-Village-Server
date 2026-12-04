const { pool } = require('../config/db');

let schemaPromise = null;

/**
 * Ensures dedicated moderation and user-to-user messaging tables exist without
 * requiring ALTER permissions or assuming optional columns on existing tables.
 */
async function ensureModerationSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.account_bans (
          account_id     TEXT NOT NULL,
          target_type    TEXT NOT NULL,
          is_banned      BOOLEAN DEFAULT TRUE,
          banned_reason  TEXT,
          banned_at      TIMESTAMPTZ DEFAULT NOW(),
          banned_by_id   TEXT,
          banned_by_role TEXT,
          banned_by_name TEXT,
          PRIMARY KEY (account_id, target_type)
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.ban_audit_logs (
          audit_id     UUID PRIMARY KEY,
          target_type  TEXT NOT NULL,
          target_id    TEXT NOT NULL,
          target_name  TEXT,
          target_email TEXT,
          action       TEXT NOT NULL,
          reason       TEXT,
          actor_type   TEXT NOT NULL,
          actor_id     TEXT,
          actor_name   TEXT,
          created_at   TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.direct_messages (
          message_id   UUID PRIMARY KEY,
          sender_id    TEXT NOT NULL,
          recipient_id TEXT NOT NULL,
          body         TEXT NOT NULL,
          is_read      BOOLEAN DEFAULT FALSE,
          read_at      TIMESTAMPTZ,
          created_at   TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_dm_pair_created
        ON alumni_village.direct_messages (sender_id, recipient_id, created_at ASC)
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_dm_recipient_read
        ON alumni_village.direct_messages (recipient_id, is_read)
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.user_blocks (
          block_id    UUID PRIMARY KEY,
          blocker_id  TEXT NOT NULL,
          blocked_id  TEXT NOT NULL,
          created_at  TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE (blocker_id, blocked_id)
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.user_reports (
          report_id             UUID PRIMARY KEY,
          reporter_id           TEXT NOT NULL,
          reporter_name         TEXT,
          reporter_email        TEXT,
          reported_user_id      TEXT NOT NULL,
          reported_user_name    TEXT,
          reported_user_email   TEXT,
          report_type           TEXT NOT NULL,
          message_id            UUID,
          reported_message_body TEXT,
          reason                TEXT NOT NULL,
          details               TEXT,
          status                TEXT DEFAULT 'pending',
          reviewed_by_role      TEXT,
          reviewed_by_name      TEXT,
          resolution_note       TEXT,
          created_at            TIMESTAMPTZ DEFAULT NOW(),
          updated_at            TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_user_reports_status_created
        ON alumni_village.user_reports (status, created_at DESC)
      `);

      // Best-effort optional mirror columns (never fatal if DB role lacks ALTER privileges)
      const banColumns = [
        'ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE',
        'ADD COLUMN IF NOT EXISTS banned_reason TEXT',
        'ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ',
        'ADD COLUMN IF NOT EXISTS banned_by_id TEXT',
        'ADD COLUMN IF NOT EXISTS banned_by_role TEXT',
        'ADD COLUMN IF NOT EXISTS banned_by_name TEXT',
      ];
      for (const colSql of banColumns) {
        try { await pool.query(`ALTER TABLE alumni_village.users ${colSql}`); } catch {}
        try { await pool.query(`ALTER TABLE alumni_village.admins ${colSql}`); } catch {}
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }

  return schemaPromise;
}

async function getAccountBanRecord(targetType, accountId) {
  try {
    await ensureModerationSchema();
    const res = await pool.query(
      `
      SELECT is_banned, banned_reason, banned_at, banned_by_role, banned_by_name
      FROM alumni_village.account_bans
      WHERE account_id = $1 AND target_type = $2
      LIMIT 1
    `,
      [String(accountId), String(targetType)]
    );
    if (res.rows.length > 0 && res.rows[0].is_banned) {
      return {
        isBanned: true,
        bannedReason: res.rows[0].banned_reason || 'Policy violation',
        bannedAt: res.rows[0].banned_at || null,
      };
    }
    return { isBanned: false, bannedReason: '' };
  } catch (err) {
    console.error('Ban lookup error:', err.message);
    return { isBanned: false, bannedReason: '' };
  }
}

module.exports = {
  ensureModerationSchema,
  getAccountBanRecord,
};
