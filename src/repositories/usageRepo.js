'use strict';

const { query } = require('../infra/db/pool');

async function logUsage(userId, { operation, model, prompt = 0, completion = 0, total = 0, costUsd = 0 }) {
  await query(
    `INSERT INTO ai_usage (user_id, operation, model, prompt_tokens, completion_tokens, total_tokens, cost_usd)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [userId, operation, model, prompt, completion, total, costUsd]
  );
}

async function incQuota(userId) {
  await query(
    `INSERT INTO quotas (user_id, day, ai_queries)
     VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (user_id, day) DO UPDATE
       SET ai_queries = quotas.ai_queries + 1`,
    [userId]
  );
}

async function getTodayQuota(userId) {
  const { rows } = await query(
    `SELECT ai_queries FROM quotas WHERE user_id = $1 AND day = CURRENT_DATE`,
    [userId]
  );
  return rows[0]?.ai_queries || 0;
}

async function totalUsage(userId) {
  const { rows } = await query(
    `SELECT
       COALESCE(SUM(total_tokens),0)::int AS total_tokens,
       COALESCE(SUM(cost_usd),0)::float AS total_cost,
       COUNT(*)::int AS calls
     FROM ai_usage WHERE user_id = $1`,
    [userId]
  );
  return rows[0];
}

async function globalStats() {
  const { rows } = await query(`
    SELECT
      COALESCE(SUM(total_tokens),0)::bigint AS total_tokens,
      COALESCE(SUM(cost_usd),0)::float AS total_cost,
      COUNT(*)::int AS calls
    FROM ai_usage
  `);
  return rows[0];
}

module.exports = { logUsage, incQuota, getTodayQuota, totalUsage, globalStats };
