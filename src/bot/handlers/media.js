'use strict';

const { saveItem } = require('../../core/usecases/saveItem');
const { checkCanSave } = require('../../core/usecases/quotaGuard');
const { transcribe } = require('../../services/ai/transcriber');
const KB = require('../keyboards');
const M = require('../views/messages');
const logger = require('../../infra/logger');

async function ensureCanSave(ctx) {
  const guard = await checkCanSave(ctx.state.user);
  if (!guard.ok) {
    await ctx.reply(`⚠️ وصلت الحد الأقصى (${guard.limit}). جرّب /premium للترقية.`);
    return false;
  }
  return true;
}

module.exports = (bot) => {
  // PHOTO
  bot.on('photo', async (ctx) => {
    if (!(await ensureCanSave(ctx))) return;
    const photo = ctx.message.photo.at(-1);
    const caption = ctx.message.caption || null;
    const item = await saveItem({
      user: ctx.state.user,
      payload: {
        kind: 'photo',
        content: caption,
        title: caption ? caption.slice(0, 60) : 'صورة',
        file_id: photo.file_id,
        file_unique_id: photo.file_unique_id,
        file_size: photo.file_size,
        metadata: { width: photo.width, height: photo.height },
        source_chat_id: ctx.chat.id,
        source_msg_id: ctx.message.message_id,
      },
    });
    await ctx.replyWithHTML(M.savedConfirmation(item), KB.itemActions(item.id));
  });

  // DOCUMENT (PDF, files, etc.)
  bot.on('document', async (ctx) => {
    if (!(await ensureCanSave(ctx))) return;
    const d = ctx.message.document;
    const item = await saveItem({
      user: ctx.state.user,
      payload: {
        kind: 'document',
        content: ctx.message.caption || d.file_name || null,
        title: d.file_name || 'ملف',
        file_id: d.file_id,
        file_unique_id: d.file_unique_id,
        file_name: d.file_name,
        file_mime: d.mime_type,
        file_size: d.file_size,
        source_chat_id: ctx.chat.id,
        source_msg_id: ctx.message.message_id,
      },
    });
    await ctx.replyWithHTML(M.savedConfirmation(item), KB.itemActions(item.id));
  });

  // VIDEO
  bot.on('video', async (ctx) => {
    if (!(await ensureCanSave(ctx))) return;
    const v = ctx.message.video;
    const item = await saveItem({
      user: ctx.state.user,
      payload: {
        kind: 'video',
        content: ctx.message.caption || null,
        title: ctx.message.caption ? ctx.message.caption.slice(0, 60) : 'فيديو',
        file_id: v.file_id,
        file_unique_id: v.file_unique_id,
        file_name: v.file_name,
        file_mime: v.mime_type,
        file_size: v.file_size,
        duration_sec: v.duration,
        metadata: { width: v.width, height: v.height },
      },
    });
    await ctx.replyWithHTML(M.savedConfirmation(item), KB.itemActions(item.id));
  });

  // VOICE / AUDIO — transcribe with Whisper
  const handleVoice = async (ctx, audio, kind) => {
    if (!(await ensureCanSave(ctx))) return;
    await ctx.sendChatAction('typing');
    let transcript = '';
    try {
      const link = await ctx.telegram.getFileLink(audio.file_id);
      transcript = await transcribe(link.href, `voice.ogg`, ctx.state.user.id);
    } catch (e) {
      logger.warn({ err: e.message }, 'voice transcribe failed');
    }
    const item = await saveItem({
      user: ctx.state.user,
      payload: {
        kind,
        content: transcript || null,
        transcript: transcript || null,
        file_id: audio.file_id,
        file_unique_id: audio.file_unique_id,
        file_mime: audio.mime_type,
        file_size: audio.file_size,
        duration_sec: audio.duration,
      },
    });
    const extra = transcript
      ? `\n\n🎙 <i>${M.escapeHtml(transcript.slice(0, 300))}${transcript.length > 300 ? '…' : ''}</i>`
      : '';
    await ctx.replyWithHTML(M.savedConfirmation(item) + extra, KB.itemActions(item.id));
  };

  bot.on('voice', (ctx) => handleVoice(ctx, ctx.message.voice, 'voice'));
  bot.on('audio', (ctx) => handleVoice(ctx, ctx.message.audio, 'audio'));
};
