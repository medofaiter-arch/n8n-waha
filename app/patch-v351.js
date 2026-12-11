// ===== v351: خزّن مصادر كل رد فيه لينكات (قبل أي تعديل) =====
console.log('[app] build: v351-storesources');
const v351SendBase = send;
send = async function (chatId, text, opts) {
  try {
    const c = String(chatId || '');
    const t = String(text == null ? '' : text);
    const urls = t.match(/https?:\/\/[^\s\u0600-\u06FF]+/g) || [];
    if (c && urls.length) {
      const raw = String((v349Raw.get(c) || {}).t || '');
      await pool.query('insert into reply_sources (chat_id, asked, sources) values ($1,$2,$3)', [c, String(raw).slice(0, 300), JSON.stringify(urls)]).catch(() => {});
      console.log('[v351] stored ' + urls.length + ' sources for ' + c);
    }
  } catch (e) { console.log('[v351] store failed: ' + String((e && e.message) || e)); }
  return v351SendBase(chatId, text, opts);
};
console.log('[v351] reply source storage armed');
