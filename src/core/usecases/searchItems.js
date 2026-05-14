'use strict';

const embeddingRepo = require('../../repositories/embeddingRepo');
const itemRepo = require('../../repositories/itemRepo');
const usageRepo = require('../../repositories/usageRepo');
const activityRepo = require('../../repositories/activityRepo');
const { embed } = require('../../services/ai/embedder');
const { answerWithContext } = require('../../services/ai/summarizer');
const config = require('../../config');

/**
 * Hybrid semantic + lexical search.
 * If `withAnswer` is true, also produces a natural-language answer grounded in the items.
 */
async function searchItems({ user, query, limit = 8, withAnswer = false }) {
  // quota check (owner has no limit)
  const isOwner = config.telegram.ownerId && Number(user.telegram_id) === Number(config.telegram.ownerId);
  const planKey = user.plan === 'premium' ? 'premium' : 'free';
  const dailyLimit = config.plans[planKey].aiQueriesPerDay;
  const used = await usageRepo.getTodayQuota(user.id);
  const overQuota = !isOwner && used >= dailyLimit;

  let semantic = [];
  if (!overQuota) {
    const vec = await embed(query, user.id);
    if (vec) semantic = await embeddingRepo.semanticSearch(user.id, vec, { limit, minScore: 0.2 });
    await usageRepo.incQuota(user.id);
  }

  // fallback / supplement with trigram lexical search
  const lexical = await itemRepo.searchByText(user.id, query, { limit });

  // merge by id, prefer semantic order
  const map = new Map();
  semantic.forEach((it) => map.set(it.id, { ...it, _src: 'semantic' }));
  lexical.forEach((it) => {
    if (!map.has(it.id)) map.set(it.id, { ...it, _src: 'lexical' });
  });
  const merged = Array.from(map.values()).slice(0, limit);

  await activityRepo.log(user.id, 'search', { query, count: merged.length });

  let answer = null;
  if (withAnswer && merged.length > 0 && !overQuota) {
    answer = await answerWithContext({ question: query, contextItems: merged, userId: user.id });
  }

  return { items: merged, answer, overQuota };
}

module.exports = { searchItems };
