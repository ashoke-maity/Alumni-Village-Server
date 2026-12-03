const crypto = require("crypto");
const { pool } = require("../config/db");
const {
  ensureBatchMessageTables,
  resolveBatchKey,
  formatBatchLabel,
  isAlumnusRow,
  mapAlumnusRow,
} = require("../utils/batchMessageDb");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function compareBatchKeys(a, b) {
  if (a === "Unassigned" && b !== "Unassigned") return 1;
  if (b === "Unassigned" && a !== "Unassigned") return -1;

  const numA = /^\d+$/.test(a) ? parseInt(a, 10) : null;
  const numB = /^\d+$/.test(b) ? parseInt(b, 10) : null;
  if (numA !== null && numB !== null) return numB - numA;
  if (numA !== null) return -1;
  if (numB !== null) return 1;

  return a.localeCompare(b);
}

/**
 * Lists all registered alumni grouped by batch (yearOfPassout -> batch -> Unassigned).
 * Accessible to Admins and Super-Admins only.
 */
const getAlumniBatches = async (req, res) => {
  try {
    const result = await pool.query(`SELECT * FROM alumni_village.users`);
    const alumniRows = result.rows.filter(isAlumnusRow).sort((a, b) => {
      const nameA = `${a.first_name || ""} ${a.last_name || ""}`.trim();
      const nameB = `${b.first_name || ""} ${b.last_name || ""}`.trim();
      return nameA.localeCompare(nameB);
    });

    const batchMap = new Map();
    for (const row of alumniRows) {
      const batchKey = resolveBatchKey(row);
      if (!batchMap.has(batchKey)) {
        batchMap.set(batchKey, []);
      }
      batchMap.get(batchKey).push(mapAlumnusRow(row));
    }

    const sortedKeys = Array.from(batchMap.keys()).sort(compareBatchKeys);
    const batches = sortedKeys.map((batchKey) => {
      const alumni = batchMap.get(batchKey);
      return {
        batchKey,
        label: formatBatchLabel(batchKey),
        count: alumni.length,
        alumni,
      };
    });

    return res.status(200).json({
      status: 1,
      totalAlumni: alumniRows.length,
      batches,
    });
  } catch (error) {
    console.error("Error fetching alumni batches:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to fetch alumni batches.",
    });
  }
};

/**
 * Sends a one-way message from an Admin or Super-Admin to either an entire batch
 * or a single alumnus within a batch, and notifies recipients in real time.
 */
const sendBatchOrAlumniMessage = async (req, res) => {
  try {
    await ensureBatchMessageTables();

    const { targetType, batchKey, recipientUserId, subject, body } = req.body;
    const trimmedSubject = subject ? String(subject).trim() : "";
    const trimmedBody = body ? String(body).trim() : "";
    const normalizedBatchKey = batchKey ? String(batchKey).trim() : "";

    if (!["batch", "individual"].includes(targetType)) {
      return res.status(400).json({
        status: 0,
        msg: "Target type must be either 'batch' or 'individual'.",
      });
    }

    if (!trimmedSubject || !trimmedBody) {
      return res.status(400).json({
        status: 0,
        msg: "Subject and message body are required.",
      });
    }

    const isDeveloper = Boolean(req.developer);
    const sender = req.developer || req.admin;
    if (!sender) {
      return res.status(401).json({ status: 0, msg: "Unauthorized sender." });
    }

    const senderType = isDeveloper ? "developer" : "admin";
    const senderId = String(sender._id || sender.id);
    const senderName =
      [sender.FirstName, sender.LastName].filter(Boolean).join(" ").trim() ||
      (isDeveloper ? "Super Admin" : "Admin");

    let targetAlumniRows = [];
    let resolvedBatchKey = normalizedBatchKey;
    let recipientName = null;
    let resolvedRecipientUserId = null;

    if (targetType === "batch") {
      if (!normalizedBatchKey) {
        return res.status(400).json({
          status: 0,
          msg: "Batch selection is required to send a batch message.",
        });
      }

      const alumniRes = await pool.query(`SELECT * FROM alumni_village.users`);

      targetAlumniRows = alumniRes.rows.filter(
        (row) => isAlumnusRow(row) && resolveBatchKey(row) === normalizedBatchKey
      );

      if (targetAlumniRows.length === 0) {
        return res.status(404).json({
          status: 0,
          msg: "No registered alumni found in the selected batch.",
        });
      }
    } else {
      if (!recipientUserId) {
        return res.status(400).json({
          status: 0,
          msg: "An alumnus must be selected for an individual message.",
        });
      }

      const userRes = await pool.query(
        `
        SELECT * FROM alumni_village.users
        WHERE user_id::text = $1
        LIMIT 1
      `,
        [String(recipientUserId)]
      );

      if (userRes.rows.length === 0 || !isAlumnusRow(userRes.rows[0])) {
        return res.status(404).json({
          status: 0,
          msg: "Selected alumnus was not found.",
        });
      }

      const alumnus = userRes.rows[0];
      targetAlumniRows = [alumnus];
      resolvedRecipientUserId = String(alumnus.user_id);
      resolvedBatchKey = normalizedBatchKey || resolveBatchKey(alumnus);
      recipientName =
        [alumnus.first_name, alumnus.last_name].filter(Boolean).join(" ").trim() ||
        alumnus.email;
    }

    const client = await pool.connect();
    let insertedMessage;
    const insertedRecipients = [];

    try {
      await client.query("BEGIN");

      const messageId = crypto.randomUUID();
      const msgInsert = await client.query(
        `
        INSERT INTO alumni_village.batch_messages
          (message_id, sender_type, sender_id, sender_name, target_type, batch_key, recipient_user_id, recipient_name, subject, body)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *
      `,
        [
          messageId,
          senderType,
          senderId,
          senderName,
          targetType,
          resolvedBatchKey,
          resolvedRecipientUserId,
          recipientName,
          trimmedSubject,
          trimmedBody,
        ]
      );
      insertedMessage = msgInsert.rows[0];

      for (const row of targetAlumniRows) {
        const recInsert = await client.query(
          `
          INSERT INTO alumni_village.batch_message_recipients (recipient_entry_id, message_id, user_id)
          VALUES ($1, $2, $3)
          ON CONFLICT (message_id, user_id) DO NOTHING
          RETURNING *
        `,
          [crypto.randomUUID(), insertedMessage.message_id, String(row.user_id)]
        );
        if (recInsert.rows[0]) {
          insertedRecipients.push(recInsert.rows[0]);
        }
      }

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    const io = req.app.get("io");
    const roleLabel = senderType === "developer" ? "Super Admin" : "Admin";
    if (io) {
      for (const rec of insertedRecipients) {
        const room = String(rec.user_id);
        io.to(room).emit("newAdminMessage", {
          _id: rec.recipient_entry_id,
          id: rec.recipient_entry_id,
          messageId: insertedMessage.message_id,
          senderType,
          senderName,
          subject: insertedMessage.subject,
          body: insertedMessage.body,
          isPersonal: targetType === "individual",
          replies: [],
          isRead: false,
          readAt: null,
          createdAt: insertedMessage.created_at,
        });
        io.to(room).emit("newNotification", {
          _id: rec.recipient_entry_id,
          type: "admin-message",
          message: `${roleLabel} (${senderName}): ${insertedMessage.subject}`,
          isRead: false,
          createdAt: insertedMessage.created_at,
          messageId: insertedMessage.message_id,
        });
      }
    }

    return res.status(201).json({
      status: 1,
      msg:
        targetType === "batch"
          ? `Message sent to ${insertedRecipients.length} alumni in ${formatBatchLabel(resolvedBatchKey)}`
          : `Message sent to ${recipientName}`,
      recipientCount: insertedRecipients.length,
      sentMessage: {
        _id: insertedMessage.message_id,
        id: insertedMessage.message_id,
        senderType: insertedMessage.sender_type,
        senderId: insertedMessage.sender_id,
        senderName: insertedMessage.sender_name,
        targetType: insertedMessage.target_type,
        batchKey: insertedMessage.batch_key,
        batchLabel: formatBatchLabel(insertedMessage.batch_key),
        recipientUserId: insertedMessage.recipient_user_id,
        recipientName: insertedMessage.recipient_name,
        subject: insertedMessage.subject,
        body: insertedMessage.body,
        totalRecipients: insertedRecipients.length,
        readCount: 0,
        replies: [],
        replyCount: 0,
        createdAt: insertedMessage.created_at,
      },
    });
  } catch (error) {
    console.error("Error sending batch/alumni message:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to send message. Please try again.",
    });
  }
};

function mapReplyRow(row) {
  return {
    _id: row.reply_id,
    id: row.reply_id,
    messageId: row.message_id,
    senderType: row.sender_type,
    senderId: row.sender_id,
    senderName: row.sender_name,
    body: row.body,
    createdAt: row.created_at,
  };
}

async function fetchRepliesMap(messageIds) {
  const map = new Map();
  if (!messageIds || messageIds.length === 0) return map;
  try {
    const idsAsText = messageIds.map((id) => String(id));
    const res = await pool.query(
      `
      SELECT * FROM alumni_village.batch_message_replies
      WHERE message_id::text = ANY($1)
      ORDER BY created_at ASC
    `,
      [idsAsText]
    );
    for (const row of res.rows) {
      const key = String(row.message_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(mapReplyRow(row));
    }
  } catch (err) {
    console.error("Warning: failed to load message replies:", err.message);
  }
  return map;
}

/**
 * Lists sent batch and individual messages for Admins and Super-Admins.
 */
const getSentBatchMessages = async (req, res) => {
  try {
    await ensureBatchMessageTables();

    const result = await pool.query(`
      SELECT
        m.*,
        COUNT(r.recipient_entry_id)::int AS total_recipients,
        COUNT(r.recipient_entry_id) FILTER (WHERE r.is_read = TRUE)::int AS read_count
      FROM alumni_village.batch_messages m
      LEFT JOIN alumni_village.batch_message_recipients r
        ON r.message_id = m.message_id
      GROUP BY m.message_id
      ORDER BY m.created_at DESC
    `);

    const messageIds = result.rows.map((r) => r.message_id);
    const repliesMap = await fetchRepliesMap(messageIds);

    const messages = result.rows.map((row) => {
      const replies = repliesMap.get(String(row.message_id)) || [];
      return {
        _id: row.message_id,
        id: row.message_id,
        senderType: row.sender_type,
        senderId: row.sender_id,
        senderName: row.sender_name,
        targetType: row.target_type,
        batchKey: row.batch_key,
        batchLabel: formatBatchLabel(row.batch_key),
        recipientUserId: row.recipient_user_id,
        recipientName: row.recipient_name,
        subject: row.subject,
        body: row.body,
        totalRecipients: row.total_recipients || 0,
        readCount: row.read_count || 0,
        replies,
        replyCount: replies.length,
        createdAt: row.created_at,
      };
    });

    return res.status(200).json({
      status: 1,
      messages,
    });
  } catch (error) {
    console.error("Error fetching sent batch messages:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to fetch sent messages.",
    });
  }
};

/**
 * Deletes a sent message (Admins can delete admin-sent messages; Super-Admins can delete any).
 */
const deleteBatchMessage = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const { messageId } = req.params;

    if (!messageId || !UUID_REGEX.test(messageId)) {
      return res.status(400).json({ status: 0, msg: "Invalid message ID." });
    }

    const existing = await pool.query(
      `SELECT * FROM alumni_village.batch_messages WHERE message_id = $1`,
      [messageId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: "Message not found." });
    }

    const msgRow = existing.rows[0];
    if (!req.developer && msgRow.sender_type === "developer") {
      return res.status(403).json({
        status: 0,
        msg: "Admins cannot delete Super-Admin messages.",
      });
    }

    await pool.query(
      `DELETE FROM alumni_village.batch_messages WHERE message_id = $1`,
      [messageId]
    );

    return res.status(200).json({
      status: 1,
      msg: "Message deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting batch message:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to delete message.",
    });
  }
};

/**
 * Fetches inbox messages for the logged-in user without exposing batch classification.
 */
const getUserInboxMessages = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const userId = String(req.user.id);

    const result = await pool.query(
      `
      SELECT
        r.recipient_entry_id,
        r.is_read,
        r.read_at,
        m.message_id,
        m.sender_type,
        m.sender_name,
        m.target_type,
        m.subject,
        m.body,
        m.created_at
      FROM alumni_village.batch_messages m
      LEFT JOIN alumni_village.batch_message_recipients r
        ON r.message_id = m.message_id AND r.user_id = $1
      WHERE r.user_id = $1
         OR (m.target_type = 'individual' AND m.recipient_user_id = $1)
      ORDER BY m.created_at DESC
    `,
      [userId]
    );

    // Backfill any missing recipient row for older personal messages so replies work
    for (const row of result.rows) {
      if (!row.recipient_entry_id) {
        const newEntryId = crypto.randomUUID();
        const ins = await pool.query(
          `
          INSERT INTO alumni_village.batch_message_recipients (recipient_entry_id, message_id, user_id)
          VALUES ($1, $2, $3)
          ON CONFLICT (message_id, user_id) DO UPDATE SET user_id = EXCLUDED.user_id
          RETURNING recipient_entry_id
        `,
          [newEntryId, row.message_id, userId]
        );
        row.recipient_entry_id = ins.rows[0]?.recipient_entry_id || newEntryId;
        row.is_read = false;
        row.read_at = null;
      }
    }

    const personalIds = result.rows
      .filter((row) => row.target_type === "individual")
      .map((row) => row.message_id);
    const repliesMap = await fetchRepliesMap(personalIds);

    const messages = result.rows.map((row) => {
      const isPersonal = row.target_type === "individual";
      return {
        _id: row.recipient_entry_id,
        id: row.recipient_entry_id,
        messageId: row.message_id,
        senderType: row.sender_type,
        senderName: row.sender_name,
        subject: row.subject,
        body: row.body,
        isPersonal,
        replies: isPersonal ? repliesMap.get(String(row.message_id)) || [] : [],
        isRead: Boolean(row.is_read),
        readAt: row.read_at,
        createdAt: row.created_at,
      };
    });

    const unreadCount = messages.filter((m) => !m.isRead).length;

    return res.status(200).json({
      status: 1,
      messages,
      unreadCount,
    });
  } catch (error) {
    console.error("Error fetching user inbox messages:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to load messages.",
    });
  }
};

/**
 * Marks a single user inbox message as read.
 */
const markUserMessageRead = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const { recipientEntryId } = req.params;
    const userId = String(req.user.id);

    if (!recipientEntryId || !UUID_REGEX.test(recipientEntryId)) {
      return res.status(400).json({ status: 0, msg: "Invalid message ID." });
    }

    const updated = await pool.query(
      `
      UPDATE alumni_village.batch_message_recipients
      SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
      WHERE recipient_entry_id = $1 AND user_id = $2
      RETURNING recipient_entry_id, is_read, read_at
    `,
      [recipientEntryId, userId]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: "Message not found." });
    }

    return res.status(200).json({
      status: 1,
      msg: "Message marked as read.",
      isRead: updated.rows[0].is_read,
      readAt: updated.rows[0].read_at,
    });
  } catch (error) {
    console.error("Error marking message as read:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to update message status.",
    });
  }
};

/**
 * Marks all user inbox messages as read for the logged-in user.
 */
const markAllUserMessagesRead = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const userId = String(req.user.id);

    await pool.query(
      `
      UPDATE alumni_village.batch_message_recipients
      SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
      WHERE user_id = $1 AND is_read = FALSE
    `,
      [userId]
    );

    return res.status(200).json({
      status: 1,
      msg: "All messages marked as read.",
    });
  } catch (error) {
    console.error("Error marking all messages as read:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to update messages.",
    });
  }
};

/**
 * Allows the recipient alumnus to reply in real time inside a personal message thread.
 */
const replyToPersonalMessageAsUser = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const { recipientEntryId } = req.params;
    const userId = String(req.user.id);
    const trimmedBody = req.body?.body ? String(req.body.body).trim() : "";

    if (!recipientEntryId || !UUID_REGEX.test(recipientEntryId)) {
      return res.status(400).json({ status: 0, msg: "Invalid message ID." });
    }
    if (!trimmedBody) {
      return res.status(400).json({ status: 0, msg: "Reply message cannot be empty." });
    }

    const msgRes = await pool.query(
      `
      SELECT r.recipient_entry_id, m.*
      FROM alumni_village.batch_message_recipients r
      INNER JOIN alumni_village.batch_messages m
        ON m.message_id = r.message_id
      WHERE r.recipient_entry_id = $1 AND r.user_id = $2
      LIMIT 1
    `,
      [recipientEntryId, userId]
    );

    if (msgRes.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: "Message not found." });
    }

    const msgRow = msgRes.rows[0];
    if (msgRow.target_type !== "individual") {
      return res.status(403).json({
        status: 0,
        msg: "Replies are only enabled for personal messages.",
      });
    }

    const userRes = await pool.query(
      `SELECT first_name, last_name, email FROM alumni_village.users WHERE user_id::text = $1 LIMIT 1`,
      [userId]
    );
    const u = userRes.rows[0];
    const senderName =
      (u && [u.first_name, u.last_name].filter(Boolean).join(" ").trim()) ||
      [req.user.FirstName, req.user.LastName].filter(Boolean).join(" ").trim() ||
      u?.email ||
      "Alumnus";

    const inserted = await pool.query(
      `
      INSERT INTO alumni_village.batch_message_replies
        (reply_id, message_id, sender_type, sender_id, sender_name, body)
      VALUES ($1, $2, 'user', $3, $4, $5)
      RETURNING *
    `,
      [crypto.randomUUID(), msgRow.message_id, userId, senderName, trimmedBody]
    );

    const reply = mapReplyRow(inserted.rows[0]);
    const io = req.app.get("io");
    if (io) {
      const payload = {
        messageId: msgRow.message_id,
        recipientEntryId: msgRow.recipient_entry_id,
        reply,
      };
      io.to("staff_batch_messages").emit("newBatchMessageReply", payload);
      io.to(String(msgRow.sender_id)).emit("newBatchMessageReply", payload);
      io.to(userId).emit("newBatchMessageReply", payload);
    }

    return res.status(201).json({
      status: 1,
      msg: "Reply sent.",
      reply,
    });
  } catch (error) {
    console.error("Error replying to personal message as user:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to send reply.",
    });
  }
};

/**
 * Allows an Admin or Super-Admin to reply back in real time inside a personal message thread.
 */
const replyToPersonalMessageAsStaff = async (req, res) => {
  try {
    await ensureBatchMessageTables();
    const { messageId } = req.params;
    const trimmedBody = req.body?.body ? String(req.body.body).trim() : "";

    if (!messageId || !UUID_REGEX.test(messageId)) {
      return res.status(400).json({ status: 0, msg: "Invalid message ID." });
    }
    if (!trimmedBody) {
      return res.status(400).json({ status: 0, msg: "Reply message cannot be empty." });
    }

    const msgRes = await pool.query(
      `SELECT * FROM alumni_village.batch_messages WHERE message_id = $1 LIMIT 1`,
      [messageId]
    );
    if (msgRes.rows.length === 0) {
      return res.status(404).json({ status: 0, msg: "Message not found." });
    }

    const msgRow = msgRes.rows[0];
    if (msgRow.target_type !== "individual" || !msgRow.recipient_user_id) {
      return res.status(400).json({
        status: 0,
        msg: "Replies are only enabled for personal messages.",
      });
    }

    const isDeveloper = Boolean(req.developer);
    const sender = req.developer || req.admin;
    if (!sender) {
      return res.status(401).json({ status: 0, msg: "Unauthorized sender." });
    }
    const senderType = isDeveloper ? "developer" : "admin";
    const senderId = String(sender._id || sender.id);
    const senderName =
      [sender.FirstName, sender.LastName].filter(Boolean).join(" ").trim() ||
      (isDeveloper ? "Super Admin" : "Admin");

    const inserted = await pool.query(
      `
      INSERT INTO alumni_village.batch_message_replies
        (reply_id, message_id, sender_type, sender_id, sender_name, body)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `,
      [crypto.randomUUID(), messageId, senderType, senderId, senderName, trimmedBody]
    );

    const recUpdate = await pool.query(
      `
      UPDATE alumni_village.batch_message_recipients
      SET is_read = FALSE, read_at = NULL, notification_dismissed = FALSE
      WHERE message_id = $1 AND user_id = $2
      RETURNING recipient_entry_id
    `,
      [messageId, String(msgRow.recipient_user_id)]
    );

    const reply = mapReplyRow(inserted.rows[0]);
    const recipientEntryId = recUpdate.rows[0]?.recipient_entry_id || null;
    const io = req.app.get("io");
    const roleLabel = senderType === "developer" ? "Super Admin" : "Admin";
    if (io) {
      const payload = {
        messageId,
        recipientEntryId,
        reply,
      };
      io.to(String(msgRow.recipient_user_id)).emit("newBatchMessageReply", payload);
      io.to("staff_batch_messages").emit("newBatchMessageReply", payload);
      io.to(String(msgRow.recipient_user_id)).emit("newNotification", {
        _id: recipientEntryId || reply._id,
        type: "admin-message",
        message: `${roleLabel} (${senderName}) replied: ${msgRow.subject}`,
        isRead: false,
        createdAt: reply.createdAt,
        messageId,
      });
    }

    return res.status(201).json({
      status: 1,
      msg: "Reply sent.",
      reply,
    });
  } catch (error) {
    console.error("Error replying to personal message as staff:", error);
    return res.status(500).json({
      status: 0,
      msg: "Failed to send reply.",
    });
  }
};

module.exports = {
  getAlumniBatches,
  sendBatchOrAlumniMessage,
  getSentBatchMessages,
  deleteBatchMessage,
  getUserInboxMessages,
  markUserMessageRead,
  markAllUserMessagesRead,
  replyToPersonalMessageAsUser,
  replyToPersonalMessageAsStaff,
};
