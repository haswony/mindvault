'use strict';

const { query, withTx } = require('../infra/db/pool');

const ITEM_FIELDS = `
  id, user_id, category_id, kind, title, content, summary, url,
  file_id, file_unique_id, file_name, file_mime, file_size,
  duration_sec, transcript, status, is_pinned, importance,
  source_chat_id, source_msg_id, metadata, created_at, updated_at
`;

async function create(data) {
  const sql = `
    INSERT INTO items
      (user_id, category_id, kind, title, content, summary, url,
       file_id, file_unique_id, file_name, file_mime, file_size,
       duration_sec, transcript, source_chat_id, source_msg_id, metadata)
    VALUES
      ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
    RETURNING ${ITEM_FIELDS}
  `;
  const { rows } = await query(sql, [
    data.user_id,
    data.category_id || null,
    data.kind,
    data.title || null,
    data.content || null,
    data.summary || null,
    data.url || null,
    data.file_id || null,
    data.file_unique_id || null,
    data.file_name || null,
    data.file_mime || null,
    data.file_size || null,
    data.duration_sec || null,
    data.transcript || null,
    data.source_chat_id || null,
    data.source_msg_id || null,
    JSON.stringify(data.metadata || {}),
  ]);
  return rows[0];
}

async function update(id, userId, patch) {
  const fields = [];
  const values = [];
  let i = 1;
  for (const [k, v] of Object.entries(patch)) {
    fields.push(`${k} = $${i++}`);
    values.push(k === 'metadata' ? JSON.stringify(v) : v);
  }
  if (!fields.length) return null;
  values.push(id, userId);
  const sql = `UPDATE items SET ${fields.join(', ')} WHERE id = $${i++} AND user_id = $${i} RETURNING ${ITEM_FIELDS}`;
  const { rows } = await query(sql, values);
  return rows[0] || null;
}

async function getById(id, userId) {
  const { rows } = await query(
    `SELECT ${ITEM_FIELDS} FROM items WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  return rows[0] || null;
}

async function listLatest(userId, { limit = 10, offset = 0, kind = null } = {}) {
  const params = [userId];
  let where = 'user_id = $1 AND status = \'active\'';
  if (kind) {
    params.push(kind);
    where += ` AND kind = $${params.length}`;
  }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT ${ITEM_FIELDS} FROM items
     WHERE ${where}
     ORDER BY is_pinned DESC, created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return rows;
}

async function softDelete(id, userId) {
  await query(
    `UPDATE items SET status = 'deleted' WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
}

async function archive(id, userId) {
  await query(
    `UPDATE items SET status = 'archived' WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
}

async function togglePin(id, userId) {
  const { rows } = await query(
    `UPDATE items SET is_pinned = NOT is_pinned
     WHERE id = $1 AND user_id = $2
     RETURNING is_pinned`,
    [id, userId]
  );
  return rows[0]?.is_pinned ?? null;
}

async function countByUser(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS c FROM items WHERE user_id = $1 AND status = 'active'`,
    [userId]
  );
  return rows[0].c;
}

async function statsByKind(userId) {
  const { rows } = await query(
    `SELECT kind, COUNT(*)::int AS c FROM items
     WHERE user_id = $1 AND status = 'active'
     GROUP BY kind ORDER BY c DESC`,
    [userId]
  );
  return rows;
}

async function recentSince(userId, sinceISO) {
  const { rows } = await query(
    `SELECT ${ITEM_FIELDS} FROM items
     WHERE user_id = $1 AND status = 'active' AND created_at >= $2
     ORDER BY created_at DESC`,
    [userId, sinceISO]
  );
  return rows;
}

async function searchByText(userId, qStr, { limit = 10 } = {}) {
  const { rows } = await query(
    `SELECT ${ITEM_FIELDS},
            similarity(COALESCE(content,'') || ' ' || COALESCE(title,''), $2) AS sim
     FROM items
     WHERE user_id = $1 AND status = 'active'
       AND (content ILIKE '%' || $2 || '%' OR title ILIKE '%' || $2 || '%')
     ORDER BY sim DESC, created_at DESC
     LIMIT $3`,
    [userId, qStr, limit]
  );
  return rows;
}

async function totalCount() {
  const { rows } = await query(`SELECT COUNT(*)::int AS c FROM items`);
  return rows[0].c;
}

module.exports = {
  create,
  update,
  getById,
  listLatest,
  softDelete,
  archive,
  togglePin,
  countByUser,
  statsByKind,
  recentSince,
  searchByText,
  totalCount,
  withTx,
};
