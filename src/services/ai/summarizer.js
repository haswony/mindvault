'use strict';

const { client } = require('./openai');
const config = require('../../config');
const usageRepo = require('../../repositories/usageRepo');
const logger = require('../../infra/logger');

const MODEL = config.openai.chatModel;

async function weeklyDigest(items, userId = null) {
  if (!items || items.length === 0) {
    return 'لا يوجد محتوى جديد هذا الأسبوع.';
  }
  const compact = items.slice(0, 80).map((it, i) =>
    `${i + 1}. [${it.kind}] ${it.title || ''} — ${(it.content || it.summary || '').slice(0, 200)}`
  ).join('\n');

  const SYSTEM = `You are MindVault's weekly digest writer. Produce a concise, beautifully structured
weekly summary in the same language as the inputs (default Arabic).
Sections to include (use emojis as section headers):
- 🌟 أبرز الأفكار (top 3 ideas)
- 🚀 المشاريع النشطة (active projects)
- ✅ المهام (tasks, mention any with deadlines)
- 🔗 روابط ومصادر مهمة (key links)
- 📚 مواضيع متكررة (recurring topics)
- 💡 توصية ذكية (one short suggestion)
Keep it under 300 words. Use bullet points and bold key terms with *asterisks*. No markdown headings (##).`;

  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0.5,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: compact },
      ],
    });
    const usage = res.usage || {};
    if (userId) {
      await usageRepo.logUsage(userId, {
        operation: 'digest',
        model: MODEL,
        prompt: usage.prompt_tokens || 0,
        completion: usage.completion_tokens || 0,
        total: usage.total_tokens || 0,
      }).catch(() => {});
    }
    return res.choices[0]?.message?.content || 'تعذّر إنشاء الملخص.';
  } catch (err) {
    logger.error({ err: err.message }, 'weeklyDigest failed');
    return 'حدث خطأ أثناء إنشاء الملخص الأسبوعي.';
  }
}

async function answerWithContext({ question, contextItems, userId = null }) {
  const ctx = (contextItems || []).slice(0, 12).map((it, i) =>
    `[#${i + 1} | ${it.kind}] ${it.title || ''}\n${(it.content || it.summary || '').slice(0, 500)}`
  ).join('\n---\n');

  const SYSTEM = `You are MindVault, the user's personal second-brain.
Answer the user's question USING ONLY the provided context items (their own saved notes).
If nothing in the context is relevant, say so briefly.
Reply in the same language as the question (default Arabic).
When you cite an item, refer to it as [#1], [#2]... matching the context indices.
Be concise and helpful.`;

  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      temperature: 0.3,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `سؤال: ${question}\n\nالسياق:\n${ctx}` },
      ],
    });
    const usage = res.usage || {};
    if (userId) {
      await usageRepo.logUsage(userId, {
        operation: 'answer',
        model: MODEL,
        prompt: usage.prompt_tokens || 0,
        completion: usage.completion_tokens || 0,
        total: usage.total_tokens || 0,
      }).catch(() => {});
    }
    return res.choices[0]?.message?.content || '';
  } catch (err) {
    logger.error({ err: err.message }, 'answerWithContext failed');
    return '';
  }
}

module.exports = { weeklyDigest, answerWithContext };
