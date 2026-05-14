'use strict';

const { query } = require('../infra/db/pool');

async function upsertFromTelegram(tgUser) {
  const sql = `
    INSERT INTO users (telegram_id, username, first_name, last_name, language_code, last_seen_at)
    VALUES ($1, $2, $3, $4, COALESCE($5, 'ar'), NOW())
    ON CONFLICT (telegram_id) DO UPDATE SET
      username      = EXCLUDED.username,
      first_name    = EXCLUDED.first_name,
      last_name     = EXCLUDED.last_name,
      language_code = COALESCE(users.language_code, EXCLUDED.language_code),
      last_seen_at  = NOW()
    RETURNING *
  `;
  const { rows } = await query(sql, [
    tgUser.id,
    tgUser.username || null,
    tgUser.first_name || null,
    tgUser.last_name || null,
    tgUser.language_code || null,
  ]);
  return rows[0];
}

async function getByTelegramId(telegramId) {
  const { rows } = await query(
    'SELECT * FROM users WHERE telegram_id = $1',
    [telegramId]
  );
  return rows[0] || null;
}

async function getById(id) {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] || null;
}

async function getByUsername(username) {
  const clean = String(username || '').replace(/^@/, '').trim().toLowerCase();
  if (!clean) return null;
  const { rows } = await query(
    'SELECT * FROM users WHERE LOWER(username) = $1 LIMIT 1',
    [clean]
  );
  return rows[0] || null;
}

async function setPlan(userId, plan, expiresAt = null) {
  await query(
    'UPDATE users SET plan = $1, plan_expires_at = $2 WHERE id = $3',
    [plan, expiresAt, userId]
  );
}

async function updateSettings(userId, patch) {
  await query(
    `UPDATE users SET settings = settings || $1::jsonb WHERE id = $2`,
    [JSON.stringify(patch), userId]
  );
}

async function setBlocked(userId, blocked) {
  await query('UPDATE users SET is_blocked = $1 WHERE id = $2', [blocked, userId]);
}

async function countAll() {
  const { rows } = await query('SELECT COUNT(*)::int AS c FROM users');
  return rows[0].c;
}

async function listAll({ limit = 50, offset = 0 } = {}) {
  const { rows } = await query(
    'SELECT * FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2',
    [limit, offset]
  );
  return rows;
}

module.exports = {
  upsertFromTelegram,
  getByTelegramId,
  getById,
  getByUsername,
  setPlan,
  updateSettings,
  setBlocked,
  countAll,
  listAll,
};
