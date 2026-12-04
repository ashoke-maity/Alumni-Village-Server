const crypto = require('crypto');
const { pool } = require('../config/db');
const { ensureModerationSchema } = require('../utils/moderationDb');
const { logEvent, broadcastSseEvent } = require('./ControlRoomController');

function resolveActor(req) {
  if (req.developer) {
    return {
      role: 'superadmin',
      id: String(req.developer._id || req.developer.id || ''),
      name:
        [req.developer.FirstName, req.developer.LastName].filter(Boolean).join(' ').trim() ||
        'Super Admin',
    };
  }
  if (req.admin) {
    return {
      role: 'admin',
      id: String(req.admin._id || req.admin.id || ''),
      name:
        [req.admin.FirstName, req.admin.LastName].filter(Boolean).join(' ').trim() ||
        'Admin',
    };
  }
  return null;
}

const getModerationUsers = async (req, res) => {
  try {
    await ensureModerationSchema();
    const [usersRes, bansRes] = await Promise.all([
      pool.query(`SELECT * FROM alumni_village.users`),
      pool.query(`SELECT * FROM alumni_village.account_bans WHERE target_type = 'user'`),
    ]);

    const banMap = new Map();
    for (const b of bansRes.rows) {
      banMap.set(String(b.account_id), b);
    }

    const users = usersRes.rows
      .map((u) => {
        const id = String(u.user_id || u.id || '');
        const ban = banMap.get(id);
        const isBanned = Boolean((ban && ban.is_banned) || u.is_banned);
        return {
          _id: u.user_id,
          id: u.user_id,
          FirstName: u.first_name || '',
          LastName: u.last_name || '',
          Email: u.email || '',
          collegeStatus: u.college_status || '',
          department: u.department || '',
          batch: u.batch || '',
          yearOfPassout: u.year_of_passout ?? null,
          profileImage: u.profile_image || '',
          Role: u.role || 'user',
          isBanned,
          bannedReason: (ban && ban.banned_reason) || u.banned_reason || '',
          bannedAt: (ban && ban.banned_at) || u.banned_at || null,
          bannedByRole: (ban && ban.banned_by_role) || u.banned_by_role || '',
          bannedByName: (ban && ban.banned_by_name) || u.banned_by_name || '',
          createdAt: u.created_at || null,
        };
      })
      .sort((a, b) => {
        if (a.isBanned !== b.isBanned) return a.isBanned ? -1 : 1;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });

    return res.status(200).json({ status: 1, users });
  } catch (err) {
    console.error('Error fetching moderation users:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to load users for moderation.' });
  }
};

const getModerationAdmins = async (req, res) => {
  try {
    if (!req.developer) {
      return res.status(403).json({
        status: 0,
        msg: 'Only Super Admins can manage Admin bans.',
      });
    }
    await ensureModerationSchema();
    const [adminsRes, bansRes] = await Promise.all([
      pool.query(`SELECT * FROM alumni_village.admins`),
      pool.query(`SELECT * FROM alumni_village.account_bans WHERE target_type = 'admin'`),
    ]);

    const banMap = new Map();
    for (const b of bansRes.rows) {
      banMap.set(String(b.account_id), b);
    }

    const admins = adminsRes.rows
      .map((a) => {
        const id = String(a.admin_id || a.id || '');
        const ban = banMap.get(id);
        const isBanned = Boolean((ban && ban.is_banned) || a.is_banned);
        return {
          _id: a.admin_id,
          id: a.admin_id,
          FirstName: a.first_name || '',
          LastName: a.last_name || '',
          Email: a.email || '',
          AdminID: a.admin_code || a.admin_id || '',
          profileImage: a.profile_image || '',
          isBanned,
          bannedReason: (ban && ban.banned_reason) || a.banned_reason || '',
          bannedAt: (ban && ban.banned_at) || a.banned_at || null,
          bannedByName: (ban && ban.banned_by_name) || a.banned_by_name || '',
          createdAt: a.created_at || null,
        };
      })
      .sort((a, b) => {
        if (a.isBanned !== b.isBanned) return a.isBanned ? -1 : 1;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });

    return res.status(200).json({ status: 1, admins });
  } catch (err) {
    console.error('Error fetching moderation admins:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to load admins for moderation.' });
  }
};

const banAccount = async (req, res) => {
  try {
    await ensureModerationSchema();
    const actor = resolveActor(req);
    if (!actor) {
      return res.status(401).json({ status: 0, msg: 'Unauthorized.' });
    }

    const targetType = req.params.targetType === 'admin' ? 'admin' : 'user';
    const { targetId } = req.params;
    const reason = (req.body?.reason || '').trim() || 'Policy violation';

    if (targetType === 'admin' && actor.role !== 'superadmin') {
      return res.status(403).json({
        status: 0,
        msg: 'Admins can only ban users. Only Super Admins can ban admins.',
      });
    }

    if (!targetId) {
      return res.status(400).json({ status: 0, msg: 'Target ID is required.' });
    }

    const table = targetType === 'admin' ? 'alumni_village.admins' : 'alumni_village.users';
    const pkCol = targetType === 'admin' ? 'admin_id' : 'user_id';

    const lookup = await pool.query(
      `SELECT * FROM ${table} WHERE ${pkCol}::text = $1 LIMIT 1`,
      [String(targetId)]
    );

    if (lookup.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: `${targetType} account not found.` });
    }

    const targetRow = lookup.rows[0];
    const resolvedId = String(targetRow[pkCol]);
    const targetName =
      `${targetRow.first_name || ''} ${targetRow.last_name || ''}`.trim() ||
      targetRow.email ||
      resolvedId;

    const banUpsert = await pool.query(
      `
      INSERT INTO alumni_village.account_bans
        (account_id, target_type, is_banned, banned_reason, banned_at, banned_by_id, banned_by_role, banned_by_name)
      VALUES ($1, $2, TRUE, $3, NOW(), $4, $5, $6)
      ON CONFLICT (account_id, target_type)
      DO UPDATE SET
        is_banned = TRUE,
        banned_reason = EXCLUDED.banned_reason,
        banned_at = NOW(),
        banned_by_id = EXCLUDED.banned_by_id,
        banned_by_role = EXCLUDED.banned_by_role,
        banned_by_name = EXCLUDED.banned_by_name
      RETURNING banned_at
    `,
      [resolvedId, targetType, reason, actor.id, actor.role, actor.name]
    );

    // Best-effort sync to mirror columns if present
    try {
      await pool.query(
        `
        UPDATE ${table}
        SET is_banned = TRUE, banned_reason = $2, banned_at = NOW(),
            banned_by_id = $3, banned_by_role = $4, banned_by_name = $5
        WHERE ${pkCol}::text = $1
      `,
        [resolvedId, reason, actor.id, actor.role, actor.name]
      );
    } catch {}

    await pool.query(
      `
      INSERT INTO alumni_village.ban_audit_logs
        (audit_id, target_type, target_id, target_name, target_email, action, reason, actor_type, actor_id, actor_name)
      VALUES ($1, $2, $3, $4, $5, 'BAN', $6, $7, $8, $9)
    `,
      [
        crypto.randomUUID(),
        targetType,
        resolvedId,
        targetName,
        targetRow.email || '',
        reason,
        actor.role,
        actor.id,
        actor.name,
      ]
    );

    logEvent({
      actorType: actor.role,
      actorId: actor.id,
      actorName: actor.name,
      action: `ACCOUNT_BANNED: ${targetType} ${targetName}`,
      ipAddress: req.ip,
      details: reason,
    }).catch(() => {});

    const payload = {
      targetType,
      targetId: resolvedId,
      isBanned: true,
      reason,
      bannedAt: banUpsert.rows[0]?.banned_at || new Date().toISOString(),
    };

    const io = req.app.get('io');
    if (io) {
      io.to(resolvedId).emit('accountBanStatusChanged', payload);
      io.emit('accountBanStatusChanged', payload);
    }
    broadcastSseEvent('accountBanStatusChanged', payload);

    return res.status(200).json({
      status: 1,
      msg: `${targetName} has been banned.`,
      ban: payload,
    });
  } catch (err) {
    console.error('Error banning account:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to ban account.' });
  }
};

const unbanAccount = async (req, res) => {
  try {
    await ensureModerationSchema();
    const actor = resolveActor(req);
    if (!actor) {
      return res.status(401).json({ status: 0, msg: 'Unauthorized.' });
    }

    const targetType = req.params.targetType === 'admin' ? 'admin' : 'user';
    const { targetId } = req.params;

    if (targetType === 'admin' && actor.role !== 'superadmin') {
      return res.status(403).json({
        status: 0,
        msg: 'Admins can only unban users. Only Super Admins can unban admins.',
      });
    }

    const table = targetType === 'admin' ? 'alumni_village.admins' : 'alumni_village.users';
    const pkCol = targetType === 'admin' ? 'admin_id' : 'user_id';

    const lookup = await pool.query(
      `SELECT * FROM ${table} WHERE ${pkCol}::text = $1 LIMIT 1`,
      [String(targetId)]
    );

    if (lookup.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: `${targetType} account not found.` });
    }

    const targetRow = lookup.rows[0];
    const resolvedId = String(targetRow[pkCol]);
    const targetName =
      `${targetRow.first_name || ''} ${targetRow.last_name || ''}`.trim() ||
      targetRow.email ||
      resolvedId;

    await pool.query(
      `DELETE FROM alumni_village.account_bans WHERE account_id = $1 AND target_type = $2`,
      [resolvedId, targetType]
    );

    try {
      await pool.query(
        `
        UPDATE ${table}
        SET is_banned = FALSE, banned_reason = NULL, banned_at = NULL,
            banned_by_id = NULL, banned_by_role = NULL, banned_by_name = NULL
        WHERE ${pkCol}::text = $1
      `,
        [resolvedId]
      );
    } catch {}

    await pool.query(
      `
      INSERT INTO alumni_village.ban_audit_logs
        (audit_id, target_type, target_id, target_name, target_email, action, reason, actor_type, actor_id, actor_name)
      VALUES ($1, $2, $3, $4, $5, 'UNBAN', 'Ban lifted', $6, $7, $8)
    `,
      [
        crypto.randomUUID(),
        targetType,
        resolvedId,
        targetName,
        targetRow.email || '',
        actor.role,
        actor.id,
        actor.name,
      ]
    );

    logEvent({
      actorType: actor.role,
      actorId: actor.id,
      actorName: actor.name,
      action: `ACCOUNT_UNBANNED: ${targetType} ${targetName}`,
      ipAddress: req.ip,
    }).catch(() => {});

    const payload = {
      targetType,
      targetId: resolvedId,
      isBanned: false,
      reason: '',
    };

    const io = req.app.get('io');
    if (io) {
      io.to(resolvedId).emit('accountBanStatusChanged', payload);
      io.emit('accountBanStatusChanged', payload);
    }
    broadcastSseEvent('accountBanStatusChanged', payload);

    return res.status(200).json({
      status: 1,
      msg: `${targetName} has been unbanned.`,
      ban: payload,
    });
  } catch (err) {
    console.error('Error unbanning account:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to unban account.' });
  }
};

const getReports = async (req, res) => {
  try {
    await ensureModerationSchema();
    const [reportsRes, bansRes] = await Promise.all([
      pool.query(`
        SELECT *
        FROM alumni_village.user_reports
        ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
      `),
      pool.query(`SELECT account_id FROM alumni_village.account_bans WHERE target_type = 'user' AND is_banned = TRUE`),
    ]);

    const bannedSet = new Set(bansRes.rows.map((b) => String(b.account_id)));

    const reports = reportsRes.rows.map((r) => ({
      _id: r.report_id,
      id: r.report_id,
      reporterId: r.reporter_id,
      reporterName: r.reporter_name || 'User',
      reporterEmail: r.reporter_email || '',
      reportedUserId: r.reported_user_id,
      reportedUserName: r.reported_user_name || 'User',
      reportedUserEmail: r.reported_user_email || '',
      reportedIsBanned: bannedSet.has(String(r.reported_user_id)),
      reportType: r.report_type,
      messageId: r.message_id || null,
      reportedMessageBody: r.reported_message_body || '',
      reason: r.reason,
      details: r.details || '',
      status: r.status || 'pending',
      reviewedByRole: r.reviewed_by_role || '',
      reviewedByName: r.reviewed_by_name || '',
      resolutionNote: r.resolution_note || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return res.status(200).json({ status: 1, reports });
  } catch (err) {
    console.error('Error fetching reports:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to fetch reports.' });
  }
};

const updateReportStatus = async (req, res) => {
  try {
    await ensureModerationSchema();
    const actor = resolveActor(req);
    if (!actor) {
      return res.status(401).json({ status: 0, msg: 'Unauthorized.' });
    }

    const { reportId } = req.params;
    const { status, resolutionNote } = req.body || {};
    const validStatuses = ['pending', 'reviewed', 'action_taken', 'dismissed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ status: 0, msg: 'Invalid report status.' });
    }

    const updated = await pool.query(
      `
      UPDATE alumni_village.user_reports
      SET
        status = $2,
        reviewed_by_role = $3,
        reviewed_by_name = $4,
        resolution_note = $5,
        updated_at = NOW()
      WHERE report_id::text = $1
      RETURNING *
    `,
      [String(reportId), status, actor.role, actor.name, (resolutionNote || '').trim()]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: 'Report not found.' });
    }

    return res.status(200).json({
      status: 1,
      msg: 'Report status updated.',
      report: updated.rows[0],
    });
  } catch (err) {
    console.error('Error updating report status:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to update report.' });
  }
};

const getBanHistory = async (req, res) => {
  try {
    await ensureModerationSchema();
    const isSuper = Boolean(req.developer);
    const result = await pool.query(
      isSuper
        ? `SELECT * FROM alumni_village.ban_audit_logs ORDER BY created_at DESC LIMIT 100`
        : `SELECT * FROM alumni_village.ban_audit_logs WHERE target_type = 'user' ORDER BY created_at DESC LIMIT 100`
    );

    return res.status(200).json({ status: 1, history: result.rows });
  } catch (err) {
    console.error('Error fetching ban history:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to fetch ban history.' });
  }
};

const getAccountStatus = async (req, res) => {
  return res.status(200).json({ status: 1, isBanned: false });
};

module.exports = {
  getModerationUsers,
  getModerationAdmins,
  banAccount,
  unbanAccount,
  getReports,
  updateReportStatus,
  getBanHistory,
  getAccountStatus,
};
