'use strict';

const { saveItem } = require('../../core/usecases/saveItem');
const { checkCanSave } = require('../../core/usecases/quotaGuard');
const KB = require('../keyboards');
const M = require('../views/messages');
const { runSearch } = require('../commands/search');

const URL_RE = /\bhttps?:\/\/\S+/i;

module.exports = (bot) => {
  bot.on('text', async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith('/')) return; // commands handled elsewhere

    // Reserved menu buttons (handled by hears in commands)
    const menus = [
      '🔎 بحث ذكي', '🆕 آخر المحفوظات', '🏷 التصنيفات', '🏷️ الوسوم',
      '📊 إحصائياتي', '📰 الملخص الأسبوعي', '⚙️ الإعدادات', '👑 الاشتراك',
    ];
    if (menus.includes(text)) return;

    // If user is in "ask" mode (last message was 🔎 button) — treat as search
    // For simplicity, detect interrogative tone:
    const looksLikeQuestion =
      /^\s*(وين|شنو|كيف|ليش|متى|من|أين|ماذا|كيف|أعطني|هات|اعطيني|find|search|where|what|how|when|why)\b/i.test(text)
      || text.endsWith('؟') || text.endsWith('?');

    if (looksLikeQuestion && text.length < 200 && !URL_RE.test(text)) {
      return runSearch(ctx, text);
    }

    const guard = await checkCanSave(ctx.state.user);
    if (!guard.ok) {
      return ctx.reply(`⚠️ وصلت الحد الأقصى (${guard.limit}). جرّب /premium للترقية.`);
    }

    await ctx.sendChatAction('typing');
    const url = (text.match(URL_RE) || [])[0] || null;
    const item = await saveItem({
      user: ctx.state.user,
      payload: {
        kind: url && text.trim() === url ? 'link' : null,
        content: text,
        url,
        source_chat_id: ctx.chat.id,
        source_msg_id: ctx.message.message_id,
      },
    });

    await ctx.replyWithHTML(M.savedConfirmation(item), KB.itemActions(item.id));
  });
};
