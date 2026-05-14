'use strict';

const { query } = require('../infra/db/pool');

function slugify(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'general';
}

async function getOrCreate(userId, name, { color = null, icon = null } = {}) {
  const slug = slugify(name);
  const { rows } = await query(
    `INSERT INTO categories (user_id, name, slug, color, icon)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, slug) DO UPDATE SET name = categories.name
     RETURNING *`,
    [userId, name, slug, color, icon]
  );
  return rows[0];
}

async function listForUser(userId) {
  const { rows } = await query(
    `SELECT c.*,
            (SELECT COUNT(*)::int FROM items i
             WHERE i.category_id = c.id AND i.status = 'active') AS items_count
     FROM categories c
     WHERE c.user_id = $1
     ORDER BY items_count DESC, c.name ASC`,
    [userId]
  );
  return rows;
}

async function getById(id, userId) {
  const { rows } = await query(
    'SELECT * FROM categories WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return rows[0] || null;
}

module.exports = { getOrCreate, listForUser, getById, slugify };
