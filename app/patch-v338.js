// ===== v338: بحث ويب بدون أي مفتاح (DuckDuckGo HTML ثم Bing) =====
console.log('[app] build: v338-keylesssearch');
function v338Decode(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function v338StripUrl(href) {
  let h = String(href || '');
  const m = h.match(/[?&]uddg=([^&]+)/);
  if (m) { try { return decodeURIComponent(m[1]); } catch (e) {} }
  if (h.startsWith('//')) h = 'https:' + h;
  if (h.startsWith('/')) return '';
  return h;
}
async function v338Ddg(q) {
  try {
    const r = await fetch('https://html.duckduckgo.com/html/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' },
      body: 'q=' + encodeURIComponent(q) + '&kl=eg-ar',
      signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined),
    });
    const html = await r.text();
    if (!r.ok) { console.log('[v338] ddg http ' + r.status); return []; }
    const out = [];
    const re = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 8) {
      const url = v338StripUrl(m[1]);
      if (!url || url.indexOf('duckduckgo.com') >= 0) continue;
      out.push({ url: url, title: v338Decode(m[2]), text: '', via: 'ddg-html' });
    }
    const sn = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    let i = 0;
    while ((m = sn.exec(html)) && i < out.length) { out[i].text = v338Decode(m[1]); i++; }
    console.log('[v338] ddg results ' + out.length);
    return out;
  } catch (e) { console.log('[v338] ddg failed: ' + String((e && e.message) || e)); return []; }
}
async function v338Bing(q) {
  try {
    const r = await fetch('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=ar&cc=EG', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'ar,en;q=0.8' },
      signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined),
    });
    const html = await r.text();
    if (!r.ok) { console.log('[v338] bing http ' + r.status); return []; }
    const out = [];
    const re = /<h2><a href="(http[^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 8) {
      const url = m[1];
      if (url.indexOf('bing.com') >= 0 || url.indexOf('microsoft.com') >= 0) continue;
      out.push({ url: url, title: v338Decode(m[2]), text: '', via: 'bing-html' });
    }
    const sn = /<p class="b_lineclamp[^"]*">([\s\S]*?)<\/p>/g;
    let i = 0;
    while ((m = sn.exec(html)) && i < out.length) { out[i].text = v338Decode(m[1]); i++; }
    console.log('[v338] bing results ' + out.length);
    return out;
  } catch (e) { console.log('[v338] bing failed: ' + String((e && e.message) || e)); return []; }
}
async function v338Keyless(q, n) {
  const want = Number(n || 5);
  let res = await v338Ddg(q);
  if (res.length < 2) { const b = await v338Bing(q); if (b.length > res.length) res = b; }
  if (!res.length) { console.log('[v338] no keyless results for: ' + String(q).slice(0, 60)); return []; }
  res = res.slice(0, want);
  const toks = (typeof queryTokens === 'function') ? queryTokens(q) : [];
  let opened = 0;
  for (const s of res) {
    if (opened >= 3) break;
    if (String(s.text || '').length >= 900) continue;
    try {
      const t = await openPage(s.url, toks);
      if (t && t.length > String(s.text || '').length) { s.text = t.slice(0, 4000); opened++; console.log('[v338] opened ' + s.url.slice(0, 60) + ' (' + t.length + ')'); }
    } catch (e) {}
  }
  return res;
}
const v338GatherBase = gatherSources;
gatherSources = async function (q, maxN) {
  const base = await v338GatherBase(q, maxN);
  try {
    if (TAVILY_KEY) return base;
    const extra = await v338Keyless(q, maxN || 5);
    if (!extra.length) return base;
    const have = new Set(((base && base.sources) || []).map((s) => s.url));
    const add = extra.filter((s) => !have.has(s.url));
    const merged = add.concat((base && base.sources) || []).slice(0, 5);
    if (base && base.debug) { base.debug.keyless = add.map((x) => ({ url: x.url, via: x.via, chars: String(x.text || '').length })); }
    return { query: (base && base.query) || q, sources: merged, debug: base && base.debug, weakTop: !!(base && base.weakTop) };
  } catch (e) { console.log('[v338] merge failed: ' + String((e && e.message) || e)); return base; }
};
try {
  server.prependListener('request', async (req, res) => {
    if (!req.url || req.url.indexOf('/admin/keyless') !== 0) return;
    const u = new URL(req.url, 'http://x');
    if (u.pathname !== '/admin/keyless') return;
    const tok = String(process.env.ADMIN_TOKEN || '');
    if (tok && String(req.headers.authorization || '') !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
    const q = String(u.searchParams.get('q') || '');
    const out = await v338Keyless(q, 5);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ q, count: out.length, rows: out.map((x) => ({ url: x.url, title: x.title, via: x.via, chars: String(x.text || '').length, head: String(x.text || '').slice(0, 160) })) }));
  });
  console.log('[v338] /admin/keyless armed (prependListener)');
} catch (e) { console.log('[v338] endpoint failed: ' + String((e && e.message) || e)); }
console.log('[v338] keyless search armed');
