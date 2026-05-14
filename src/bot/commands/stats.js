'use strict';

const itemRepo = require('../../repositories/itemRepo');
const usageRepo = require('../../repositories/usageRepo');
const M = require('../views/messages');
const config = require('../../config');

module.exports = (bot) => {
  const handler = async (ctx) => {
    const user = ctx.state.user;
    const total = await itemRepo.countByUser(user.id);
    const byKind = await itemRepo.statsByKind(user.id);
    const usage = await usageRepo.totalUsage(user.id);
    const todayQ = await usageRepo.getTodayQuota(user.id);
    const planKey = user.plan === 'premium' ? 'premium' : 'free';
    const plan = config.plans[planKey];

    const kindLines = byKind.map((r) =>
      `   ${M.KIND_EMOJI[r.kind] || '•'} ${M.kindLabel(r.kind)}: <b>${r.c}</b>`
    ).join('\n') || '—';

    const text =
      `📊 <b>إحصائياتك</b>\n\n` +
      `🗂 إجمالي المحفوظات: <b>${total}</b> / ${plan.itemsLimit}\n\n` +
      `<b>التوزيع:</b>\n${kindLines}\n\n` +
      `🤖 استعلامات AI اليوم: <b>${todayQ}</b> / ${plan.aiQueriesPerDay}\n` +
      `🔢 إجمالي الـ Tokens: <b>${usage.total_tokens}</b>\n` +
      `💵 التكلفة التقريبية: <b>$${usage.total_cost.toFixed(4)}</b>\n\n` +
      `👑 الخطة: <b>${user.plan.toUpperCase()}</b>`;

    await ctx.replyWithHTML(text);
  };
  bot.command('stats', handler);
  bot.hears('📊 إحصائياتي', handler);
};
