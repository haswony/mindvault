'use strict';

const { Telegraf } = require('telegraf');
const config = require('../config');
const logger = require('../infra/logger');

const errorHandler = require('./middlewares/errorHandler');
const auth = require('./middlewares/auth');
const rateLimit = require('./middlewares/rateLimit');

// commands
const startCmd = require('./commands/start');
const searchCmd = require('./commands/search');
const listCmd = require('./commands/list');
const statsCmd = require('./commands/stats');
const categoriesCmd = require('./commands/categories');
const digestCmd = require('./commands/digest');
const premiumCmd = require('./commands/premium');
const settingsCmd = require('./commands/settings');
const exportCmd = require('./commands/export');
const deleteCmd = require('./commands/delete');
const adminCmd = require('./commands/admin');

// handlers
const callbacksH = require('./handlers/callbacks');
const mediaH = require('./handlers/media');
const textH = require('./handlers/text');

function createBot() {
  const bot = new Telegraf(config.telegram.token, { handlerTimeout: 90_000 });

  // global middlewares (order matters)
  bot.use(errorHandler);
  bot.use(rateLimit);
  bot.use(auth);

  // commands
  startCmd(bot);
  searchCmd(bot);
  listCmd(bot);
  statsCmd(bot);
  categoriesCmd(bot);
  digestCmd(bot);
  premiumCmd(bot);
  settingsCmd(bot);
  exportCmd(bot);
  deleteCmd(bot);
  adminCmd(bot);

  // callbacks before generic handlers
  callbacksH(bot);

  // media
  mediaH(bot);

  // free-form text (last)
  textH(bot);

  bot.catch((err, ctx) => {
    logger.error({ err, update: ctx.update }, 'bot.catch');
  });

  return bot;
}

module.exports = { createBot };
