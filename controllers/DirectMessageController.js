const crypto = require('crypto');
const { pool } = require('../config/db');
const { ensureModerationSchema, getAccountBanRecord } = require('../utils/moderationDb');
const { getUserConnectionState } = require('../utils/connectionHelper');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapPeerUser(row, conn = {}, block = {}, msgMeta = {}) {
  return {
    _id: row.user_id,
    id: row.user_id,
    FirstName: row.first_name || '',
    LastName: row.last_name || '',
    Email: row.email || '',
    profileImage: row.profile_image || '',
    collegeStatus: row.college_status || '',
    yearOfPassout: row.year_of_passout ?? null,
    department: row.department || '',
    isConnected: Boolean(conn.isConnected),
    aFollowsB: Boolean(conn.aFollowsB),
    bFollowsA: Boolean(conn.bFollowsA),
    blockedByMe: Boolean(block.blockedByMe),
    blockedByOther: Boolean(block.blockedByOther),
    sentByMeCount: Number(msgMeta.sentByMeCount || 0),
    unreadCount: Number(msgMeta.unreadCount || 0),
    lastMessage: msgMeta.lastMessage || '',
    lastMessageAt: msgMeta.lastMessageAt || null,
    lastSenderId: msgMeta.lastSenderId || null,
  };
}

/**
 * Lists all active non-banned users (other than self) along with conversation summary,
 * connection status, pre-connection message count, and block flags.
 */
const getDirectConversations = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);

    const [usersRes, bansRes, msgsRes, blocksRes, connPairsRes] = await Promise.all([
      pool.query(
        `
        SELECT *
        FROM alumni_village.users
        WHERE user_id::text <> $1
      `,
        [me]
      ),
      pool.query(`SELECT account_id FROM alumni_village.account_bans WHERE target_type = 'user' AND is_banned = TRUE`),
      pool.query(
        `
        SELECT message_id, sender_id, recipient_id, body, is_read, created_at
        FROM alumni_village.direct_messages
        WHERE sender_id = $1 OR recipient_id = $1
        ORDER BY created_at DESC
      `,
        [me]
      ),
      pool.query(
        `
        SELECT blocker_id, blocked_id
        FROM alumni_village.user_blocks
        WHERE blocker_id = $1 OR blocked_id = $1
      `,
        [me]
      ),
      // Pull direct follow/connection edges in one shot so N users need zero per-user queries
      (async () => {
        try {
          const r1 = await pool.query(
            `SELECT following_id AS peer_id FROM alumni_village.user_following WHERE user_id::text = $1`,
            [me]
          );
          const r2 = await pool.query(
            `SELECT follower_id AS peer_id FROM alumni_village.user_followers WHERE user_id::text = $1`,
            [me]
          );
          return {
            following: new Set(r1.rows.map((r) => String(r.peer_id))),
            followers: new Set(r2.rows.map((r) => String(r.peer_id))),
          };
        } catch {
          return { following: new Set(), followers: new Set() };
        }
      })(),
    ]);

    const msgSummaryMap = new Map();
    for (const m of msgsRes.rows) {
      const peerId = String(m.sender_id) === me ? String(m.recipient_id) : String(m.sender_id);
      if (!msgSummaryMap.has(peerId)) {
        msgSummaryMap.set(peerId, {
          lastMessage: m.body,
          lastMessageAt: m.created_at,
          lastSenderId: String(m.sender_id),
          sentByMeCount: 0,
          unreadCount: 0,
        });
      }
      const entry = msgSummaryMap.get(peerId);
      if (String(m.sender_id) === me) {
        entry.sentByMeCount += 1;
      } else if (!m.is_read) {
        entry.unreadCount += 1;
      }
    }

    const bannedSet = new Set(bansRes.rows.map((b) => String(b.account_id)));

    const blockedByMeSet = new Set();
    const blockedByOtherSet = new Set();
    for (const b of blocksRes.rows) {
      if (String(b.blocker_id) === me) blockedByMeSet.add(String(b.blocked_id));
      if (String(b.blocked_id) === me) blockedByOtherSet.add(String(b.blocker_id));
    }

    const peers = usersRes.rows
      .filter((row) => {
        const pid = String(row.user_id);
        const role = String(row.role || 'user').trim().toLowerCase();
        return role === 'user' && !bannedSet.has(pid) && !row.is_banned;
      })
      .map((row) => {
      const pid = String(row.user_id);
      const aFollowsB = connPairsRes.following.has(pid);
      const bFollowsA = connPairsRes.followers.has(pid);
      const isConnected = aFollowsB || bFollowsA;
      return mapPeerUser(
        row,
        { isConnected, aFollowsB, bFollowsA },
        {
          blockedByMe: blockedByMeSet.has(pid),
          blockedByOther: blockedByOtherSet.has(pid),
        },
        msgSummaryMap.get(pid) || {}
      );
    });

    // Sort peers with existing conversations (newest first), then connected, then alphabetical
    peers.sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) {
        return new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      if (a.isConnected !== b.isConnected) return a.isConnected ? -1 : 1;
      return `${a.FirstName} ${a.LastName}`.localeCompare(`${b.FirstName} ${b.LastName}`);
    });

    const totalUnread = peers.reduce((sum, p) => sum + p.unreadCount, 0);

    return res.status(200).json({
      status: 1,
      peers,
      totalUnread,
    });
  } catch (err) {
    console.error('Error fetching direct conversations:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to load conversations.' });
  }
};

/**
 * Fetches direct messages with a specific user, marks incoming as read,
 * and returns connection/block/1-message-limit status.
 */
const getDirectThread = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);
    const { peerId } = req.params;

    if (!peerId || String(peerId) === me) {
      return res.status(400).json({ status: 0, msg: 'Valid recipient user ID is required.' });
    }

    const peerRes = await pool.query(
      `SELECT * FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
      [String(peerId)]
    );

    if (peerRes.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: 'User not found.' });
    }

    const peerRow = peerRes.rows[0];
    const peerBan = await getAccountBanRecord('user', peerId);
    const peerIsBanned = peerBan.isBanned || Boolean(peerRow.is_banned);
    const [conn, blocksRes, msgsRes] = await Promise.all([
      getUserConnectionState(me, peerId),
      pool.query(
        `
        SELECT blocker_id, blocked_id
        FROM alumni_village.user_blocks
        WHERE (blocker_id = $1 AND blocked_id = $2)
           OR (blocker_id = $2 AND blocked_id = $1)
      `,
        [me, String(peerId)]
      ),
      pool.query(
        `
        SELECT message_id, sender_id, recipient_id, body, is_read, read_at, created_at
        FROM alumni_village.direct_messages
        WHERE (sender_id = $1 AND recipient_id = $2)
           OR (sender_id = $2 AND recipient_id = $1)
        ORDER BY created_at ASC
      `,
        [me, String(peerId)]
      ),
    ]);

    // Mark incoming messages as read
    await pool.query(
      `
      UPDATE alumni_village.direct_messages
      SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
      WHERE sender_id = $1 AND recipient_id = $2 AND is_read = FALSE
    `,
      [String(peerId), me]
    );

    const blockedByMe = blocksRes.rows.some((b) => String(b.blocker_id) === me);
    const blockedByOther = blocksRes.rows.some((b) => String(b.blocker_id) === String(peerId));
    const sentByMeCount = msgsRes.rows.filter((m) => String(m.sender_id) === me).length;

    const messages = msgsRes.rows.map((m) => ({
      _id: m.message_id,
      id: m.message_id,
      senderId: String(m.sender_id),
      recipientId: String(m.recipient_id),
      body: m.body,
      isRead: Boolean(m.is_read),
      readAt: m.read_at,
      createdAt: m.created_at,
    }));

    return res.status(200).json({
      status: 1,
      peer: {
        ...mapPeerUser(
          peerRow,
          conn,
          { blockedByMe, blockedByOther },
          { sentByMeCount }
        ),
        isBanned: peerIsBanned,
      },
      messages,
      canSend:
        !peerIsBanned &&
        !blockedByMe &&
        !blockedByOther &&
        (conn.isConnected || sentByMeCount < 1),
      remainingBeforeConnect: conn.isConnected ? null : Math.max(0, 1 - sentByMeCount),
    });
  } catch (err) {
    console.error('Error loading direct thread:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to load messages.' });
  }
};

/**
 * Sends a user-to-user direct message.
 * Enforces block rules and the strict 1-message limit prior to accepted connection.
 */
const sendDirectMessage = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);
    const { peerId } = req.params;
    const trimmedBody = req.body?.body ? String(req.body.body).trim() : '';

    if (!peerId || String(peerId) === me) {
      return res.status(400).json({ status: 0, msg: 'Invalid recipient user.' });
    }
    if (!trimmedBody) {
      return res.status(400).json({ status: 0, msg: 'Message cannot be empty.' });
    }

    const peerRes = await pool.query(
      `SELECT * FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
      [String(peerId)]
    );

    const peerRow = peerRes.rows[0];
    const peerRole = String(peerRow?.role || 'user').trim().toLowerCase();
    if (!peerRow || peerRole !== 'user') {
      return res.status(404).json({ status: 0, msg: 'Recipient user not found.' });
    }
    const peerBan = await getAccountBanRecord('user', peerId);
    if (peerBan.isBanned || peerRow.is_banned) {
      return res.status(403).json({ status: 0, msg: 'This user account is suspended and cannot receive messages.' });
    }

    const blocksRes = await pool.query(
      `
      SELECT blocker_id
      FROM alumni_village.user_blocks
      WHERE (blocker_id = $1 AND blocked_id = $2)
         OR (blocker_id = $2 AND blocked_id = $1)
      LIMIT 1
    `,
      [me, String(peerId)]
    );

    if (blocksRes.rows.length > 0) {
      const iBlocked = String(blocksRes.rows[0].blocker_id) === me;
      return res.status(403).json({
        status: 0,
        code: 'USER_BLOCKED',
        msg: iBlocked
          ? 'You have blocked this user. Unblock them to send messages.'
          : 'You cannot message this user.',
      });
    }

    const conn = await getUserConnectionState(me, peerId);
    if (!conn.isConnected) {
      const countRes = await pool.query(
        `
        SELECT COUNT(*) AS cnt
        FROM alumni_village.direct_messages
        WHERE sender_id = $1 AND recipient_id = $2
      `,
        [me, String(peerId)]
      );
      const sentCount = parseInt(countRes.rows[0]?.cnt || '0', 10);
      if (sentCount >= 1) {
        return res.status(403).json({
          status: 0,
          code: 'CONNECTION_REQUIRED',
          msg: 'Only 1 message can be sent before your connection request is accepted.',
        });
      }
    }

    const messageId = crypto.randomUUID();
    const inserted = await pool.query(
      `
      INSERT INTO alumni_village.direct_messages (message_id, sender_id, recipient_id, body)
      VALUES ($1, $2, $3, $4)
      RETURNING message_id, sender_id, recipient_id, body, is_read, read_at, created_at
    `,
      [messageId, me, String(peerId), trimmedBody]
    );

    const row = inserted.rows[0];
    const message = {
      _id: row.message_id,
      id: row.message_id,
      senderId: String(row.sender_id),
      recipientId: String(row.recipient_id),
      body: row.body,
      isRead: Boolean(row.is_read),
      readAt: row.read_at,
      createdAt: row.created_at,
    };

    const senderRes = await pool.query(
      `SELECT first_name, last_name FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
      [me]
    );
    const senderName = senderRes.rows[0]
      ? `${senderRes.rows[0].first_name || ''} ${senderRes.rows[0].last_name || ''}`.trim()
      : 'A user';

    const io = req.app.get('io');
    if (io) {
      io.to(String(peerId)).emit('newDirectMessage', { message, senderName });
      io.to(me).emit('newDirectMessage', { message, senderName });
      io.to(String(peerId)).emit('newNotification', {
        _id: row.message_id,
        type: 'direct-message',
        message: `New message from ${senderName}: "${trimmedBody.slice(0, 60)}${trimmedBody.length > 60 ? '...' : ''}"`,
        isRead: false,
        createdAt: row.created_at,
        senderId: me,
      });
    }

    return res.status(201).json({
      status: 1,
      msg: 'Message sent.',
      message,
      isConnected: conn.isConnected,
    });
  } catch (err) {
    console.error('Error sending direct message:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to send message.' });
  }
};

const blockUser = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);
    const { peerId } = req.params;
    if (!peerId || String(peerId) === me) {
      return res.status(400).json({ status: 0, msg: 'Invalid user.' });
    }

    await pool.query(
      `
      INSERT INTO alumni_village.user_blocks (block_id, blocker_id, blocked_id)
      VALUES ($1, $2, $3)
      ON CONFLICT (blocker_id, blocked_id) DO NOTHING
    `,
      [crypto.randomUUID(), me, String(peerId)]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(String(peerId)).emit('userBlockUpdated', { blockerId: me, blockedId: String(peerId), blocked: true });
      io.to(me).emit('userBlockUpdated', { blockerId: me, blockedId: String(peerId), blocked: true });
    }

    return res.status(200).json({ status: 1, msg: 'User blocked from messaging you.' });
  } catch (err) {
    console.error('Error blocking user:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to block user.' });
  }
};

const unblockUser = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);
    const { peerId } = req.params;

    await pool.query(
      `
      DELETE FROM alumni_village.user_blocks
      WHERE blocker_id = $1 AND blocked_id = $2
    `,
      [me, String(peerId)]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(String(peerId)).emit('userBlockUpdated', { blockerId: me, blockedId: String(peerId), blocked: false });
      io.to(me).emit('userBlockUpdated', { blockerId: me, blockedId: String(peerId), blocked: false });
    }

    return res.status(200).json({ status: 1, msg: 'User unblocked.' });
  } catch (err) {
    console.error('Error unblocking user:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to unblock user.' });
  }
};

const reportUserOrMessage = async (req, res) => {
  try {
    await ensureModerationSchema();
    const me = String(req.user.id);
    const { reportedUserId, messageId, reason, details, reportType } = req.body || {};

    if (!reportedUserId || String(reportedUserId) === me) {
      return res.status(400).json({ status: 0, msg: 'Valid reported user is required.' });
    }
    const cleanReason = reason ? String(reason).trim() : '';
    if (!cleanReason) {
      return res.status(400).json({ status: 0, msg: 'Please provide a reason for reporting.' });
    }

    const type = reportType === 'message' || messageId ? 'message' : 'account';

    const [reporterRes, reportedRes] = await Promise.all([
      pool.query(
        `SELECT * FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
        [me]
      ),
      pool.query(
        `SELECT * FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
        [String(reportedUserId)]
      ),
    ]);

    if (reportedRes.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: 'Reported user not found.' });
    }

    let messageBody = null;
    let validMessageId = null;
    if (messageId && UUID_REGEX.test(String(messageId))) {
      const msgRes = await pool.query(
        `
        SELECT message_id, body
        FROM alumni_village.direct_messages
        WHERE message_id = $1 AND (sender_id = $2 OR recipient_id = $2)
        LIMIT 1
      `,
        [String(messageId), me]
      );
      if (msgRes.rows.length > 0) {
        validMessageId = msgRes.rows[0].message_id;
        messageBody = msgRes.rows[0].body;
      }
    }

    const rep = reporterRes.rows[0] || {};
    const tgt = reportedRes.rows[0] || {};
    const reporterName = `${rep.first_name || ''} ${rep.last_name || ''}`.trim() || req.user.FirstName || 'User';
    const reportedName = `${tgt.first_name || ''} ${tgt.last_name || ''}`.trim() || 'User';

    const reportId = crypto.randomUUID();
    const inserted = await pool.query(
      `
      INSERT INTO alumni_village.user_reports (
        report_id, reporter_id, reporter_name, reporter_email,
        reported_user_id, reported_user_name, reported_user_email,
        report_type, message_id, reported_message_body, reason, details
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `,
      [
        reportId,
        me,
        reporterName,
        rep.email || req.user.Email || '',
        String(reportedUserId),
        reportedName,
        tgt.email || '',
        type,
        validMessageId,
        messageBody,
        cleanReason,
        details ? String(details).trim() : '',
      ]
    );

    const row = inserted.rows[0];
    const mapped = {
      _id: row.report_id,
      id: row.report_id,
      reporterId: row.reporter_id,
      reporterName: row.reporter_name,
      reporterEmail: row.reporter_email,
      reportedUserId: row.reported_user_id,
      reportedUserName: row.reported_user_name,
      reportedUserEmail: row.reported_user_email,
      reportedIsBanned: false,
      reportType: row.report_type,
      messageId: row.message_id,
      reportedMessageBody: row.reported_message_body,
      reason: row.reason,
      details: row.details,
      status: row.status,
      createdAt: row.created_at,
    };

    const io = req.app.get('io');
    if (io) {
      io.emit('newUserReport', mapped);
    }

    return res.status(201).json({
      status: 1,
      msg: 'Report submitted to Administrators and Super Admins.',
      report: mapped,
    });
  } catch (err) {
    console.error('Error submitting user report:', err);
    return res.status(500).json({ status: 0, msg: 'Failed to submit report.' });
  }
};

module.exports = {
  getDirectConversations,
  getDirectThread,
  sendDirectMessage,
  blockUser,
  unblockUser,
  reportUserOrMessage,
};
