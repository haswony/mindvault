'use strict';

const { query } = require('../infra/db/pool');

function toVectorLiteral(arr) {
  // pgvector accepts text like '[0.1,0.2,...]'
  return '[' + arr.join(',') + ']';
}

async function upsert(itemId, userId, embedding, model) {
  await query(
    `INSERT INTO embeddings (item_id, user_id, embedding, model)
     VALUES ($1, $2, $3::vector, $4)
     ON CONFLICT (item_id) DO UPDATE
       SET embedding = EXCLUDED.embedding,
           model     = EXCLUDED.model,
           created_at = NOW()`,
    [itemId, userId, toVectorLiteral(embedding), model]
  );
}

async function semanticSearch(userId, queryEmbedding, { limit = 10, minScore = 0.2 } = {}) {
  // Cosine distance: lower = more similar. Score = 1 - distance.
  const { rows } = await query(
    `SELECT
        i.id, i.user_id, i.kind, i.title, i.content, i.summary, i.url,
        i.created_at, i.metadata,
        1 - (e.embedding <=> $2::vector) AS score
     FROM embeddings e
     JOIN items i ON i.id = e.item_id
     WHERE e.user_id = $1 AND i.status = 'active'
     ORDER BY e.embedding <=> $2::vector
     LIMIT $3`,
    [userId, toVectorLiteral(queryEmbedding), limit]
  );
  return rows.filter((r) => r.score >= minScore);
}

async function findRelated(itemId, userId, { limit = 5, minScore = 0.78 } = {}) {
  const { rows } = await query(
    `WITH src AS (
       SELECT embedding FROM embeddings WHERE item_id = $1
     )
     SELECT
        i.id, i.kind, i.title, i.content, i.summary,
        1 - (e.embedding <=> (SELECT embedding FROM src)) AS score
     FROM embeddings e
     JOIN items i ON i.id = e.item_id
     WHERE e.user_id = $2
       AND e.item_id <> $1
       AND i.status = 'active'
     ORDER BY e.embedding <=> (SELECT embedding FROM src)
     LIMIT $3`,
    [itemId, userId, limit]
  );
  return rows.filter((r) => r.score >= minScore);
}

module.exports = { upsert, semanticSearch, findRelated };
