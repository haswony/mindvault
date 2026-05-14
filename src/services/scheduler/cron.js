'use strict';

const cron = require('node-cron');
const reminderRepo = require('../../repositories/reminderRepo');
const userRepo = require('../../repositories/userRepo');
const itemRepo = require('../../repositories/itemRepo');
const { generateWeeklyDigest } = require('../../core/usecases/weeklyDigest');
const logger = require('../../infra/logger');

function start(bot) {
  // every minute → due reminders
  cron.schedule('* * * * *', async () => {
    try {
      const due = await reminderRepo.getDue(new Date(), 50);
      for (const r of due) {
        try {
          let body = `⏰ <b>تذكير</b>\n${escapeHtml(r.text)}`;
          if (r.item_id) body += `\n<code>id:${r.item_id}</code>`;
          await bot.telegram.sendMessage(r.telegram_id, body, { parse_mode: 'HTML' });
          await reminderRepo.markSent(r.id);
        } catch (e) {
          logger.warn({ err: e.message, reminderId: r.id }, 'reminder send failed');
          await reminderRepo.markSent(r.id);
        }
      }
    } catch (e) {
      logger.error({ err: e.message }, 'reminder cron failed');
    }
  });

  // every Friday 18:00 → weekly digest for users who have it on
  cron.schedule('0 18 * * 5', async () => {
    logger.info('weekly digest job: starting');
    let offset = 0;
    while (true) {
      const users = await userRepo.listAll({ limit: 100, offset });
      if (!users.length) break;
      for (const u of users) {
        if (u.is_blocked) continue;
        if (u.settings?.weekly_digest === false) continue;
        try {
          const digest = await generateWeeklyDigest(u);
          if (!digest) continue;
          await bot.telegram.sendMessage(u.telegram_id,
            `📰 <b>ملخصك الأسبوعي</b> (${digest.count} عنصر)\n\n${digest.text}`,
            { parse_mode: 'HTML' });
        } catch (e) {
          logger.warn({ err: e.message, userId: u.id }, 'digest send failed');
        }
      }
      offset += users.length;
    }
    logger.info('weekly digest job: done');
  });

  logger.info('scheduler started');
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

module.exports = { start };
