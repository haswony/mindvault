'use strict';

const M = require('../views/messages');
const KB = require('../keyboards');

module.exports = (bot) => {
  bot.start(async (ctx) => {
    const name = ctx.from.first_name;
    let msg = M.welcome(name);
    if (ctx.state.isOwner) {
      msg += `\n\n👑 <b>أهلاً بالمؤسس والمطوّر!</b>\nلديك صلاحيات كاملة. استخدم <b>/admin</b> للوحة التحكم.`;
    }
    await ctx.replyWithHTML(msg, KB.mainMenu());
  });

  bot.help(async (ctx) => {
    let msg = M.help();
    if (ctx.state.isOwner) {
      msg += `\n\n👑 <b>أوامر المالك:</b>\n` +
        `/admin · /users · /finduser · /grant · /revokeprem\n` +
        `/block · /unblock · /dm · /broadcast · /topusers · /payments`;
    }
    await ctx.replyWithHTML(msg);
  });
};
