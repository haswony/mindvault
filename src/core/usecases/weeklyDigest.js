'use strict';

const dayjs = require('dayjs');
const itemRepo = require('../../repositories/itemRepo');
const { weeklyDigest } = require('../../services/ai/summarizer');

async function generateWeeklyDigest(user) {
  const since = dayjs().subtract(7, 'day').toISOString();
  const items = await itemRepo.recentSince(user.id, since);
  if (items.length === 0) return null;
  const text = await weeklyDigest(items, user.id);
  return { text, count: items.length };
}

module.exports = { generateWeeklyDigest };
