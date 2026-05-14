'use strict';

const { generateWeeklyDigest } = require('../../core/usecases/weeklyDigest');

module.exports = (bot) => {
  const handler = async (ctx) => {
    await ctx.sendChatAction('typing');
    const result = await generateWeeklyDigest(ctx.state.user);
    if (!result) return ctx.reply('📭 لا يوجد محتوى جديد هذا الأسبوع لإنشاء ملخص.');
    await ctx.reply(`📰 ملخص آخر 7 أيام (${result.count} عنصر):\n\n${result.text}`);
  };
  bot.command('digest', handler);
  bot.hears('📰 الملخص الأسبوعي', handler);
};
