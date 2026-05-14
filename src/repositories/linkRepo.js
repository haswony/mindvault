'use strict';

const { query } = require('../infra/db/pool');

async function createLink(userId, srcId, dstId, relation = 'related', score = 0) {
  if (srcId === dstId) return;
  await query(
    `INSERT INTO links (user_id, src_item_id, dst_item_id, relation, score)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (src_item_id, dst_item_id, relation)
       DO UPDATE SET score = GREATEST(links.score, EXCLUDED.score)`,
    [userId, srcId, dstId, relation, score]
  );
}

async function getNeighbors(itemId, userId, limit = 10) {
  const { rows } = await query(
    `SELECT i.id, i.kind, i.title, i.content, i.summary, l.relation, l.score
     FROM links l
     JOIN items i ON i.id = l.dst_item_id
     WHERE l.user_id = $1 AND l.src_item_id = $2
       AND i.status = 'active'
     ORDER BY l.score DESC
     LIMIT $3`,
    [userId, itemId, limit]
  );
  return rows;
}

module.exports = { createLink, getNeighbors };
