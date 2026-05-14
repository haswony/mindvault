'use strict';

const logger = require('../../infra/logger');

module.exports = async function errorHandler(ctx, next) {
  try {
    await next();
  } catch (err) {
    logger.error(
      { err: err.message, stack: err.stack, update: ctx.update },
      'unhandled bot error'
    );
    try {
      await ctx.reply('⚠️ حدث خطأ غير متوقع. تم تسجيل الحادث.');
    } catch (_) {}
  }
};
