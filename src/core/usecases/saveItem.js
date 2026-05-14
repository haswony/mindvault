'use strict';

const itemRepo = require('../../repositories/itemRepo');
const categoryRepo = require('../../repositories/categoryRepo');
const tagRepo = require('../../repositories/tagRepo');
const embeddingRepo = require('../../repositories/embeddingRepo');
const linkRepo = require('../../repositories/linkRepo');
const activityRepo = require('../../repositories/activityRepo');

const { classify } = require('../../services/ai/classifier');
const { embed, MODEL: EMBED_MODEL } = require('../../services/ai/embedder');
const logger = require('../../infra/logger');

/**
 * The smart-save pipeline:
 *   1. Persist a draft item (so even if AI fails, data is safe)
 *   2. Classify (kind/title/summary/category/tags) with OpenAI
 *   3. Resolve category + tags
 *   4. Embed and upsert to pgvector
 *   5. Auto-link to top related items
 */
async function saveItem({ user, payload }) {
  // payload: { kind?, content, url?, file_id?, file_name?, file_mime?, file_size?,
  //            duration_sec?, transcript?, source_chat_id?, source_msg_id?, metadata? }
  const baseText = [payload.title, payload.content, payload.transcript, payload.url, payload.file_name]
    .filter(Boolean).join('\n').trim();

  // 1) draft
  const draft = await itemRepo.create({
    user_id: user.id,
    kind: payload.kind || 'note',
    title: payload.title || null,
    content: payload.content || null,
    url: payload.url || null,
    file_id: payload.file_id || null,
    file_unique_id: payload.file_unique_id || null,
    file_name: payload.file_name || null,
    file_mime: payload.file_mime || null,
    file_size: payload.file_size || null,
    duration_sec: payload.duration_sec || null,
    transcript: payload.transcript || null,
    source_chat_id: payload.source_chat_id || null,
    source_msg_id: payload.source_msg_id || null,
    metadata: payload.metadata || {},
  });

  // 2) AI classify (only if there's text to classify)
  let cls = null;
  if (baseText.length > 0 && (payload.kind === undefined || payload.kind === null || ['note','idea','task','link','quote','project'].includes(payload.kind) || payload.transcript)) {
    cls = await classify(baseText, user.id);
  }

  let categoryId = null;
  let tagIds = [];

  if (cls) {
    const cat = await categoryRepo.getOrCreate(user.id, cls.category || 'General');
    categoryId = cat.id;
    for (const name of cls.tags || []) {
      const t = await tagRepo.getOrCreate(user.id, name);
      if (t) tagIds.push(t.id);
    }
    await tagRepo.attachTags(draft.id, tagIds);

    await itemRepo.update(draft.id, user.id, {
      kind: payload.kind && payload.kind !== 'note' ? payload.kind : cls.kind,
      title: draft.title || cls.title || null,
      summary: cls.summary || null,
      importance: cls.importance || 0,
      category_id: categoryId,
    });
  }

  // 3) embedding for semantic search
  const embeddingText = [cls?.title, cls?.summary, baseText].filter(Boolean).join('\n').slice(0, 6000);
  if (embeddingText) {
    const vec = await embed(embeddingText, user.id);
    if (vec) {
      await embeddingRepo.upsert(draft.id, user.id, vec, EMBED_MODEL);
      // 4) auto-link top related
      try {
        const related = await embeddingRepo.findRelated(draft.id, user.id, { limit: 3, minScore: 0.82 });
        for (const r of related) {
          await linkRepo.createLink(user.id, draft.id, r.id, 'related', r.score);
          await linkRepo.createLink(user.id, r.id, draft.id, 'related', r.score);
        }
      } catch (e) {
        logger.warn({ err: e.message }, 'auto-link failed');
      }
    }
  }

  await activityRepo.log(user.id, 'item.created', { id: draft.id, kind: cls?.kind || draft.kind });

  // return refreshed
  return itemRepo.getById(draft.id, user.id);
}

module.exports = { saveItem };
