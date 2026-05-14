'use strict';

const { client } = require('./openai');
const config = require('../../config');
const usageRepo = require('../../repositories/usageRepo');
const logger = require('../../infra/logger');

const MODEL = config.openai.embedModel;
const COST_PER_1K = 0.00002; // text-embedding-3-small

async function embed(text, userId = null) {
  const input = String(text || '').slice(0, 8000);
  if (!input.trim()) return null;
  try {
    const res = await client.embeddings.create({ model: MODEL, input });
    const vec = res.data[0].embedding;
    const tokens = res.usage?.total_tokens || 0;
    if (userId) {
      await usageRepo.logUsage(userId, {
        operation: 'embed',
        model: MODEL,
        prompt: tokens,
        total: tokens,
        costUsd: (tokens / 1000) * COST_PER_1K,
      }).catch(() => {});
    }
    return vec;
  } catch (err) {
    logger.error({ err: err.message }, 'embedder failed');
    return null;
  }
}

module.exports = { embed, MODEL };
