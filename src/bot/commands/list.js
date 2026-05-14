'use strict';

const M = require('../views/messages');
const KB = require('../keyboards');
const itemRepo = require('../../repositories/itemRepo');

const PAGE_SIZE = 5;

async function showPage(ctx, page = 0, edit = false) {
  const items = await itemRepo.listLatest(ctx.state.user.id, {
    limit: PAGE_SIZE + 1,
    offset: page * PAGE_SIZE,
  });
  const hasNext = items.length > PAGE_SIZE;
  const visible = items.slice(0, PAGE_SIZE);

  if (visible.length === 0) {
    return ctx.reply('📭 لا يوجد محفوظات بعد. أرسل لي أي شيء لأبدأ بحفظه.');
  }

  const head = `🆕 <b>أحدث محفوظاتك</b> — صفحة ${page + 1}\n\n`;
  const body = visible.map((it, i) => M.itemPreview(it, page * PAGE_SIZE + i + 1)).join('\n\n');
  const text = head + body;

  const kb = KB.paginationKb('list', page, hasNext);
  if (edit) {
    return ctx.editMessageText(text, { parse_mode: 'HTML', ...kb });
  }
  return ctx.replyWithHTML(text, kb);
}

module.exports = (bot) => {
  bot.command('list', (ctx) => showPage(ctx, 0));
  bot.hears('🆕 آخر المحفوظات', (ctx) => showPage(ctx, 0));
  bot.action(/^list:(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    await showPage(ctx, parseInt(ctx.match[1], 10), true);
  });
};
