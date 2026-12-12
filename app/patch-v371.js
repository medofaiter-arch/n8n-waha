// ===== v371-safe: فتح الصفحات عبر publicFetch بدل fetch عادي =====
// بيحل نفس اللي v371 بيعمله، بس من غير SSRF ومن غير OOM.
// الفرق: publicFetch بيتحقق من الـIP (isPublicIPv4) في كل قفزة، بيمنع المنافذ والمستخدم/كلمة السر،
// بيرفض redirect لبروتوكول أقل أمانًا، وبيعمل سقف ٢ ميجا افتراضيًا.
console.log('[app] build: v371-safe-pagefetch');

function v371Strip(html) {
  let s = String(html || '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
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
        if (/(facebook|instagram|tiktok|twitter|x\.com|pinterest|youtube|youtu\.be)/i.test(u)) { await audit('search', u.slice(0, 160), 'page_blocked', 'social host skipped').catch(() => {}); continue; }
        if (String((s && s.text) || '').length > 400) continue;
        try {
          const r = await publicFetch(u, { timeout: 6000, maxBytes: 2 * 1024 * 1024 });
          if (!r.ok) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'status ' + r.status).catch(() => {});
            continue;
          }
          const ctype = String((r.headers && (typeof r.headers.get === 'function' ? (r.headers.get('content-type') || '') : (r.headers['content-type'] || r.headers['Content-Type'] || ''))) || '');
          if (ctype && !/text\/html|text\/plain|application\/xhtml/i.test(ctype)) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'content-type ' + ctype.slice(0, 40)).catch(() => {});
            continue;
          }
          const html = await r.text();
          const txt = v371Strip(html).slice(0, 4000);
          if (txt.length < 80) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'too little text ' + txt.length).catch(() => {});
            continue;
          }
          s.text = txt;
          done++;
          await audit('search', u.slice(0, 160), 'page_fetch', 'chars=' + txt.length).catch(() => {});
        } catch (e) {
          await audit('search', u.slice(0, 160), 'page_blocked', 'fetch refused: ' + String((e && e.message) || e).slice(0, 60)).catch(() => {});
        }
      }
      if (done) console.log('[v371s] fetched pages: ' + done);
    } catch (e) { console.log('[v371s] page fetch failed: ' + String((e && e.message) || e)); }
    return res;
  };
  console.log('[v371s] page fetch armed (publicFetch, 2MB cap, 6s timeout)');
} catch (e) { console.log('[v371s] wrap failed: ' + String((e && e.message) || e)); }
