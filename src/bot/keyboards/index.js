'use strict';

const { Markup } = require('telegraf');

function mainMenu() {
  return Markup.keyboard([
    ['🔎 بحث ذكي', '🆕 آخر المحفوظات'],
    ['🏷 التصنيفات', '🏷️ الوسوم'],
    ['📊 إحصائياتي', '📰 الملخص الأسبوعي'],
    ['⚙️ الإعدادات', '👑 الاشتراك'],
  ]).resize();
}

function itemActions(itemId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('📌 تثبيت', `pin:${itemId}`),
      Markup.button.callback('🔗 المرتبط', `rel:${itemId}`),
    ],
    [
      Markup.button.callback('🗄 أرشفة', `arch:${itemId}`),
      Markup.button.callback('🗑 حذف', `del:${itemId}`),
    ],
    [Markup.button.callback('⏰ تذكير', `rem:${itemId}`)],
  ]);
}

function paginationKb(prefix, page, hasNext) {
  const row = [];
  if (page > 0) row.push(Markup.button.callback('⬅️ السابق', `${prefix}:${page - 1}`));
  if (hasNext) row.push(Markup.button.callback('التالي ➡️', `${prefix}:${page + 1}`));
  return Markup.inlineKeyboard([row]);
}

function premiumKb() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('👑 ترقية إلى Premium', 'premium:upgrade')],
    [Markup.button.url('💬 تواصل مع الدعم', 'https://t.me/')],
  ]);
}

function confirmKb(action, id) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ نعم', `${action}:yes:${id}`),
      Markup.button.callback('❌ لا', `${action}:no:${id}`),
    ],
  ]);
}

module.exports = { mainMenu, itemActions, paginationKb, premiumKb, confirmKb };
