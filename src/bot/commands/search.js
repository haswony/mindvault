'use strict';

const M = require('../views/messages');
const KB = require('../keyboards');
const { searchItems } = require('../../core/usecases/searchItems');

async function runSearch(ctx, query) {
  const q = (query || '').trim();
  if (!q) {
    return ctx.reply('🔎 اكتب: /search سؤالك\nمثال: /search وين الفكرة عن التجارة؟');
  }
  await ctx.sendChatAction('typing');
  const { items, answer, overQuota } = await searchItems({
    user: ctx.state.user,
    query: q,
    limit: 6,
    withAnswer: true,
  });

  if (overQuota) {
    await ctx.reply('⚠️ وصلت حد الاستعلامات الذكية اليومية. جرّب /premium للترقية.');
  }

  if (!items.length) {
    return ctx.replyWithHTML(`🤔 ما لقيت شي مرتبط بـ <b>${M.escapeHtml(q)}</b>.`);
  }

  if (answer) {
    await ctx.replyWithHTML(`🧠 <b>الإجابة:</b>\n${M.escapeHtml(answer)}`);
  }

  for (let i = 0; i < items.length; i++) {
    await ctx.replyWithHTML(M.itemPreview(items[i], i + 1), KB.itemActions(items[i].id));
  }
}

module.exports = (bot) => {
  bot.command('search', (ctx) => {
    const q = ctx.message.text.replace(/^\/search(@\w+)?\s*/i, '');
    return runSearch(ctx, q);
  });

  bot.hears('🔎 بحث ذكي', (ctx) => {
    return ctx.reply('🔎 اكتب سؤالك وسأبحث في كل ما حفظته.\nمثال: "وين الفكرة عن التجارة؟"');
  });
};

module.exports.runSearch = runSearch;
