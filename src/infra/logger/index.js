'use strict';

const pino = require('pino');
const config = require('../../config');

const logger = pino({
  level: config.logLevel,
  base: { service: 'mindvault' },
  transport:
    config.env === 'development'
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss' },
        }
      : undefined,
});

module.exports = logger;
