'use strict';

const userRepo = require('../../repositories/userRepo');
const logger = require('../../infra/logger');
const config = require('../../config');

/**
 * Ensures every update has ctx.state.user (DB user row).
 * Upserts on first message.
 */
module.exports = async function authMiddleware(ctx, next) {
  const tg = ctx.from;
  if (!tg) return next();

  try {
    const user = await userRepo.upsertFromTelegram(tg);
    const isOwner = config.telegram.ownerId && Number(tg.id) === Number(config.telegram.ownerId);

    // Auto-promote owner to premium with infinite expiry once
    if (isOwner && user.plan !== 'premium') {
      await userRepo.setPlan(user.id, 'premium', null);
      user.plan = 'premium';
    }

    if (user.is_blocked && !isOwner) {
      return ctx.reply('🚫 تم حظر حسابك. تواصل مع الدعم.');
    }
    ctx.state.user = user;
    ctx.state.isOwner = !!isOwner;
    ctx.state.isAdmin = isOwner || (config.telegram.adminIds || []).includes(Number(tg.id));
  } catch (err) {
    logger.error({ err }, 'auth middleware failed');
    return ctx.reply('⚠️ خطأ مؤقت في الخدمة، حاول لاحقاً.');
  }
  return next();
};
