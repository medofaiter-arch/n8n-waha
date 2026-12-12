// ===== v344: إلزام ذكر المصادر في أي رد مبني على بحث =====
console.log('[app] build: v344-forcesources');
const v344Search = new Map();
const v344GatherBase = gatherSources;
gatherSources = async function (q, maxN) {
  const r = await v344GatherBase(q, maxN);
  try {
    const src = (r && r.sources) || [];
    if (src.length) {
      v344Search.set('last', { q: String(q || ''), urls: src.slice(0, 3).map((s) => s.url).filter(Boolean), texts: src.slice(0, 4).map((s) => ({ text: String(s.text || '').slice(0, 6000), host: (String(s.url || '').split('/')[2] || '') })), at: Date.now() });
    }
  } catch (e) {}
  return r;
};
function v344Overlap(a, b) {
  const ta = norm(a).split(' ').filter((w) => w.length > 2);
  const tb = new Set(norm(b).split(' ').filter((w) => w.length > 2));
  if (!ta.length || !tb.size) return 0;
  let n = 0;
  for (const w of ta) if (tb.has(w)) n++;
  return n / ta.length;
}
const v344SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const s = (globalThis.search_ok === 1) ? v344Search.get('last') : null;
    if (s && s.urls.length && Date.now() - s.at < 90000) {
      const q = String((v335LastUser.get(String(chatId || '')) || {}).t || '');
      const same = q && v344Overlap(q, s.q) >= 0.34;
      const hasSources = /المصادر|مصدر/i.test(t);
      if (same && !hasSources && t.length > 25) {
        t = t.replace(/\s+$/, '') + '\n\nالمصادر:\n' + s.urls.slice(0, 2).join('\n');
        console.log('[v344] sources appended (' + s.urls.length + ') chat=' + chatId);
      }
    }
  } catch (e) { console.log('[v344] append failed: ' + String((e && e.message) || e)); }
  return v344SendBase(chatId, t, opts);
};
console.log('[v344] forced sources armed');
