'use strict';

const dayjs = require('dayjs');
const { Markup } = require('telegraf');
const config = require('../../config');
const userRepo = require('../../repositories/userRepo');
const activityRepo = require('../../repositories/activityRepo');
const logger = require('../../infra/logger');

const PRICE = config.premium.priceStars;
const DAYS = config.premium.durationDays;
const PAYLOAD = `premium_${DAYS}d_v1`;

module.exports = (bot) => {
  const handler = async (ctx) => {
    const free = config.plans.free;
    const prem = config.plans.premium;
    const u = ctx.state.user;

    let status = `<b>${u.plan.toUpperCase()}</b>`;
    if (u.plan === 'premium' && u.plan_expires_at) {
      status += ` · ينتهي ${dayjs(u.plan_expires_at).format('YYYY-MM-DD')}`;
    } else if (u.plan === 'premium' && !u.plan_expires_at) {
      status += ' · ♾️ دائم';
    }

    const text =
      `👑 <b>MindVault Premium</b>\n\n` +
      `<b>Free:</b>\n` +
      `• حتى ${free.itemsLimit} عنصر\n` +
      `• ${free.aiQueriesPerDay} استعلام AI/يوم\n\n` +
      `<b>Premium (${DAYS} يوم):</b>\n` +
      `• حتى ${prem.itemsLimit} عنصر\n` +
      `• ${prem.aiQueriesPerDay} استعلام AI/يوم\n` +
      `• تصدير غير محدود\n` +
      `• أولوية في المعالجة\n` +
      `• تذكيرات ذكية متقدمة\n` +
      `• ربط ذكي متقدم بين العناصر\n\n` +
      `💫 السعر: <b>${PRICE} نجمة تلگرام</b> / ${DAYS} يوم\n\n` +
      `حالتك الحالية: ${status}`;

    const kb = Markup.inlineKeyboard([
      [Markup.button.callback(`👑 ترقية الآن (${PRICE} ⭐)`, 'premium:buy')],
    ]);
    await ctx.replyWithHTML(text, kb);
  };

  bot.command('premium', handler);
  bot.hears('👑 الاشتراك', handler);

  // Send Stars invoice
  bot.action('premium:buy', async (ctx) => {
    await ctx.answerCbQuery();
    if (ctx.state.isOwner) {
      return ctx.reply('👑 أنت المالك، لديك Premium دائم بالفعل ✨');
    }
    try {
      await ctx.replyWithInvoice({
        title: 'MindVault Premium',
        description: `اشتراك Premium لمدة ${DAYS} يوم — حدود أعلى، AI لا محدود تقريباً، أولوية، تصدير غير محدود.`,
        payload: PAYLOAD,
        provider_token: '', // empty for Telegram Stars
        currency: 'XTR',
        prices: [{ label: `Premium ${DAYS} days`, amount: PRICE }],
        start_parameter: 'mindvault-premium',
      });
    } catch (err) {
      logger.error({ err: err.message }, 'invoice send failed');
      await ctx.reply('⚠️ تعذّر إنشاء فاتورة الدفع. حاول لاحقاً.');
    }
  });

  // Approve pre-checkout (must answer within 10 seconds)
  bot.on('pre_checkout_query', async (ctx) => {
    try {
      await ctx.answerPreCheckoutQuery(true);
    } catch (err) {
      logger.error({ err: err.message }, 'pre_checkout_query failed');
    }
  });

  // Successful payment → upgrade plan
  bot.on('successful_payment', async (ctx) => {
    const sp = ctx.message.successful_payment;
    const user = ctx.state.user;
    if (!sp) return;

    // extend if already premium, otherwise start now
    const now = dayjs();
    let base = now;
    if (user.plan === 'premium' && user.plan_expires_at && dayjs(user.plan_expires_at).isAfter(now)) {
      base = dayjs(user.plan_expires_at);
    }
    const newExpiry = base.add(DAYS, 'day').toDate();
    await userRepo.setPlan(user.id, 'premium', newExpiry);

    await activityRepo.log(user.id, 'premium.purchased', {
      stars: sp.total_amount,
      currency: sp.currency,
      charge_id: sp.telegram_payment_charge_id,
      payload: sp.invoice_payload,
      until: newExpiry,
    });

    await ctx.replyWithHTML(
      `🎉 <b>تم تفعيل Premium!</b>\n\n` +
      `💫 شكراً لك! دفعت <b>${sp.total_amount} نجمة</b>\n` +
      `📅 صالح حتى: <b>${dayjs(newExpiry).format('YYYY-MM-DD')}</b>\n\n` +
      `استمتع بالاستخدام غير المحدود تقريباً 🚀`
    );

    // notify owner
    if (config.telegram.ownerId) {
      try {
        await ctx.telegram.sendMessage(
          config.telegram.ownerId,
          `💫 <b>دفعة جديدة!</b>\n` +
          `👤 من: ${ctx.from.first_name || ''} ${ctx.from.username ? '@' + ctx.from.username : ''} (<code>${ctx.from.id}</code>)\n` +
          `💰 المبلغ: <b>${sp.total_amount} ⭐</b>\n` +
          `📅 ينتهي: ${dayjs(newExpiry).format('YYYY-MM-DD')}`,
          { parse_mode: 'HTML' }
        );
      } catch (_) {}
    }
  });
};
