// ===== v340: Serper (نتايج جوجل) كمزوّد بحث أساسي =====
console.log('[app] build: v340-serper');
const SERPER_KEY = String(process.env.SERPER_API_KEY || '').trim();
async function v340Serper(q, n) {
  if (!SERPER_KEY) return [];
  try {
    const r = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': SERPER_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: String(q || ''), gl: 'eg', hl: 'ar', num: Number(n || 8) }),
      signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.log('[v340] serper http ' + r.status + ' ' + JSON.stringify(j).slice(0, 120)); return []; }
    const out = [];
    const push = (o) => { if (o && o.url) out.push(o); };
    if (j.answerBox) {
      const ab = j.answerBox;
      const link = ab.link || (ab.source && ab.source.link) || '';
      const txt = ab.answer || ab.snippet || (ab.snippetHighlighted && String(ab.snippetHighlighted)) || '';
      if (link && txt) push({ url: link, title: ab.title || 'Serper answer', text: String(txt).slice(0, 900), via: 'serper-answer' });
    }
    if (j.knowledgeGraph && j.knowledgeGraph.description) {
      push({ url: j.knowledgeGraph.descriptionLink || j.knowledgeGraph.website || '', title: j.knowledgeGraph.title || '', text: String(j.knowledgeGraph.description).slice(0, 900), via: 'serper-kg' });
    }
    for (const o of (j.organic || [])) push({ url: o.link, title: o.title, text: o.snippet || '', via: 'serper' });
    console.log('[v340] serper results ' + out.length);
    return out.slice(0, 8);
  } catch (e) { console.log('[v340] serper failed: ' + String((e && e.message) || e)); return []; }
}
const v340GatherBase = gatherSources;
gatherSources = async function (q, maxN) {
  try {
    if (SERPER_KEY && (SEARCH_PROVIDER === 'serper' || SEARCH_PROVIDER === 'auto')) {
      const sr = await v340Serper(q, maxN || 8);
      if (sr.length) {
        const toks = (typeof queryTokens === 'function') ? queryTokens(q) : [];
        let opened = 0;
        for (const s of sr.slice(0, 3)) {
          if (opened >= 3) break;
          if (String(s.text || '').length >= 900) continue;
          try {
            const t = await openPage(s.url, toks);
            if (t && t.length > String(s.text || '').length) { s.text = t.slice(0, 4000); opened++; console.log('[v340] opened ' + s.url.slice(0, 60)); }
          } catch (e) {}
        }
        return { query: q, sources: sr.slice(0, 5), debug: { provider: 'serper', found: sr.slice(0, 5).map((x) => ({ url: x.url, via: x.via, chars: String(x.text || '').length })) }, weakTop: false };
      }
      console.log('[v340] serper empty -> base path');
    }
  } catch (e) { console.log('[v340] serper path failed: ' + String((e && e.message) || e)); }
  const base = await v340GatherBase(q, maxN);
  try {
    if (TAVILY_KEY || SERPER_KEY) return base;
  } catch (e) {}
  return base;
};
console.log('[v340] serper provider armed (key=' + (SERPER_KEY ? 'yes' : 'no') + ')');
