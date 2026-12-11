// ===== v339: بحث Bing HTML بدون مفتاح (تحليل بلوكات b_algo) =====
console.log('[app] build: v339-bingsearch');
function v339DecodeUrl(href) {
  let h = String(href || '').replace(/&amp;/g, '&');
  if (h.indexOf('bing.com/ck/a') >= 0) {
    try {
      const q = h.split('?')[1] || '';
      const parts = q.split('&');
      for (const p of parts) {
        if (p.indexOf('u=') === 0) {
          let u = decodeURIComponent(p.slice(2));
          if (u.startsWith('a1')) u = u.slice(2);
          while (u.length % 4) u += '=';
          const dec = Buffer.from(u.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
          if (/^https?:\/\//.test(dec)) return dec;
        }
      }
    } catch (e) {}
    return '';
  }
  return h;
}
v338Bing = async function (q) {
  try {
    const r = await fetch('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=ar&cc=EG&count=10', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'ar,en;q=0.8' },
      signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(14000) : undefined),
    });
    const html = await r.text();
    if (!r.ok) { console.log('[v339] bing http ' + r.status); return []; }
    const blocks = html.split('class="b_algo"').slice(1);
    const out = [];
    for (const b of blocks) {
      if (out.length >= 8) break;
      const m = b.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!m) continue;
      const url = v339DecodeUrl(m[1]);
      if (!url || /bing\.com|microsoft\.com|msn\.com/.test(url)) continue;
      const title = v338Decode(m[2]);
      const sn = b.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      out.push({ url: url, title: title, text: sn ? v338Decode(sn[1]) : '', via: 'bing-html' });
    }
    console.log('[v339] bing results ' + out.length);
    return out;
  } catch (e) { console.log('[v339] bing failed: ' + String((e && e.message) || e)); return []; }
};
v338Ddg = async function (q) { return []; };
console.log('[v339] bing keyless search armed');
