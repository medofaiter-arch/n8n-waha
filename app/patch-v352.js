// ===== v352: خلي v350 يسجّل نص الرسالة قبل ما يبعت (عشان اللينكات ماتتقصّش) =====
console.log('[app] build: v352-rawfix');
const v352SendBase = send;
send = async function (chatId, text, opts) {
  try {
    const c = String(chatId || '');
    const t = String(text == null ? '' : text);
    if (c && /^المصادر \(\d+\):/.test(t.trim())) {
      const urls = t.match(/https?:\/\/[^\s\u0600-\u06FF]+/g) || [];
      if (!urls.length) {
        const r = await pool.query('select sources from reply_sources where chat_id=$1 order by id desc limit 1', [c]);
        let list = [];
        try { list = JSON.parse((r.rows[0] && r.rows[0].sources) || '[]'); } catch (e) { list = []; }
        if (list.length) {
          const body = 'المصادر (' + list.length + '):\n' + list.map((u) => '• ' + u).join('\n');
          console.log('[v352] rebuilt source list ' + list.length);
          return v352SendBase(chatId, body, opts);
        }
      }
    }
  } catch (e) { console.log('[v352] rebuild failed: ' + String((e && e.message) || e)); }
  return v352SendBase(chatId, text, opts);
};
console.log('[v352] source list rebuild armed');
