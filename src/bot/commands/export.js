'use strict';

const { query } = require('../../infra/db/pool');
const { Input } = require('telegraf');

module.exports = (bot) => {
  bot.command('export', async (ctx) => {
    await ctx.sendChatAction('upload_document');
    const { rows } = await query(
      `SELECT i.id, i.kind, i.title, i.content, i.summary, i.url, i.transcript,
              i.file_name, i.file_mime, i.created_at, c.name AS category,
              COALESCE(
                (SELECT array_agg(t.name) FROM item_tags it
                 JOIN tags t ON t.id = it.tag_id WHERE it.item_id = i.id),
                '{}'
              ) AS tags
       FROM items i
       LEFT JOIN categories c ON c.id = i.category_id
       WHERE i.user_id = $1 AND i.status = 'active'
       ORDER BY i.created_at DESC`,
      [ctx.state.user.id]
    );
    const json = JSON.stringify(
      { exported_at: new Date().toISOString(), count: rows.length, items: rows },
      null, 2
    );
    const buf = Buffer.from(json, 'utf8');
    await ctx.replyWithDocument(Input.fromBuffer(buf, `mindvault-export-${Date.now()}.json`));
  });
};
