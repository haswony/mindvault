'use strict';

const categoryRepo = require('../../repositories/categoryRepo');
const tagRepo = require('../../repositories/tagRepo');
const itemRepo = require('../../repositories/itemRepo');
const { query } = require('../../infra/db/pool');
const M = require('../views/messages');
const { Markup } = require('telegraf');

module.exports = (bot) => {
  const showCategories = async (ctx) => {
    const cats = await categoryRepo.listForUser(ctx.state.user.id);
    if (!cats.length) return ctx.reply('📭 لا يوجد تصنيفات بعد.');
    const text =
      `🏷 <b>تصنيفاتك</b>\n\n` +
      cats.map((c) => `• <b>${M.escapeHtml(c.name)}</b> — ${c.items_count}`).join('\n');
    const kb = Markup.inlineKeyboard(
      cats.slice(0, 12).map((c) => [Markup.button.callback(`${c.name} (${c.items_count})`, `cat:${c.id}:0`)])
    );
    await ctx.replyWithHTML(text, kb);
  };

  bot.command('categories', showCategories);
  bot.hears('🏷 التصنيفات', showCategories);

  bot.action(/^cat:(\d+):(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const catId = parseInt(ctx.match[1], 10);
    const page = parseInt(ctx.match[2], 10);
    const limit = 5;
    const { rows } = await query(
      `SELECT * FROM items
       WHERE user_id = $1 AND category_id = $2 AND status = 'active'
       ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
      [ctx.state.user.id, catId, limit + 1, page * limit]
    );
    const hasNext = rows.length > limit;
    const visible = rows.slice(0, limit);
    if (!visible.length) return ctx.reply('📭 فارغ.');
    for (const it of visible) {
      await ctx.replyWithHTML(M.itemPreview(it));
    }
    const row = [];
    if (page > 0) row.push(Markup.button.callback('⬅️', `cat:${catId}:${page - 1}`));
    if (hasNext) row.push(Markup.button.callback('➡️', `cat:${catId}:${page + 1}`));
    if (row.length) await ctx.reply('—', Markup.inlineKeyboard([row]));
  });

  const showTags = async (ctx) => {
    const tags = await tagRepo.listForUser(ctx.state.user.id);
    if (!tags.length) return ctx.reply('📭 لا يوجد وسوم بعد.');
    const text =
      `🏷️ <b>الوسوم</b>\n\n` +
      tags.slice(0, 40).map((t) => `<code>#${M.escapeHtml(t.name)}</code> · ${t.items_count}`).join('  ');
    await ctx.replyWithHTML(text);
  };
  bot.command('tags', showTags);
  bot.hears('🏷️ الوسوم', showTags);
};
