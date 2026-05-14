'use strict';

const { client } = require('./openai');
const config = require('../../config');
const usageRepo = require('../../repositories/usageRepo');
const logger = require('../../infra/logger');

const MODEL = config.openai.chatModel;
const COST_PROMPT = 0.00015 / 1000;
const COST_COMPLETION = 0.0006 / 1000;

const KINDS = ['idea','note','task','link','quote','project'];

const SYSTEM = `You are MindVault's classifier. Given a user message in any language (often Arabic),
return STRICT JSON with this shape:
{
  "kind": "idea|note|task|link|quote|project",
  "title": "short title (<=60 chars, in original language)",
  "summary": "1-2 sentences summary in original language",
  "category": "single short category name (e.g. Work, Health, AI, Finance)",
  "tags": ["3-7 short tags, lowercase, in original language or english"],
  "importance": 0
}
Rules:
- kind=link if the message is primarily a URL or about saving a resource.
- kind=task if it's an action to do (contains imperative / deadline / "remind me").
- kind=quote if it's a citation/quotation.
- kind=project if it explicitly mentions a project or plan with multiple parts.
- kind=idea for new thoughts, kind=note for general info.
- importance 0..3 (0 = trivial, 3 = highly important / has deadline).
- Output ONLY valid JSON. No markdown, no commentary.`;

function fallback(text) {
  const t = (text || '').trim();
  const isUrl = /^https?:\/\//i.test(t) || /\bhttps?:\/\/\S+/i.test(t);
  return {
    kind: isUrl ? 'link' : 'note',
    title: t.slice(0, 60),
    summary: t.slice(0, 200),
    category: 'General',
    tags: [],
    importance: 0,
  };
}

async function classify(text, userId = null) {
  const input = String(text || '').slice(0, 4000);
  if (!input.trim()) return fallback(input);

  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: input },
      ],
    });
    const usage = res.usage || {};
    if (userId) {
      await usageRepo.logUsage(userId, {
        operation: 'classify',
        model: MODEL,
        prompt: usage.prompt_tokens || 0,
        completion: usage.completion_tokens || 0,
        total: usage.total_tokens || 0,
        costUsd:
          (usage.prompt_tokens || 0) * COST_PROMPT +
          (usage.completion_tokens || 0) * COST_COMPLETION,
      }).catch(() => {});
    }
    const raw = res.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(raw);
    if (!KINDS.includes(parsed.kind)) parsed.kind = 'note';
    parsed.title = (parsed.title || '').toString().slice(0, 80);
    parsed.summary = (parsed.summary || '').toString().slice(0, 400);
    parsed.category = (parsed.category || 'General').toString().slice(0, 40);
    parsed.tags = Array.isArray(parsed.tags) ? parsed.tags.slice(0, 8).map(String) : [];
    parsed.importance = Math.max(0, Math.min(3, parseInt(parsed.importance, 10) || 0));
    return parsed;
  } catch (err) {
    logger.warn({ err: err.message }, 'classifier failed → fallback');
    return fallback(input);
  }
}

module.exports = { classify, KINDS };
