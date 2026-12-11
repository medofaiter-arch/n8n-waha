// ===== v349: قرار اللينكات من نص رسالة المستخدم نفسه =====
console.log('[app] build: v349-linkraw');
const v349Raw = new Map();
const v349HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const t = String((p && (p.body || p.text)) || '');
    if (c && t) v349Raw.set(c, { t: t, at: Date.now() });
  } catch (e) {}
  return v349HBase(p);
};
const V349_ASK = /(هات اللينك|هات لينك|هاتلي اللينك|اللينك|لينكات|المصادر|مصادر|المصدر|source)/i;
const v349SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const c = String(chatId || '');
    const raw = String((v349Raw.get(c) || {}).t || '');
    const wants = V349_ASK.test(norm(raw));
    const urls = t.match(/https?:\/\/[^\s\u0600-\u06FF]+/g) || [];
    const isList = /^المصادر \(\d+\):/.test(t.trim());
    if (!wants && urls.length && !isList) {
      const hosts = [];
      for (const u of urls) { const h = String(u.split('/')[2] || '').replace(/^www\./, ''); if (h && hosts.indexOf(h) < 0) hosts.push(h); }
      t = t.replace(/https?:\/\/[^\s\u0600-\u06FF]+/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
      const block = 'المصادر: ' + hosts.slice(0, 6).join(' · ');
      if (/المصادر\s*:/.test(t)) t = t.replace(/المصادر\s*:[\s\S]*$/, block);
      else t = t.replace(/\s+$/, '') + '\n\n' + block;
      await audit(c, urls.length + ' links', 'links_hidden2', 'v349 raw=' + norm(raw).slice(0, 30)).catch(() => {});
    }
  } catch (e) { console.log('[v349] link policy failed: ' + String((e && e.message) || e)); }
  return v349SendBase(chatId, t, opts);
};
console.log('[v349] link policy uses raw inbound text');
