'use strict';

const axios = require('axios');
const { toFile } = require('openai/uploads');
const { client } = require('./openai');
const config = require('../../config');
const usageRepo = require('../../repositories/usageRepo');
const logger = require('../../infra/logger');

const MODEL = config.openai.transcribeModel;

/**
 * Transcribe a Telegram voice/audio file.
 * @param {string} fileUrl  - Telegram getFileLink URL
 * @param {string} fileName - e.g. 'voice.ogg'
 */
async function transcribe(fileUrl, fileName = 'audio.ogg', userId = null) {
  try {
    const resp = await axios.get(fileUrl, { responseType: 'arraybuffer', timeout: 60_000 });
    const buf = Buffer.from(resp.data);
    const file = await toFile(buf, fileName);

    const tr = await client.audio.transcriptions.create({
      model: MODEL,
      file,
    });

    if (userId) {
      await usageRepo.logUsage(userId, {
        operation: 'transcribe',
        model: MODEL,
        total: 0,
        costUsd: 0.006 * Math.max(1, Math.round(buf.length / (16_000 * 60))), // rough
      }).catch(() => {});
    }
    return (tr.text || '').trim();
  } catch (err) {
    logger.error({ err: err.message }, 'transcribe failed');
    return '';
  }
}

module.exports = { transcribe };
