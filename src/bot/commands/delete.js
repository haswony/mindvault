'use strict';

const itemRepo = require('../../repositories/itemRepo');

module.exports = (bot) => {
  bot.command('delete', async (ctx) => {
    const m = ctx.message.text.match(/\/delete(?:@\w+)?\s+(\d+)/i);
    if (!m) return ctx.reply('الاستخدام: /delete <id>');
    const id = parseInt(m[1], 10);
    await itemRepo.softDelete(id, ctx.state.user.id);
    await ctx.reply(`🗑 تم حذف العنصر #${id}`);
  });
};
