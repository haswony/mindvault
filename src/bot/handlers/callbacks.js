'use strict';

const itemRepo = require('../../repositories/itemRepo');
const tagRepo = require('../../repositories/tagRepo');
const linkRepo = require('../../repositories/linkRepo');
const reminderRepo = require('../../repositories/reminderRepo');
const M = require('../views/messages');
const KB = require('../keyboards');
const dayjs = require('dayjs');

module.exports = (bot) => {
  // PIN toggle
  bot.action(/^pin:(\d+)$/, async (ctx) => {
    const id = parseInt(ctx.match[1], 10);
    const pinned = await itemRepo.togglePin(id, ctx.state.user.id);
    await ctx.answerCbQuery(pinned ? '📌 تم التثبيت' : '↩️ أُلغي التثبيت');
  });

  // ARCHIVE
  bot.action(/^arch:(\d+)$/, async (ctx) => {
    const id = parseInt(ctx.match[1], 10);
    await itemRepo.archive(id, ctx.state.user.id);
    await ctx.answerCbQuery('🗄 تم الأرشفة');
  });

  // DELETE
  bot.action(/^del:(\d+)$/, async (ctx) => {
    const id = parseInt(ctx.match[1], 10);
    await itemRepo.softDelete(id, ctx.state.user.id);
    await ctx.answerCbQuery('🗑 تم الحذف');
    try { await ctx.editMessageReplyMarkup(undefined); } catch (_) {}
  });

  // RELATED
  bot.action(/^rel:(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const id = parseInt(ctx.match[1], 10);
    const item = await itemRepo.getById(id, ctx.state.user.id);
    if (!item) return ctx.reply('⚠️ غير موجود.');
    const tags = await tagRepo.getTagsForItem(id);
    const related = await linkRepo.getNeighbors(id, ctx.state.user.id, 6);
    await ctx.replyWithHTML(M.itemFull(item, tags, related), KB.itemActions(id));
  });

  // REMINDER (quick presets)
  bot.action(/^rem:(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const id = parseInt(ctx.match[1], 10);
    const { Markup } = require('telegraf');
    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback('⏰ بعد ساعة', `remset:${id}:1h`),
        Markup.button.callback('🌙 الليلة', `remset:${id}:tonight`),
      ],
      [
        Markup.button.callback('🌅 غداً 9ص', `remset:${id}:tomorrow`),
        Markup.button.callback('📅 بعد أسبوع', `remset:${id}:1w`),
      ],
    ]);
    await ctx.reply('⏰ متى تريد التذكير؟', kb);
  });

  bot.action(/^remset:(\d+):(1h|tonight|tomorrow|1w)$/, async (ctx) => {
    const id = parseInt(ctx.match[1], 10);
    const when = ctx.match[2];
    let at;
    const now = dayjs();
    if (when === '1h') at = now.add(1, 'hour');
    else if (when === 'tonight') at = now.hour(21).minute(0).second(0);
    else if (when === 'tomorrow') at = now.add(1, 'day').hour(9).minute(0).second(0);
    else at = now.add(7, 'day');

    const item = await itemRepo.getById(id, ctx.state.user.id);
    if (!item) return ctx.answerCbQuery('غير موجود');
    await reminderRepo.create(ctx.state.user.id, {
      itemId: id,
      text: item.title || (item.content || '').slice(0, 120) || 'تذكير',
      remindAt: at.toDate(),
    });
    await ctx.answerCbQuery('✅ تم ضبط التذكير');
    await ctx.reply(`⏰ سأذكّرك بـ <b>${M.escapeHtml(item.title || 'العنصر')}</b> في ${at.format('YYYY-MM-DD HH:mm')}`, { parse_mode: 'HTML' });
  });
};
