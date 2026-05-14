'use strict';

const { query } = require('../infra/db/pool');

async function log(userId, action, payload = {}) {
  await query(
    `INSERT INTO activity_log (user_id, action, payload) VALUES ($1, $2, $3)`,
    [userId, action, JSON.stringify(payload)]
  );
}

async function recent(limit = 50) {
  const { rows } = await query(
    `SELECT a.*, u.telegram_id, u.first_name, u.username
     FROM activity_log a
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

async function dailyCounts(days = 14) {
  const { rows } = await query(
    `SELECT date_trunc('day', created_at)::date AS day, COUNT(*)::int AS c
     FROM activity_log
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY day ORDER BY day ASC`,
    [String(days)]
  );
  return rows;
}

module.exports = { log, recent, dailyCounts };
