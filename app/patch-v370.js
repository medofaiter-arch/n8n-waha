
// ===== v370: شات محمد نفسه مفتوح دايمًا =====
console.log('[app] build: v370-ownerchat-on');
try {
  const v370On = isChatOn;
  isChatOn = async function (chatId) {
    const c = String(chatId || '');
    try { if (OWN_IDS.has(c)) return true; } catch (e) {}
    return v370On(chatId);
  };
  console.log('[v370] owner chat always on');
} catch (e) { console.log('[v370] wrap failed: ' + String((e && e.message) || e)); }


// ===== v371: فتح الصفحات واستخراج المحتوى الأساسي =====
console.log('[app] build: v371-pagefetch');
function v371Strip(html) {
  let s = String(html || '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<nav[\s\S]*?<\/nav>/gi, ' ').replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  s = s.replace(/<header[\s\S]*?<\/header>/gi, ' ').replace(/<aside[\s\S]*?<\/aside>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#\d+;/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}
try {
  const v371G = gatherSources;
  gatherSources = async function (q, n) {
    const res = await v371G(q, n);
    try {
      const srcs = (res && res.sources) || [];
      let done = 0;
      for (const s of srcs) {
        if (done >= 3) break;
        const u = String((s && s.url) || '');
        if (!u || !/^https?:/i.test(u)) continue;
        if (String((s && s.text) || '').length > 400) continue;
        try {
          const ctl = new AbortController();
          const tm = setTimeout(() => ctl.abort(), 4500);
          const r = await fetch(u, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Lieth/1.0)' } });
          clearTimeout(tm);
          if (!r.ok) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'status ' + r.status).catch(() => {});
            continue;
          }
          const html = await r.text();
          const txt = v371Strip(html).slice(0, 4000);
          s.text = txt;
          done++;
          await audit('search', u.slice(0, 160), 'page_fetch', 'chars=' + txt.length).catch(() => {});
        } catch (e) {
          await audit('search', u.slice(0, 160), 'page_blocked', 'fetch failed').catch(() => {});
        }
      }
      if (done) console.log('[v371] fetched pages: ' + done);
    } catch (e) { console.log('[v371] page fetch failed: ' + String((e && e.message) || e)); }
    return res;
  };
  console.log('[v371] page fetch armed');
} catch (e) { console.log('[v371] wrap failed: ' + String((e && e.message) || e)); }
