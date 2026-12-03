const crypto = require('crypto');
const { pool } = require('../config/db');

const DEFAULTS = {
  // Global
  smtp_enabled: true,
  server_lockdown: false,

  // Admin Portal
  admin_portal_enabled: true,
  admin_login_enabled: true,
  admin_job_posting_enabled: true,
  admin_event_posting_enabled: true,
  admin_story_posting_enabled: true,
  admin_announcements_enabled: true,
  admin_donations_enabled: true,

  // User Portal
  user_portal_enabled: true,
  user_login_enabled: true,
  user_registration_enabled: true,
  user_posting_enabled: true,
  user_comments_enabled: true,
  user_profile_updates_enabled: true,
};

let initPromise = null;
let logsInitPromise = null;
let controlsCache = null;

async function ensureTable() {
  if (!initPromise) {
    initPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS alumni_village.system_controls (
          key   TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `);
      for (const [key, val] of Object.entries(DEFAULTS)) {
        await pool.query(
          `
          INSERT INTO alumni_village.system_controls (key, value)
          VALUES ($1, $2)
          ON CONFLICT (key) DO NOTHING
        `,
          [key, String(val)]
        );
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function ensureLogsTable() {
  if (!logsInitPromise) {
    logsInitPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS alumni_village.server_logs (
          log_id      UUID PRIMARY KEY,
          actor_type  TEXT NOT NULL,
          actor_id    TEXT,
          actor_name  TEXT,
          actor_email TEXT,
          action      TEXT NOT NULL,
          ip_address  TEXT,
          details     TEXT,
          created_at  TIMESTAMPTZ DEFAULT NOW()
        )
      `)
      .catch((err) => {
        logsInitPromise = null;
        throw err;
      });
  }
  return logsInitPromise;
}

async function getControls(forceRefresh = false) {
  if (controlsCache && !forceRefresh) {
    return { ...controlsCache };
  }
  await ensureTable();
  const res = await pool.query(`SELECT key, value FROM alumni_village.system_controls`);
  const obj = { ...DEFAULTS };
  for (const row of res.rows) {
    obj[row.key] = row.value === 'true';
  }
  controlsCache = obj;
  return { ...obj };
}

async function setControl(key, value) {
  const boolVal = Boolean(value);
  await ensureTable();
  await pool.query(
    `
    INSERT INTO alumni_village.system_controls (key, value)
    VALUES ($1, $2)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `,
    [key, String(boolVal)]
  );
  if (!controlsCache) {
    controlsCache = { ...DEFAULTS };
  }
  controlsCache[key] = boolVal;
  return { ...controlsCache };
}

function resetControlCache() {
  controlsCache = null;
  initPromise = null;
}

async function logEvent({ actorType, actorId, actorName, actorEmail, action, ipAddress, details }) {
  try {
    await ensureLogsTable();
    await pool.query(
      `
      INSERT INTO alumni_village.server_logs
        (log_id, actor_type, actor_id, actor_name, actor_email, action, ip_address, details)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
      [
        crypto.randomUUID(),
        actorType,
        actorId ? String(actorId) : null,
        actorName || null,
        actorEmail || null,
        action,
        ipAddress || null,
        details || null,
      ]
    );
  } catch (err) {
    console.error('Failed to write server log:', err.message);
  }
}

async function isControlEnabled(key) {
  try {
    const controls = await getControls();
    return Boolean(controls[key]);
  } catch {
    return Boolean(DEFAULTS[key]);
  }
}

async function isLockdownActive() {
  try {
    const controls = await getControls();
    return Boolean(controls.server_lockdown);
  } catch {
    return false;
  }
}

async function isAdminPortalEnabled() {
  try {
    const controls = await getControls();
    return Boolean(controls.admin_portal_enabled);
  } catch {
    return true;
  }
}

async function isSmtpEnabled() {
  try {
    const controls = await getControls();
    return Boolean(controls.smtp_enabled);
  } catch {
    return true;
  }
}

// ── Route handlers ───────────────────────────────────────────

const getSystemStatus = async (req, res) => {
  try {
    const controls = await getControls(true);
    res.json({ status: 1, controls });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to fetch system status' });
  }
};

const getPublicSystemStatus = async (req, res) => {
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
    const allowed = Object.keys(DEFAULTS);
    if (!allowed.includes(key)) {
      return res.status(400).json({ status: 0, msg: 'Invalid control key' });
    }
    const boolVal = value === true || value === 'true';
    const updatedControls = await setControl(key, boolVal);

    await logEvent({
      actorType: 'superadmin',
      actorId: req.developer?._id,
      actorName: req.developer
        ? `${req.developer.FirstName} ${req.developer.LastName}`.trim()
        : 'Super Admin',
      actorEmail: req.developer?.Email,
      action: `SYSTEM_CONTROL_CHANGED: ${key} = ${boolVal}`,
      ipAddress: req.ip,
    });

    req.app.get('io')?.emit('systemControlChanged', {
      key,
      value: boolVal,
      controls: updatedControls,
    });

    res.json({
      status: 1,
      msg: `${key} set to ${boolVal}`,
      controls: updatedControls,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to update control' });
  }
};

const getServerLogs = async (req, res) => {
  try {
    await ensureLogsTable();
    const limit = parseInt(req.query.limit, 10) || 100;
    const offset = parseInt(req.query.offset, 10) || 0;
    const type = req.query.type || null;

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
      total: parseInt(countRes.rows[0].count, 10),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 0, msg: 'Failed to fetch logs' });
  }
};

const clearLogs = async (req, res) => {
  try {
    await ensureLogsTable();
    await pool.query(`DELETE FROM alumni_village.server_logs`);
    await logEvent({
      actorType: 'superadmin',
      actorId: req.developer?._id,
      actorName: req.developer
        ? `${req.developer.FirstName} ${req.developer.LastName}`.trim()
        : 'Super Admin',
      actorEmail: req.developer?.Email,
      action: 'LOGS_CLEARED',
      ipAddress: req.ip,
    });
    res.json({ status: 1, msg: 'Logs cleared' });
  } catch (err) {
    res.status(500).json({ status: 0, msg: 'Failed to clear logs' });
  }
};

module.exports = {
  DEFAULTS,
  getControls,
  setControl,
  resetControlCache,
  getSystemStatus,
  getPublicSystemStatus,
  updateControl,
  getServerLogs,
  clearLogs,
  logEvent,
  isControlEnabled,
  isLockdownActive,
  isAdminPortalEnabled,
  isSmtpEnabled,
};
