'use strict';

const dayjs = require('dayjs');
const { Markup } = require('telegraf');
const { query } = require('../../infra/db/pool');
const userRepo = require('../../repositories/userRepo');
const itemRepo = require('../../repositories/itemRepo');
const usageRepo = require('../../repositories/usageRepo');
const activityRepo = require('../../repositories/activityRepo');
const config = require('../../config');
const logger = require('../../infra/logger');

function ownerOnly(ctx) {
  if (!ctx.state.isOwner) {
    ctx.reply('🚫 هذا الأمر للمالك فقط.');
    return false;
  }
  return true;
}

// Accepts: @username | username | numeric (telegram_id or db id)
async function findUserByArg(arg) {
  if (!arg) return null;
  const s = String(arg).trim();
  if (s.startsWith('@') || /[a-zA-Z_]/.test(s)) {
    return await userRepo.getByUsername(s);
  }
  const n = parseInt(s, 10);
  if (Number.isNaN(n)) return null;
  const byTg = await userRepo.getByTelegramId(n);
  if (byTg) return byTg;
  return await userRepo.getById(n);
}

// Regex part that matches either @username, username, or a numeric id
const TARGET = '(@?[A-Za-z][A-Za-z0-9_]{2,}|\\d+)';

module.exports = (bot) => {
  // === /admin — main owner panel ===
  bot.command('admin', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const users = await userRepo.countAll();
    const items = await itemRepo.totalCount();
    const usage = await usageRepo.globalStats();
    const { rows: prem } = await query(`SELECT COUNT(*)::int AS c FROM users WHERE plan='premium'`);
    const { rows: today } = await query(
      `SELECT COUNT(DISTINCT user_id)::int AS c FROM activity_log WHERE created_at >= NOW() - INTERVAL '24 hours'`
    );
    const { rows: revenue } = await query(
      `SELECT COALESCE(SUM((payload->>'stars')::int),0)::int AS stars,
              COUNT(*)::int AS payments
       FROM activity_log WHERE action = 'premium.purchased'`
    );

    const text =
      `👑 <b>لوحة المالك</b>\n\n` +
      `👥 المستخدمون: <b>${users}</b>\n` +
      `   ⭐ Premium: <b>${prem[0].c}</b>\n` +
      `   ⚡ نشط 24س: <b>${today[0].c}</b>\n\n` +
      `🗂 العناصر المحفوظة: <b>${items}</b>\n` +
      `🤖 استخدام AI:\n` +
      `   • Tokens: <b>${Number(usage.total_tokens).toLocaleString()}</b>\n` +
      `   • التكلفة: <b>$${Number(usage.total_cost).toFixed(4)}</b>\n` +
      `   • الاستدعاءات: <b>${usage.calls}</b>\n\n` +
      `💫 الإيرادات:\n` +
      `   • النجوم المستلمة: <b>${revenue[0].stars} ⭐</b>\n` +
      `   • عدد الدفعات: <b>${revenue[0].payments}</b>\n\n` +
      `<b>الأوامر المتاحة:</b>\n` +
      `<code>/users [n]</code> — آخر n مستخدم\n` +
      `<code>/finduser &lt;id|tg&gt;</code> — معلومات مستخدم\n` +
      `<code>/grant &lt;tg_id&gt; [days]</code> — منح Premium\n` +
      `<code>/revokeprem &lt;tg_id&gt;</code> — إلغاء Premium\n` +
      `<code>/block &lt;tg_id&gt;</code> · <code>/unblock &lt;tg_id&gt;</code>\n` +
      `<code>/broadcast &lt;msg&gt;</code> — رسالة جماعية\n` +
      `<code>/dm &lt;tg_id&gt; &lt;msg&gt;</code> — رسالة خاصة\n` +
      `<code>/topusers</code> — أكثر المستخدمين نشاطاً\n` +
      `<code>/payments</code> — آخر المدفوعات`;
    await ctx.replyWithHTML(text);
  });

  // === /users [limit] ===
  bot.command('users', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(/\/users(?:@\w+)?\s*(\d+)?/);
    const lim = Math.min(50, parseInt(m?.[1] || '15', 10));
    const list = await userRepo.listAll({ limit: lim, offset: 0 });
    const lines = list.map((u, i) => {
      const tag = u.plan === 'premium' ? '⭐' : '·';
      const blk = u.is_blocked ? '🚫' : '';
      return `${i + 1}. ${tag}${blk} <code>${u.telegram_id}</code> ${u.first_name || ''} ${u.username ? '@' + u.username : ''}`;
    });
    await ctx.replyWithHTML(`👥 <b>آخر ${list.length} مستخدم</b>\n\n` + lines.join('\n'));
  });

  // === /finduser <id|tg_id> ===
  bot.command('finduser', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/finduser(?:@\\w+)?\\s+${TARGET}`));
    if (!m) return ctx.reply('الاستخدام: /finduser <@username | tg_id>');
    const u = await findUserByArg(m[1]);
    if (!u) return ctx.reply('❌ غير موجود');
    const items = await itemRepo.countByUser(u.id);
    const usage = await usageRepo.totalUsage(u.id);
    await ctx.replyWithHTML(
      `👤 <b>${u.first_name || ''}</b> ${u.username ? '@' + u.username : ''}\n` +
      `🆔 db: <code>${u.id}</code> · tg: <code>${u.telegram_id}</code>\n` +
      `📦 الخطة: <b>${u.plan}</b>${u.plan_expires_at ? ` (حتى ${dayjs(u.plan_expires_at).format('YYYY-MM-DD')})` : ''}\n` +
      `🚫 محظور: <b>${u.is_blocked}</b>\n` +
      `🗂 العناصر: <b>${items}</b>\n` +
      `🤖 Tokens: <b>${usage.total_tokens}</b> · Cost: <b>$${usage.total_cost.toFixed(4)}</b>\n` +
      `📅 انضم: ${dayjs(u.created_at).format('YYYY-MM-DD')}\n` +
      `⏰ آخر ظهور: ${dayjs(u.last_seen_at).format('YYYY-MM-DD HH:mm')}`
    );
  });

  // === /grant <tg_id> [days] ===
  bot.command('grant', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/grant(?:@\\w+)?\\s+${TARGET}(?:\\s+(\\d+))?`));
    if (!m) return ctx.reply('الاستخدام: /grant <@username | tg_id> [days]\nمثال: /grant @ahmed 30');
    const u = await findUserByArg(m[1]);
    if (!u) return ctx.reply('❌ المستخدم غير موجود');
    const days = parseInt(m[2] || '30', 10);
    const expires = days > 0 ? dayjs().add(days, 'day').toDate() : null;
    await userRepo.setPlan(u.id, 'premium', expires);
    await activityRepo.log(u.id, 'premium.granted_by_owner', { days, by: ctx.from.id });
    await ctx.reply(`✅ تم منح Premium لـ ${u.telegram_id} لمدة ${days} يوم`);
    try {
      await ctx.telegram.sendMessage(u.telegram_id,
        `🎁 تم تفعيل Premium لحسابك ${days > 0 ? `لمدة ${days} يوم` : 'بشكل دائم'} من قبل الإدارة. استمتع 🚀`);
    } catch (_) {}
  });

  // === /revokeprem <tg_id> ===
  bot.command('revokeprem', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/revokeprem(?:@\\w+)?\\s+${TARGET}`));
    if (!m) return ctx.reply('الاستخدام: /revokeprem <@username | tg_id>');
    const u = await findUserByArg(m[1]);
    if (!u) return ctx.reply('❌ غير موجود');
    await userRepo.setPlan(u.id, 'free', null);
    await ctx.reply(`✅ تم إلغاء Premium من ${u.telegram_id}`);
  });

  // === /block /unblock ===
  bot.command('block', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/block(?:@\\w+)?\\s+${TARGET}`));
    if (!m) return ctx.reply('الاستخدام: /block <@username | tg_id>');
    const u = await findUserByArg(m[1]);
    if (!u) return ctx.reply('❌ غير موجود');
    await userRepo.setBlocked(u.id, true);
    await ctx.reply(`🚫 تم حظر ${u.telegram_id}`);
  });
  bot.command('unblock', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/unblock(?:@\\w+)?\\s+${TARGET}`));
    if (!m) return ctx.reply('الاستخدام: /unblock <@username | tg_id>');
    const u = await findUserByArg(m[1]);
    if (!u) return ctx.reply('❌ غير موجود');
    await userRepo.setBlocked(u.id, false);
    await ctx.reply(`✅ تم رفع الحظر عن ${u.telegram_id}`);
  });

  // === /dm <tg_id> <msg> ===
  bot.command('dm', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const m = ctx.message.text.match(new RegExp(`^/dm(?:@\\w+)?\\s+${TARGET}\\s+([\\s\\S]+)`));
    if (!m) return ctx.reply('الاستخدام: /dm <@username | tg_id> <msg>');
    const target = await findUserByArg(m[1]);
    if (!target) return ctx.reply('❌ المستخدم غير موجود في قاعدة البيانات (لازم يكون استخدم البوت قبل).');
    try {
      await ctx.telegram.sendMessage(target.telegram_id, `📩 <b>رسالة من الإدارة:</b>\n\n${m[2]}`, { parse_mode: 'HTML' });
      await ctx.reply(`✅ تم الإرسال إلى ${target.username ? '@' + target.username : target.telegram_id}`);
    } catch (e) {
      await ctx.reply(`⚠️ فشل الإرسال: ${e.message}`);
    }
  });

  // === /broadcast <msg> ===
  bot.command('broadcast', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const msg = ctx.message.text.replace(/^\/broadcast(?:@\w+)?\s*/, '');
    if (!msg.trim()) return ctx.reply('الاستخدام: /broadcast <msg>');
    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback('✅ نعم، أرسل', `bcast:yes:${ctx.message.message_id}`),
        Markup.button.callback('❌ إلغاء', 'bcast:no'),
      ],
    ]);
    ctx.session = ctx.session || {};
    bot._pendingBroadcast = { text: msg, by: ctx.from.id };
    await ctx.replyWithHTML(`📢 <b>معاينة البث:</b>\n\n${msg}\n\n— سيتم الإرسال لكل المستخدمين غير المحظورين.`, kb);
  });

  bot.action(/^bcast:no/, async (ctx) => { await ctx.answerCbQuery('أُلغي'); bot._pendingBroadcast = null; });
  bot.action(/^bcast:yes:(\d+)$/, async (ctx) => {
    if (!ctx.state.isOwner) return ctx.answerCbQuery('🚫');
    await ctx.answerCbQuery('جارٍ الإرسال…');
    const pending = bot._pendingBroadcast;
    if (!pending) return ctx.reply('انتهت صلاحية البث.');
    bot._pendingBroadcast = null;

    let sent = 0, failed = 0, offset = 0;
    while (true) {
      const users = await userRepo.listAll({ limit: 100, offset });
      if (!users.length) break;
      for (const u of users) {
        if (u.is_blocked) continue;
        try {
          await ctx.telegram.sendMessage(u.telegram_id, `📢 <b>إعلان:</b>\n\n${pending.text}`, { parse_mode: 'HTML' });
          sent++;
          await new Promise((r) => setTimeout(r, 35)); // ~30 msg/sec
        } catch (_) { failed++; }
      }
      offset += users.length;
    }
    await ctx.reply(`✅ تم البث.\nنجاح: ${sent} · فشل: ${failed}`);
  });

  // === /topusers ===
  bot.command('topusers', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const { rows } = await query(`
      SELECT u.telegram_id, u.first_name, u.username, u.plan,
             COUNT(i.id)::int AS items
      FROM users u
      LEFT JOIN items i ON i.user_id = u.id AND i.status='active'
      GROUP BY u.id
      ORDER BY items DESC
      LIMIT 15
    `);
    const lines = rows.map((r, i) =>
      `${i + 1}. ${r.plan === 'premium' ? '⭐' : '·'} <code>${r.telegram_id}</code> ${r.first_name || ''} — <b>${r.items}</b>`
    );
    await ctx.replyWithHTML('🏆 <b>أكثر المستخدمين نشاطاً</b>\n\n' + (lines.join('\n') || '—'));
  });

  // === /payments ===
  bot.command('payments', async (ctx) => {
    if (!ownerOnly(ctx)) return;
    const { rows } = await query(`
      SELECT a.payload, a.created_at, u.telegram_id, u.first_name, u.username
      FROM activity_log a
      JOIN users u ON u.id = a.user_id
      WHERE a.action = 'premium.purchased'
      ORDER BY a.created_at DESC
      LIMIT 20
    `);
    if (!rows.length) return ctx.reply('لا توجد دفعات بعد.');
    const lines = rows.map((r) =>
      `💫 <b>${r.payload.stars} ⭐</b> · ${r.first_name || ''} <code>${r.telegram_id}</code> · ${dayjs(r.created_at).format('MM-DD HH:mm')}`
    );
    const total = rows.reduce((s, r) => s + (r.payload.stars || 0), 0);
    await ctx.replyWithHTML(`💰 <b>آخر المدفوعات</b> (مجموع: ${total} ⭐)\n\n` + lines.join('\n'));
  });
};
