// ===== v350: «هات اللينك» يرجّع كل المصادر المخزنة بدون موديل =====
console.log('[app] build: v350-asklinks');
const v350HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const n = norm(raw);
    if (c && n && /^(هات اللينك|هات لينك|هاتلي اللينك|اللينك|لينكات|المصادر|مصادر|المصدر)\s*$/.test(n)) {
      const r = await pool.query('select sources from reply_sources where chat_id=$1 order by id desc limit 1', [c]);
      let urls = [];
      try { urls = JSON.parse((r.rows[0] && r.rows[0].sources) || '[]'); } catch (e) { urls = []; }
      if (urls.length) {
        const body = 'المصادر (' + urls.length + '):\n' + urls.map((u) => '• ' + u).join('\n');
        await audit(c, String(urls.length) + ' links', 'links_listed', 'v350 direct from reply_sources');
        await send(c, body, { fast: true });
        console.log('[v350] listed ' + urls.length + ' sources directly');
        return;
      }
      await send(c, 'معنديش مصادر محفوظة للسؤال اللي فات.', { fast: true });
      return;
    }
  } catch (e) { console.log('[v350] ask-links failed: ' + String((e && e.message) || e)); }
  return v350HBase(p);
};
console.log('[v350] ask-for-links handler armed');
