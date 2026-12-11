// ===== v348: شيل اللينكات من الرد العادي (بغض النظر عن مسار التوليد) =====
console.log('[app] build: v348-nolinks');
function v348Host(u) {
  try {
    const h = String(u || '').split('/')[2] || '';
    return h.replace(/^www\./, '');
  } catch (e) { return ''; }
}
const v348SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const q = String((v335LastUser.get(String(chatId || '')) || {}).t || '');
    const wantsLinks = V346_WANT.test(q);
    const urls = t.match(/https?:\/\/[^\s\u0600-\u06FF]+/g) || [];
    const isList0 = /^المصادر \(\d+\):/.test(t.trim());
    if (!wantsLinks && urls.length && !isList0) {
      const hosts = [];
      for (const u of urls) { const h = v348Host(u); if (h && hosts.indexOf(h) < 0) hosts.push(h); }
      t = t.replace(/https?:\/\/[^\s\u0600-\u06FF]+/g, '');
      t = t.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
      const block = 'المصادر: ' + hosts.slice(0, 6).join(' · ');
      if (/المصادر\s*:/.test(t)) t = t.replace(/المصادر\s*:[\s\S]*$/, block);
      else t = t.replace(/\s+$/, '') + '\n\n' + block;
      await audit(chatId, String(urls.length) + ' links', 'links_hidden', 'v348 domains=' + hosts.slice(0, 3).join(',')).catch(() => {});
    } else if (wantsLinks && urls.length) {
      await audit(chatId, String(urls.length) + ' links', 'links_shown', 'v348 user asked').catch(() => {});
    }
  } catch (e) { console.log('[v348] link policy failed: ' + String((e && e.message) || e)); }
  return v348SendBase(chatId, t, opts);
};
console.log('[v348] no-links policy armed (path independent)');
