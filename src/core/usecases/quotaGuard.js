'use strict';

const itemRepo = require('../../repositories/itemRepo');
const usageRepo = require('../../repositories/usageRepo');
const config = require('../../config');

function isOwner(user) {
  return config.telegram.ownerId && Number(user.telegram_id) === Number(config.telegram.ownerId);
}

async function checkCanSave(user) {
  if (isOwner(user)) return { ok: true, unlimited: true };
  const plan = user.plan === 'premium' ? config.plans.premium : config.plans.free;
  const count = await itemRepo.countByUser(user.id);
  if (count >= plan.itemsLimit) {
    return { ok: false, reason: 'items_limit', limit: plan.itemsLimit, count };
  }
  return { ok: true };
}

async function checkCanQuery(user) {
  if (isOwner(user)) return { ok: true, unlimited: true };
  const plan = user.plan === 'premium' ? config.plans.premium : config.plans.free;
  const used = await usageRepo.getTodayQuota(user.id);
  if (used >= plan.aiQueriesPerDay) {
    return { ok: false, reason: 'ai_quota', limit: plan.aiQueriesPerDay, used };
  }
  return { ok: true, used, limit: plan.aiQueriesPerDay };
}

module.exports = { checkCanSave, checkCanQuery };
