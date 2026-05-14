'use strict';

const dayjs = require('dayjs');

const KIND_EMOJI = {
  idea: '💡',
  note: '📝',
  task: '✅',
  link: '🔗',
  quote: '💬',
  project: '🚀',
  photo: '🖼',
  document: '📄',
  voice: '🎙',
  video: '🎬',
  audio: '🎵',
};

function kindLabel(kind) {
  const map = {
    idea: 'فكرة', note: 'ملاحظة', task: 'مهمة', link: 'رابط',
    quote: 'اقتباس', project: 'مشروع', photo: 'صورة',
    document: 'ملف', voice: 'صوت', video: 'فيديو', audio: 'تسجيل',
  };
  return map[kind] || kind;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function welcome(name) {
  return (
    `👋 أهلاً <b>${escapeHtml(name || 'صديقي')}</b> في <b>MindVault</b>\n\n` +
    `🧠 أنا <b>عقلك الثاني</b>: أرسل لي أي شيء —\n` +
    `أفكار، ملاحظات، روابط، صور، PDF، تسجيلات صوتية، فيديوهات…\n\n` +
    `سأقوم تلقائياً بـ:\n` +
    `• 🏷 تصنيف المحتوى\n` +
    `• 🔗 ربطه بأشياء حفظتها سابقاً\n` +
    `• 🔎 جعله قابلاً للبحث بالمعنى وليس فقط بالكلمات\n\n` +
    `💡 جرّب: أرسل لي فكرة الآن، أو اضغط <b>/help</b> للأوامر.`
  );
}

function help() {
  return (
    `<b>📖 أوامر MindVault</b>\n\n` +
    `/start — البداية\n` +
    `/help — هذه القائمة\n` +
    `/search <code>سؤال</code> — بحث ذكي بالمعنى\n` +
    `/list — أحدث محفوظاتك\n` +
    `/categories — التصنيفات\n` +
    `/tags — الوسوم\n` +
    `/digest — ملخص أسبوعي الآن\n` +
    `/stats — إحصائياتك\n` +
    `/premium — ترقية الاشتراك\n` +
    `/settings — الإعدادات\n` +
    `/export — تصدير بياناتك (JSON)\n\n` +
    `💬 <i>أو فقط أرسل أي رسالة/ملف وسأحفظها بذكاء.</i>`
  );
}

function itemPreview(item, idx = null) {
  const emo = KIND_EMOJI[item.kind] || '📌';
  const tag = `<i>${kindLabel(item.kind)}</i>`;
  const title = item.title ? `<b>${escapeHtml(item.title)}</b>\n` : '';
  const body =
    item.summary?.slice(0, 220) ||
    item.content?.slice(0, 220) ||
    item.transcript?.slice(0, 220) ||
    item.url || item.file_name || '';
  const date = dayjs(item.created_at).format('YYYY-MM-DD HH:mm');
  const score = item.score != null ? ` · <code>${(item.score * 100).toFixed(0)}%</code>` : '';
  const head = idx != null ? `<b>#${idx}</b> ${emo} ${tag}${score}\n` : `${emo} ${tag}${score}\n`;
  return `${head}${title}${escapeHtml(body)}\n<code>id:${item.id}</code> · ${date}`;
}

function itemFull(item, tags = [], related = []) {
  const emo = KIND_EMOJI[item.kind] || '📌';
  const lines = [
    `${emo} <b>${kindLabel(item.kind)}</b> · <code>id:${item.id}</code>`,
    item.title ? `\n<b>${escapeHtml(item.title)}</b>` : '',
    item.summary ? `\n${escapeHtml(item.summary)}` : '',
    item.content && item.content !== item.summary ? `\n\n${escapeHtml(item.content.slice(0, 1500))}` : '',
    item.url ? `\n🔗 ${escapeHtml(item.url)}` : '',
    item.transcript ? `\n🎙 <i>${escapeHtml(item.transcript.slice(0, 600))}</i>` : '',
    tags.length ? `\n\n🏷 ${tags.map((t) => '#' + escapeHtml(t.name)).join(' ')}` : '',
    related.length
      ? `\n\n🔗 <b>مرتبط:</b>\n` +
        related.map((r) => `• ${KIND_EMOJI[r.kind] || '📌'} ${escapeHtml(r.title || (r.content || '').slice(0, 60))} <code>id:${r.id}</code>`).join('\n')
      : '',
    `\n\n<i>${dayjs(item.created_at).format('YYYY-MM-DD HH:mm')}</i>`,
  ];
  return lines.filter(Boolean).join('');
}

function savedConfirmation(item) {
  const emo = KIND_EMOJI[item.kind] || '📌';
  return (
    `✅ <b>تم الحفظ</b>\n` +
    `${emo} ${kindLabel(item.kind)}` +
    (item.title ? ` — <b>${escapeHtml(item.title)}</b>` : '') +
    (item.summary ? `\n<i>${escapeHtml(item.summary)}</i>` : '') +
    `\n<code>id:${item.id}</code>`
  );
}

module.exports = {
  KIND_EMOJI,
  kindLabel,
  escapeHtml,
  welcome,
  help,
  itemPreview,
  itemFull,
  savedConfirmation,
};
