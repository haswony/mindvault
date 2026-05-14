'use strict';

const { query } = require('../infra/db/pool');

async function create(userId, { itemId = null, text, remindAt }) {
  const { rows } = await query(
    `INSERT INTO reminders (user_id, item_id, text, remind_at)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [userId, itemId, text, remindAt]
  );
  return rows[0];
}

async function getDue(now = new Date(), limit = 100) {
  const { rows } = await query(
    `SELECT r.*, u.telegram_id
     FROM reminders r
     JOIN users u ON u.id = r.user_id
     WHERE r.status = 'pending' AND r.remind_at <= $1
     ORDER BY r.remind_at ASC
     LIMIT $2`,
    [now, limit]
  );
  return rows;
}

async function markSent(id) {
  await query(
    `UPDATE reminders SET status = 'sent', sent_at = NOW() WHERE id = $1`,
    [id]
  );
}

async function listForUser(userId) {
  const { rows } = await query(
    `SELECT * FROM reminders WHERE user_id = $1 AND status = 'pending'
     ORDER BY remind_at ASC LIMIT 50`,
    [userId]
  );
  return rows;
}

async function cancel(id, userId) {
  await query(
    `UPDATE reminders SET status = 'cancelled' WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
}

module.exports = { create, getDue, markSent, listForUser, cancel };
