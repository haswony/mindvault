'use strict';

// Simple in-memory token bucket per user.
// For production with multiple bot instances, swap to Redis.
const buckets = new Map();
const CAPACITY = 30;       // max burst
const REFILL_PER_SEC = 1;  // 1 token / second

function take(userId) {
  const now = Date.now();
  let b = buckets.get(userId);
  if (!b) {
    b = { tokens: CAPACITY, ts: now };
    buckets.set(userId, b);
  }
  const elapsed = (now - b.ts) / 1000;
  b.tokens = Math.min(CAPACITY, b.tokens + elapsed * REFILL_PER_SEC);
  b.ts = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

module.exports = async function rateLimit(ctx, next) {
  const id = ctx.from?.id;
  if (id && !take(id)) {
    return ctx.reply('⏳ بطّئ شوي، عدد طلبات كثير في وقت قصير.');
  }
  return next();
};
