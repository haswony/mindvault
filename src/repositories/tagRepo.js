'use strict';

const { query } = require('../infra/db/pool');

async function getOrCreate(userId, name) {
  const norm = String(name).trim().toLowerCase().slice(0, 64);
  if (!norm) return null;
  const { rows } = await query(
    `INSERT INTO tags (user_id, name)
     VALUES ($1, $2)
     ON CONFLICT (user_id, name) DO UPDATE SET name = tags.name
     RETURNING *`,
    [userId, norm]
  );
  return rows[0];
}

async function attachTags(itemId, tagIds) {
  if (!tagIds || tagIds.length === 0) return;
  const values = tagIds.map((_, i) => `($1, $${i + 2})`).join(',');
  await query(
    `INSERT INTO item_tags (item_id, tag_id) VALUES ${values}
     ON CONFLICT DO NOTHING`,
    [itemId, ...tagIds]
  );
}

async function listForUser(userId) {
  const { rows } = await query(
    `SELECT t.id, t.name,
            (SELECT COUNT(*)::int FROM item_tags it
             JOIN items i ON i.id = it.item_id
             WHERE it.tag_id = t.id AND i.status = 'active') AS items_count
     FROM tags t WHERE t.user_id = $1
     ORDER BY items_count DESC, t.name ASC
     LIMIT 200`,
    [userId]
  );
  return rows;
}

async function getTagsForItem(itemId) {
  const { rows } = await query(
    `SELECT t.id, t.name FROM tags t
     JOIN item_tags it ON it.tag_id = t.id
     WHERE it.item_id = $1`,
    [itemId]
  );
  return rows;
}

module.exports = { getOrCreate, attachTags, listForUser, getTagsForItem };
