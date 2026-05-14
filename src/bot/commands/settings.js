'use strict';

const userRepo = require('../../repositories/userRepo');
const { Markup } = require('telegraf');

module.exports = (bot) => {
  const showSettings = async (ctx) => {
    const u = ctx.state.user;
    const s = u.settings || {};
    const text =
      `⚙️ <b>الإعدادات</b>\n\n` +
      `🌐 اللغة: <b>${u.language_code || 'ar'}</b>\n` +
      `🔔 الإشعارات: <b>${s.notifications === false ? 'مغلقة' : 'مفعّلة'}</b>\n` +
      `📰 الملخص الأسبوعي: <b>${s.weekly_digest === false ? 'مغلق' : 'مفعّل'}</b>\n` +
      `⏰ التذكيرات الذكية: <b>${s.smart_reminders === false ? 'مغلقة' : 'مفعّلة'}</b>`;
    const kb = Markup.inlineKeyboard([
      [Markup.button.callback('🔔 تبديل الإشعارات', 'set:notifications')],
      [Markup.button.callback('📰 تبديل الملخص', 'set:weekly_digest')],
      [Markup.button.callback('⏰ تبديل التذكيرات', 'set:smart_reminders')],
      [Markup.button.callback('🌐 تغيير اللغة (ar/en)', 'set:lang')],
    ]);
    await ctx.replyWithHTML(text, kb);
  };

  bot.command('settings', showSettings);
  bot.hears('⚙️ الإعدادات', showSettings);

  bot.action(/^set:(notifications|weekly_digest|smart_reminders)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const key = ctx.match[1];
    const cur = ctx.state.user.settings?.[key];
    const next = cur === false ? true : false;
    await userRepo.updateSettings(ctx.state.user.id, { [key]: next });
    await ctx.reply(`✅ ${key}: ${next ? 'مفعّل' : 'مغلق'}`);
  });

  bot.action('set:lang', async (ctx) => {
    await ctx.answerCbQuery();
    const cur = ctx.state.user.language_code || 'ar';
    const next = cur === 'ar' ? 'en' : 'ar';
    const { query } = require('../../infra/db/pool');
    await query('UPDATE users SET language_code = $1 WHERE id = $2', [next, ctx.state.user.id]);
    await ctx.reply(`🌐 Language → ${next}`);
  });
};
