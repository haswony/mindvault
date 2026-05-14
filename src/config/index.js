'use strict';

require('dotenv').config();

const required = (name) => {
  const v = process.env[name];
  if (!v || v.trim() === '') {
    throw new Error(`[config] Missing required env: ${name}`);
  }
  return v;
};

const intEnv = (name, def) => {
  const v = process.env[name];
  if (v === undefined || v === '') return def;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
};

const listEnv = (name) =>
  (process.env[name] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const config = {
  env: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
  tz: process.env.TZ || 'UTC',

  telegram: {
    token: required('BOT_TOKEN'),
    username: process.env.BOT_USERNAME || '',
    adminIds: listEnv('ADMIN_TELEGRAM_IDS').map(Number).filter(Boolean),
    ownerId: parseInt(process.env.OWNER_ID || '0', 10) || null,
  },

  premium: {
    priceStars: intEnv('PREMIUM_PRICE_STARS', 500),
    durationDays: intEnv('PREMIUM_DURATION_DAYS', 30),
  },

  db: {
    url: required('DATABASE_URL'),
    ssl: process.env.PG_SSL === 'true',
  },

  openai: {
    apiKey: required('OPENAI_API_KEY'),
    chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    embedModel: process.env.OPENAI_EMBED_MODEL || 'text-embedding-3-small',
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1',
  },

  admin: {
    port: intEnv('ADMIN_PORT', 4000),
    jwtSecret: process.env.ADMIN_JWT_SECRET || 'change_me',
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },

  plans: {
    free: {
      itemsLimit: intEnv('FREE_ITEMS_LIMIT', 200),
      aiQueriesPerDay: intEnv('FREE_AI_QUERIES_PER_DAY', 20),
    },
    premium: {
      itemsLimit: intEnv('PREMIUM_ITEMS_LIMIT', 10000),
      aiQueriesPerDay: intEnv('PREMIUM_AI_QUERIES_PER_DAY', 500),
    },
  },
};

module.exports = config;
