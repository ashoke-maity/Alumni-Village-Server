const { pool } = require('../config/db');

// In-memory system state (persists in DB via system_controls table)
// If the table doesn't exist yet, we gracefully fall back to defaults

const DEFAULTS = {
  // Global
  smtp_enabled:                    true,
  server_lockdown:                 false,

  // Admin Portal
  admin_portal_enabled:            true,
  admin_login_enabled:             true,
  admin_job_posting_enabled:       true,
  admin_event_posting_enabled:     true,
  admin_story_posting_enabled:     true,
  admin_announcements_enabled:     true,
  admin_donations_enabled:         true,

  // User Portal
  user_portal_enabled:             true,
  user_login_enabled:              true,
  user_registration_enabled:       true,
  user_posting_enabled:            true,
  user_comments_enabled:           true,
  user_profile_updates_enabled:    true,
};

// ── helpers ──────────────────────────────────────────────────

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS alumni_village.system_controls (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);
  // Seed defaults if not present
  for (const [key, val] of Object.entries(DEFAULTS)) {
    await pool.query(`
      INSERT INTO alumni_village.system_controls (key, value)
      VALUES ($1, $2)
      ON CONFLICT (key) DO NOTHING
    `, [key, String(val)]);
  }
}

async function ensureLogsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS alumni_village.server_logs (
      log_id      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      actor_type  TEXT NOT NULL,
      actor_id    TEXT,
      actor_name  TEXT,
      actor_email TEXT,
      action      TEXT NOT NULL,
      ip_address  TEXT,
      details     TEXT,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

async function getControls() {
  await ensureTable();
  const res = await pool.query(`SELECT key, value FROM alumni_village.system_controls`);
  const obj = { ...DEFAULTS };
  for (const row of res.rows) {
    obj[row.key] = row.value === 'true';
  }
  return obj;
}

async function setControl(key, value) {
  await ensureTable();
  await pool.query(`
    INSERT INTO alumni_village.system_controls (key, value)
    VALUES ($1, $2)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `, [key, String(value)]);
}

// ── Export helper for use in login controllers ───────────────

async function logEvent({ actorType, actorId, actorName, actorEmail, action, ipAddress, details }) {
  try {
    await ensureLogsTable();
    await pool.query(`
      INSERT INTO alumni_village.server_logs
        (actor_type, actor_id, actor_name, actor_email, action, ip_address, details)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [actorType, actorId || null, actorName || null, actorEmail || null, action, ipAddress || null, details || null]);
  } catch (err) {
    console.error('Failed to write server log:', err.message);
  }
}

// ── Check lockdown helper (for middleware use) ───────────────

async function isLockdownActive() {
  try {
    const res = await pool.query(`SELECT value FROM alumni_village.system_controls WHERE key = 'server_lockdown'`);
    return res.rows.length > 0 && res.rows[0].value === 'true';
  } catch { return false; }
}

async function isAdminPortalEnabled() {
  try {
    const res = await pool.query(`SELECT value FROM alumni_village.system_controls WHERE key = 'admin_portal_enabled'`);
    return res.rows.length === 0 || res.rows[0].value !== 'false';
  } catch { return true; }
}

async function isSmtpEnabled() {
  try {
    const res = await pool.query(`SELECT value FROM alumni_village.system_controls WHERE key = 'smtp_enabled'`);
    return res.rows.length === 0 || res.rows[0].value !== 'false';
  } catch { return true; }
}

// ── Route handlers ───────────────────────────────────────────

const getSystemStatus = async (req, res) => {
  try {
    const controls = await getControls();
    res.json({ status: 1, controls });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to fetch system status' });
  }
};

const updateControl = async (req, res) => {
  try {
    const { key, value } = req.body;
    const allowed = [
      // Global
      'smtp_enabled', 'server_lockdown',
      // Admin portal
      'admin_portal_enabled', 'admin_login_enabled', 'admin_job_posting_enabled',
      'admin_event_posting_enabled', 'admin_story_posting_enabled', 'admin_announcements_enabled',
      'admin_donations_enabled',
      // User portal
      'user_portal_enabled', 'user_login_enabled', 'user_registration_enabled',
      'user_posting_enabled', 'user_comments_enabled', 'user_profile_updates_enabled',
    ];
    if (!allowed.includes(key)) {
      return res.status(400).json({ status: 0, msg: 'Invalid control key' });
    }
    await setControl(key, value);

    // Log the action
    await logEvent({
      actorType:   'superadmin',
      actorId:     req.developer?._id,
      actorName:   req.developer ? `${req.developer.FirstName} ${req.developer.LastName}` : 'Unknown',
      actorEmail:  req.developer?.Email,
      action:      `SYSTEM_CONTROL_CHANGED: ${key} = ${value}`,
      ipAddress:   req.ip,
    });

    // Emit socket event
    req.app.get('io')?.emit('systemControlChanged', { key, value });

    res.json({ status: 1, msg: `${key} set to ${value}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to update control' });
  }
};

const getServerLogs = async (req, res) => {
  try {
    await ensureLogsTable();
    const limit  = parseInt(req.query.limit)  || 100;
    const offset = parseInt(req.query.offset) || 0;
    const type   = req.query.type || null; // filter by actor_type

    let query = `SELECT * FROM alumni_village.server_logs`;
    const values = [];

    if (type) {
      values.push(type);
      query += ` WHERE actor_type = $1`;
    }

    query += ` ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);

    const result = await pool.query(query, values);
    const countRes = await pool.query(
      type
        ? `SELECT COUNT(*) FROM alumni_village.server_logs WHERE actor_type = $1`
        : `SELECT COUNT(*) FROM alumni_village.server_logs`,
      type ? [type] : []
    );

    res.json({
      status: 1,
      logs: result.rows,
      total: parseInt(countRes.rows[0].count),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to fetch logs' });
  }
};

const clearLogs = async (req, res) => {
  try {
    await pool.query(`DELETE FROM alumni_village.server_logs`);
    await logEvent({
      actorType:  'superadmin',
      actorId:    req.developer?._id,
      actorName:  req.developer ? `${req.developer.FirstName} ${req.developer.LastName}` : 'Unknown',
      actorEmail: req.developer?.Email,
      action:     'LOGS_CLEARED',
      ipAddress:  req.ip,
    });
    res.json({ status: 1, msg: 'Logs cleared' });
  } catch (err) {
    res.status(500).json({ status: 0, msg: 'Failed to clear logs' });
  }
};

module.exports = {
  getSystemStatus,
  updateControl,
  getServerLogs,
  clearLogs,
  logEvent,
  isLockdownActive,
  isAdminPortalEnabled,
  isSmtpEnabled,
};
