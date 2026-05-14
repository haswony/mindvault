'use strict';

const { createBot } = require('./bot');
const scheduler = require('./services/scheduler/cron');
const logger = require('./infra/logger');
const { pool } = require('./infra/db/pool');

async function main() {
  // sanity-check DB connectivity
  try {
    await pool.query('SELECT 1');
    logger.info('database OK');
  } catch (err) {
    logger.error({ err: err.message }, 'database connection failed');
    process.exit(1);
  }

  const bot = createBot();
  scheduler.start(bot);

  await bot.launch();
  logger.info('🤖 MindVault bot launched');

  // graceful shutdown
  const stop = async (signal) => {
    logger.info({ signal }, 'shutting down...');
    bot.stop(signal);
    await pool.end().catch(() => {});
    process.exit(0);
  };
  process.once('SIGINT', () => stop('SIGINT'));
  process.once('SIGTERM', () => stop('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err: err.message, stack: err.stack }, 'fatal');
  process.exit(1);
});
