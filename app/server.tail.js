      if (r.ok) {
        const j = await r.json();
        list = (j.results || []).map((x) => ({ title: String(x.title || ''), url: String(x.url || ''), when: String(x.published_date || x.published || ''), src: String((x.url || '').replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '')), text: String(x.raw_content || x.content || '').slice(0, 5000) })).filter((x) => x.url);
      } else console.log('[news] tavily http ' + r.status);
    } catch (e) { console.log('[news] tavily failed: ' + e.message); }
  }
  if (!list.length) {
    const xml = await fetchText('https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ar&gl=EG&ceid=EG:ar', 12000);
    if (xml) {
      const items = xml.split('<item>').slice(1, 9);
      list = items.map((it) => {
        const g = (re) => { const m = it.match(re); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
        const t = g(/<title>([\s\S]*?)<\/title>/);
        const l = g(/<link>([\s\S]*?)<\/link>/);
        const pd = g(/<pubDate>([\s\S]*?)<\/pubDate>/);
        const src = g(/<source[^>]*>([\s\S]*?)<\/source>/);
        return { title: t, url: l, when: pd, src: src || 'Google News', text: '' };
      }).filter((x) => x.title && x.url);
    }
  }
  if (!list.length) { console.log('[news] no results'); return null; }
  const NEWS_JUNK = /(youtube\.com|youtu\.be|facebook\.com|instagram\.com|tiktok\.com|pinterest\.|quora\.com|threads\.net|x\.com)/i;
  const NEWS_SEC = /\/(?:category|categories|section|sections|tag|tags)\//i;
  list = list.filter((x) => !NEWS_JUNK.test(x.url) && !NEWS_SEC.test(x.url));
  const uSeen = new Set();
  list = list.filter((x) => { if (uSeen.has(x.url)) return false; uSeen.add(x.url); return true; });
  if (list.length < 3) { console.log('[news] too few clean news items (' + list.length + ') -> general deep search'); return null; }
  const newsScore = (x) => Math.round(tierOf(x.url).score * 0.35 + recencyScore(x.when) * 0.65);
  list = list.map((x) => Object.assign({}, x, { tier: tierOf(x.url).tier, weak: tierOf(x.url).weak, score: newsScore(x) }));
  list.sort((a, b) => b.score - a.score);
  console.log('[news] ranked: ' + list.slice(0, 6).map((x) => x.src + '=' + x.score + (x.weak ? '(weak)' : '')).join(', '));
  const now = cairoStamp(Date.now());
  let top = list.slice(0, 5);
  for (const it of top) { if (!String(it.text || '').trim() || String(it.text).length < 400) { const body = await openPage(it.url, contentWords(text)); if (body && body.length > String(it.text || '').length) it.text = body; } }
  const withText = top.filter((x) => String(x.text || '').length > 200);
  const newsAsk = 'Ø¥ÙÙ Ø¢Ø®Ø± Ø§ÙØªØ·ÙØ±Ø§Øª ÙØ§ÙØ£Ø±ÙØ§Ù Ø§ÙÙÙ ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø¯Ù Ø¨Ø®ØµÙØµ: ' + text + 'Ø ÙØ®ÙØµ Ø§ÙØªÙØ§ØµÙÙ Ø§ÙÙÙ ÙÙ ÙÙ ÙØµØ¯Ø± ÙØ§Ø°ÙØ± ØªØ§Ø±ÙØ® ÙÙ ÙØ§Ø­Ø¯. ÙÙ ÙØµØ¯Ø± ÙØ­ØªÙØ§Ù ÙØ¯ÙÙ ÙØ´ Ø¹Ù Ø§ÙØ£Ø®Ø¨Ø§Ø± Ø§ÙØ­Ø§ÙÙØ© Ø§ØªØ¬Ø§ÙÙÙ ÙÙØªØ³ØªØ´ÙØ¯Ø´ Ø¨ÙÙ.';
  const ans = withText.length ? await composeFromSource(newsAsk, withText, 'news') : null;
  const srcLines = await shortSources(top);
  await audit('news', text.slice(0, 200), 'news', 'news results ' + list.length + ', with content ' + withText.length);
  if (withText.length && cid) { try { const fresh = await notesFromSources(text, withText); if (fresh) await saveNotes(cid, text, fresh, top); } catch (e) { console.log('[news] notes save failed: ' + e.message); } }
  if (!ans) return 'Ø¢Ø®Ø± Ø§ÙØ£Ø®Ø¨Ø§Ø± Ø¹Ù Â«' + String(text).slice(0, 60) + 'Â» (ÙØ±ØªØ¨Ø© ÙÙ Ø§ÙØ£Ø­Ø¯Ø«):\n' + srcLines + '\nØ§ÙÙØµØ§Ø¯Ø±: Tavily news + Google News RSS â ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
  return ans + '\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + srcLines + '\n(ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©)';
}
async function translateQuery(q, mode) {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: (mode === 'web' ? 'Ø­ÙÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¯Ù ÙÙÙÙØ§Øª ÙÙØªØ§Ø­ÙØ© Ø¥ÙØ¬ÙÙØ²ÙØ© ÙÙØ§Ø³Ø¨Ø© ÙÙØ¨Ø­Ø« Ø¹ÙÙ Ø§ÙÙØªØ Ø³Ø·Ø± ÙØ§Ø­Ø¯ Ø¨Ø³Ø ÙÙ ØºÙØ± Ø´Ø±Ø­:\n' : 'Ø­ÙÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¯Ù ÙÙÙÙØ§Øª ÙÙØªØ§Ø­ÙØ© Ø¥ÙØ¬ÙÙØ²ÙØ© ÙÙØ¨Ø­Ø« Ø§ÙØ£ÙØ§Ø¯ÙÙÙØ Ø³Ø·Ø± ÙØ§Ø­Ø¯ Ø¨Ø³Ø ÙÙ ØºÙØ± Ø´Ø±Ø­:\n') + q }] }], generationConfig: { maxOutputTokens: 60, temperature: 0 } }) });
    const j = await r.json();
    const out = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map((x) => x.text).filter(Boolean).join(' ').trim();
    return out || q;
  } catch (e) { return q; }
}
function openAlexAbstract(inv) {
  if (!inv) return '';
  const pos = [];
  for (const w of Object.keys(inv)) for (const i of inv[w]) pos[i] = w;
  return pos.filter(Boolean).join(' ').slice(0, 400);
}
async function researchReply(text) {
  let q = String(text);
  if (/[\u0600-\u06FF]/.test(q)) q = await translateQuery(q);
  console.log('[research] english query: ' + q);
  const out = [];
  const oa = await fetchJson('https://api.openalex.org/works?search=' + encodeURIComponent(q) + '&per-page=5', 12000);
  for (const w of (oa && oa.results) || []) {
    const authors = (w.authorships || []).slice(0, 3).map((a) => a.author && a.author.display_name).filter(Boolean).join('Ø ');
    const url = (w.primary_location && w.primary_location.landing_page_url) || w.doi || ('https://openalex.org/' + String(w.id || '').split('/').pop());
    const abs = openAlexAbstract(w.abstract_inverted_index);
    out.push({ title: String(w.title || '').slice(0, 160), year: w.publication_year || '', authors: authors, url: url, abs: abs });
  }
  if (out.length < 3) {
    const xml = await fetchText('https://export.arxiv.org/api/query?search_query=all:%22' + encodeURIComponent(q) + '%22&max_results=5&sortBy=submittedDate&sortOrder=descending', 12000);
    if (xml) {
      for (const it of xml.split('<entry>').slice(1, 6)) {
        const g = (re) => { const m = it.match(re); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; };
        const title = g(/<title>([\s\S]*?)<\/title>/);
        const id = g(/<id>([\s\S]*?)<\/id>/);
        const pub = g(/<published>([\s\S]*?)<\/published>/);
        const names = [...it.matchAll(/<name>([\s\S]*?)<\/name>/g)].slice(0, 3).map((m) => m[1].trim()).join('Ø ');
        const summary = g(/<summary>([\s\S]*?)<\/summary>/).slice(0, 300);
        if (title && id) out.push({ title: title, year: (pub || '').slice(0, 4), authors: names, url: id, abs: summary });
      }
    }
  }
  if (!out.length) { console.log('[research] no results'); return null; }
  const now = cairoStamp(Date.now());
  const lines = out.slice(0, 5).map((x, i) => (i + 1) + ') ' + x.title + '\n   ' + (x.year ? x.year : '') + (x.authors ? ' â ' + x.authors : '') + '\n   ' + x.url + (x.abs ? '\n   ' + x.abs.slice(0, 220) + 'â¦' : ''));
  await audit('research', text.slice(0, 200), 'research', 'papers ' + out.length + ' q=' + q.slice(0, 60));
  return 'Ø£Ø¨Ø­Ø§Ø« Ø¹Ù Â«' + String(text).slice(0, 60) + 'Â» (Ø¨Ø­Ø« Ø¨Ø§ÙØ¥ÙØ¬ÙÙØ²Ù: ' + q.slice(0, 60) + '):\n' + lines.join('\n') + '\nØ§ÙÙØµØ§Ø¯Ø±: OpenAlex + arXiv â ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
}

// ===== Ø¨ÙØ§ÙØ§Øª ÙØ¨Ø§Ø´Ø±Ø©: ØµÙØ§Ø© / ØªØ§Ø±ÙØ® ÙØ¬Ø±Ù / Ø·ÙØ³ =====
const CITY_EN = { 'Ø§ÙÙØ§ÙØ±Ù': 'Cairo', 'Ø§ÙÙØ§ÙØ±Ø©': 'Cairo', 'Ø§ÙÙÙØµÙØ±Ù': 'Mansoura', 'Ø§ÙÙÙØµÙØ±Ø©': 'Mansoura', 'Ø§ÙØ§Ø³ÙÙØ¯Ø±ÙÙ': 'Alexandria', 'Ø§ÙØ§Ø³ÙÙØ¯Ø±ÙØ©': 'Alexandria', 'Ø·ÙØ·Ø§': 'Tanta', 'Ø§ÙÙÙÙØ§': 'Minya', 'Ø§Ø³ÙÙØ·': 'Asyut', 'Ø§Ø³ÙØ§Ù': 'Aswan', 'Ø§ÙØ§ÙØµØ±': 'Luxor', 'Ø§ÙØ¬ÙØ²Ù': 'Giza', 'Ø¨ÙØ±Ø³Ø¹ÙØ¯': 'Port Said', 'Ø§ÙØ³ÙÙØ³': 'Suez', 'Ø¯ÙÙØ§Ø·': 'Damietta', 'Ø§ÙØ²ÙØ§Ø²ÙÙ': 'Zagazig', 'Ø¨ÙÙØ§': 'Banha', 'Ø´Ø¨ÙÙ': 'Shebin el-Kom', 'Ø§ÙÙØ­ÙÙ': 'Mahalla', 'ÙÙØ± Ø§ÙØ´ÙØ®': 'Kafr el-Sheikh', 'Ø§ÙØ§Ø³ÙØ§Ø¹ÙÙÙÙ': 'Ismailia', 'Ø§ÙØ¹Ø±ÙØ´': 'Arish', 'ÙØ±Ø³Ù ÙØ·Ø±ÙØ­': 'Marsa Matruh' };
const CITY_COORDS = { 'Mansoura': [31.0364, 31.3807], 'Cairo': [30.0444, 31.2357] };
const CITY_AR = { 'Mansoura': 'Ø§ÙÙÙØµÙØ±Ø©', 'Cairo': 'Ø§ÙÙØ§ÙØ±Ø©', 'Alexandria': 'Ø§ÙØ¥Ø³ÙÙØ¯Ø±ÙØ©', 'Tanta': 'Ø·ÙØ·Ø§', 'Minya': 'Ø§ÙÙÙÙØ§', 'Asyut': 'Ø£Ø³ÙÙØ·', 'Aswan': 'Ø£Ø³ÙØ§Ù', 'Luxor': 'Ø§ÙØ£ÙØµØ±', 'Giza': 'Ø§ÙØ¬ÙØ²Ø©', 'Port Said': 'Ø¨ÙØ±Ø³Ø¹ÙØ¯', 'Suez': 'Ø§ÙØ³ÙÙØ³', 'Damietta': 'Ø¯ÙÙØ§Ø·', 'Zagazig': 'Ø§ÙØ²ÙØ§Ø²ÙÙ', 'Banha': 'Ø¨ÙÙØ§', 'Shebin el-Kom': 'Ø´Ø¨ÙÙ Ø§ÙÙÙÙ', 'Mahalla': 'Ø§ÙÙØ­ÙØ©', 'Kafr el-Sheikh': 'ÙÙØ± Ø§ÙØ´ÙØ®', 'Ismailia': 'Ø§ÙØ¥Ø³ÙØ§Ø¹ÙÙÙØ©', 'Arish': 'Ø§ÙØ¹Ø±ÙØ´', 'Marsa Matruh': 'ÙØ±Ø³Ù ÙØ·Ø±ÙØ­' };
function cityAr(c) { return CITY_AR[c.en] || c.ar || c.en; }
function stripTashkeel(x) { return String(x || '').replace(/[\u064B-\u0652\u0670]/g, ''); }
function cityFrom(text) {
  const n = norm(text);
  const bare = (x) => String(x || '').replace(/^Ø§Ù/, '');
  const knownEn = (cand) => {
    const cb = bare(cand);
    for (const k of Object.keys(CITY_EN)) { if (cand === k || cb === bare(k)) return CITY_EN[k]; }
    return null;
  };
  // v225: Â«ÙØ£ ÙØµØ¯Ù Ø£Ø³ÙØ§ÙÂ» â Ø§ÙØªØµØ­ÙØ­ Ø¨ÙÙØ³Ø¨ Ø¹ÙÙ Ø§ÙÙØ¯ÙÙØ© Ø§ÙÙÙ ÙØ¨ÙÙ
  const corr = n.match(/ÙØµØ¯Ù\s+([\u0621-\u064A]{3,})/);
  if (corr && corr[1]) {
    const c2 = corr[1].trim();
    const e2 = knownEn(c2);
    if (e2) return { ar: c2, en: e2, named: true };
    if (/^(ÙØµØ±|Ø¨ÙØ¯Ù|ÙÙØ§)$/.test(c2)) return { ar: 'Ø§ÙÙØ§ÙØ±Ø©', en: 'Cairo', named: false };
    return { ar: c2, en: null, named: true };
  }
  const m = n.match(/(?:ÙÙ|Ø¨|ÙÙ)\s+([\u0621-\u064A]{3,})(?:\s+([\u0621-\u064A]{3,}))?/);
  if (m && m[1]) {
    const one = m[1].trim();
    const two = m[2] ? (one + ' ' + m[2].trim()) : '';
    const e2w = two ? knownEn(two) : null;
    if (e2w) return { ar: two, en: e2w, named: true };
    const e1w = knownEn(one);
    if (e1w) return { ar: one, en: e1w, named: true };
    // v225: ÙÙÙØ§Øª ÙØ´ Ø£ÙØ§ÙÙ â Â«ÙÙ ÙØµØ± ÙØ§ÙØªØ§ÙÙÂ» ÙÙØ§ÙØªØ´ ÙØ¯ÙÙØ©
    if (/^(ÙØµØ±|Ø¨ÙØ¯Ù|ÙÙØ§|ÙÙØ§ÙÙ)$/.test(one)) return { ar: 'Ø§ÙÙØ§ÙØ±Ø©', en: 'Cairo', named: false };
    if (/^(Ø§ÙØ·ÙØ³|Ø§ÙØ¬Ù|Ø§ÙØ­Ø±Ø§Ø±Ù|Ø¯Ø±Ø¬Ù|Ø³Ø¹Ø±|Ø§ÙØ¯ÙÙØ§Ø±|Ø§ÙÙÙÙ|Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø¨ÙØ±Ù|Ø¨ÙØ±Ù|Ø¨Ø¹Ø¯|Ø§ÙØµÙØ§Ø©|ÙÙØ§Ø¹ÙØ¯|Ø§ÙØªÙÙØ¹Ø§Øª|Ø§ÙØ§Ø³Ø¨ÙØ¹)$/.test(one)) return null;
    // v208: Ø§Ø³Ù ÙÙØ§Ù Ø§ØªÙØ§Ù ÙÙØ´ ÙÙ Ø§ÙÙØ§ÙÙØ© â Ø¨ÙÙÙÙÙØ§ ØµØ±ÙØ­ Ø¨Ø¯Ù ÙØ§ ÙØ±Ø¯ Ø¹ÙÙ Ø§ÙÙÙØµÙØ±Ø©
    return { ar: one, en: null, named: true };
  }
  return { ar: 'Ø§ÙÙÙØµÙØ±Ø©', en: 'Mansoura', named: false };
}
function looksLikePrayerQ(t) { const n = norm(t); const names = /(Ø§ÙÙØ¬Ø±|Ø§ÙØ¸ÙØ±|Ø§ÙØ¹ØµØ±|Ø§ÙÙØºØ±Ø¨|Ø§ÙØ¹Ø´Ø§Ø¡)/.test(n); const intent = /(ØµÙØ§Ù|ÙÙØ§Ø¹ÙØ¯|ÙÙØ§ÙÙØª|ÙÙØª|Ø§ÙØªÙ|Ø§ÙØªÙ|Ø§Ø°Ø§Ù)/.test(n); return ((intent && names) || /(ÙÙØ§Ø¹ÙØ¯ Ø§ÙØµÙØ§Ù|ÙÙØ§ÙÙØª Ø§ÙØµÙØ§Ù|ÙÙØª Ø§ÙØµÙØ§Ù|Ø§ÙØ§Ø°Ø§Ù)/.test(n)) && !/(ØµÙØ§Ù.*(ÙÙ Ø±ÙØ¹Ù|Ø§Ø²Ø§Ù))/.test(n); }
function looksLikeHijriQ(t) { const n = norm(t); return /(ÙØ¬Ø±Ù|ÙØ¬Ø±ÙÙ|Ø§ÙØªØ§Ø±ÙØ® Ø§ÙÙØ¬Ø±Ù|Ø±ÙØ¶Ø§Ù|Ø¹ÙØ¯ Ø§ÙÙØ·Ø±|Ø¹ÙØ¯ Ø§ÙØ§Ø¶Ø­Ù|Ø§ÙØ¹ÙØ¯|Ø§ÙØ´ÙØ± Ø§ÙÙØ¬Ø±Ù)/.test(n); }
function looksLikeTodayQ(t) { const n = norm(t); return /(Ø§ÙÙÙØ§Ø±Ø¯Ù ÙØ§Ù|ÙØ§Ù Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø§ÙÙØ§Ø±Ø¯Ù ÙØ§Ù|ØªØ§Ø±ÙØ® Ø§ÙÙÙÙ|ÙÙÙ Ø§ÙÙ|Ø§ÙÙ Ø§ÙÙÙÙ|Ø§ÙÙÙÙ Ø§ÙÙ|Ø§Ø­ÙØ§ ÙÙ Ø´ÙØ±|Ø´ÙØ± Ø§ÙÙ|Ø§ÙØ´ÙØ± ÙØ§Ù|ÙØ§Ù Ø§ÙØªØ§Ø±ÙØ®|ØªØ§Ø±ÙØ® Ø§ÙÙÙØ§Ø±Ø¯Ù|ØªØ§Ø±ÙØ® Ø¨ÙØ±Ù|ØªØ§Ø±ÙØ® Ø¨ÙØ±Ù|Ø¨ÙØ±Ù ÙØ§Ù|ÙØ§Ù Ø¨ÙØ±Ù|ØªØ§Ø±ÙØ® Ø§ÙØ¨Ø§Ø±Ø­|Ø§ÙØ¨Ø§Ø±Ø­ ÙØ§Ù|ÙØ§Ù Ø§ÙØ¨Ø§Ø±Ø­|Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù ÙØ§Ù|ØªØ§Ø±ÙØ® Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù)/.test(n); }
const DATE_MONTHS = [['ÙÙØ§ÙØ±',1],['ÙØ¨Ø±Ø§ÙØ±',2],['ÙØ§Ø±Ø³',3],['Ø§Ø¨Ø±ÙÙ',4],['Ø¥Ø¨Ø±ÙÙ',4],['ÙØ§ÙÙ',5],['ÙÙÙÙÙ',6],['ÙÙÙÙÙ',7],['Ø§ØºØ³Ø·Ø³',8],['Ø£ØºØ³Ø·Ø³',8],['Ø³Ø¨ØªÙØ¨Ø±',9],['Ø§ÙØªÙØ¨Ø±',10],['Ø£ÙØªÙØ¨Ø±',10],['ÙÙÙÙØ¨Ø±',11],['Ø¯ÙØ³ÙØ¨Ø±',12]];
// v208: ØªØ§Ø±ÙØ® ÙÙØªÙØ¨ ØµØ±ÙØ­ â Ø¨ÙØ­Ø³Ø¨ÙØ ÙØ´ Ø¨ÙØ±Ø¯ Ø¨ØªØ§Ø±ÙØ® Ø§ÙÙÙØ§Ø±Ø¯Ù
function explicitDateIn(t) {
  const s = String(t || '');
  let m = s.match(/(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{4})/);
  if (m) { const d = +m[1], mo = +m[2], y = +m[3]; if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) return { d: d, mo: mo, y: y }; }
  const n = norm(s);
  const ym = n.match(/(20\d{2})/);
  if (!ym) return null;
  for (const pair of DATE_MONTHS) {
    const mm = n.match(new RegExp('(\\d{1,2})\\s*' + norm(pair[0])));
    if (mm) { const d = +mm[1]; if (d >= 1 && d <= 31) return { d: d, mo: pair[1], y: +ym[1] }; }
  }
  return null;
}
async function explicitDateReply(text, cid) {
  const x = explicitDateIn(text);
  if (!x) return null;
  const dt = new Date(Date.UTC(x.y, x.mo - 1, x.d));
  if (dt.getUTCMonth() !== x.mo - 1 || dt.getUTCDate() !== x.d) return 'Ø§ÙØªØ§Ø±ÙØ® Ø¯Ù ÙØ´ ÙÙØ¬ÙØ¯ ÙÙ Ø§ÙØªÙÙÙÙ. Ø±Ø§Ø¬Ø¹ Ø§ÙÙÙÙ ÙØ§ÙØ´ÙØ±.';
  const weekday = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', weekday: 'long' }).format(dt);
  const dmy = String(x.d).padStart(2, '0') + '-' + String(x.mo).padStart(2, '0') + '-' + x.y;
  const j = await fetchJson('https://api.aladhan.com/v1/gToH?date=' + dmy, 10000);
  const h = j && j.data && j.data.hijri;
  let out = dmy + ' ÙÙØ§ÙÙ ' + weekday + '.';
  if (h) out += '\nØ¨Ø§ÙÙØ¬Ø±Ù: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' ÙÙ.';
  await audit(cid, String(text).slice(0, 200), 'explicit-date', 'computed weekday ' + dmy).catch(() => {});
  console.log('[date] explicit date answered ' + dmy + ' ' + weekday);
  return out;
}
function priceishQ(t) {
  const n = norm(t || '');
  return /(Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|Ø¯ÙÙØ§Ø±|ÙÙØ±Ù|Ø±ÙØ§Ù|Ø¬ÙÙÙ|Ø¯Ø±ÙÙ|Ø¯ÙÙØ§Ø±|Ø°ÙØ¨|ÙØ¶Ù|ÙØ¶Ø©|Ø¨ÙØªÙÙÙÙ|Ø§Ø³ØªØ±ÙÙÙÙ|price|cost)/.test(n);
}
async function todayReply(text, cid) {
  // ØªØ§Ø±ÙØ® Ø§ÙÙØ§ÙØ±Ø© Ø§ÙÙÙØ§Ø±Ø¯Ù ÙÙ ÙÙØ³ ÙØµØ¯Ø± Ø§ÙÙØ¬Ø±Ù
  // v219: Â«Ø¨ÙØ±ÙÂ» ÙØ´ Ø§ÙÙÙØ§Ø±Ø¯Ù â Ø¨ÙØ¬ÙØ¨ Ø§ÙÙÙÙ Ø§ÙÙÙ Ø§ØªØ³Ø£Ù Ø¹ÙÙ
  const nQ = norm(text);
  const dayOff = /(Ø¨Ø¹Ø¯\s*Ø¨ÙØ±Ù|Ø¨Ø¹Ø¯\s*ØºØ¯)/.test(nQ) ? 2 : /(Ø¨ÙØ±Ù|ØºØ¯Ø§)/.test(nQ) ? 1 : /(Ø§ÙØ¨Ø§Ø±Ø­|Ø§ÙØ³)/.test(nQ) ? -1 : 0;
  const dayLabel = dayOff === 1 ? 'Ø¨ÙØ±Ù' : dayOff === 2 ? 'Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù' : dayOff === -1 ? 'Ø§ÙØ¨Ø§Ø±Ø­' : 'Ø§ÙÙÙØ§Ø±Ø¯Ù';
  const cairoMs = Date.now() + 2 * 3600 * 1000 + dayOff * 86400000;
  const cdm = new Date(cairoMs);
  const dmy = String(cdm.getUTCDate()).padStart(2, '0') + '-' + String(cdm.getUTCMonth() + 1).padStart(2, '0') + '-' + cdm.getUTCFullYear();
  const j = await fetchJson('https://api.aladhan.com/v1/gToH?date=' + dmy, 10000);
  const d = j && j.data;
  const h = d && d.hijri, g = d && d.gregorian;
  const now = cairoStamp(Date.now());
  if (!h || !g) { console.log('[today] aladhan gToH failed'); try { noteFail(cid); } catch (e) {} return 'ÙØ´ ÙØ§ÙÙ ØªØ§Ø±ÙØ® ÙÙØ«ÙÙ Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.'; }
  const weekday = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', weekday: 'long' }).format(cdm);
  const gMonthAr = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', month: 'long' }).format(cdm);
  try { noteSourced(cid, 'today'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'today', 'aladhan gToH ' + dmy);
  return dayLabel + ' ' + weekday + ' ' + Number(g.day) + ' ' + gMonthAr + ' ' + g.year + ' (' + dmy + ').\nØ¨Ø§ÙÙØ¬Ø±Ù: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' ÙÙ.\nØ§ÙÙØµØ¯Ø±: Aladhan (api.aladhan.com) â ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
}
function looksLikeWeatherQ(t) { const n = norm(t); return /(Ø·ÙØ³|Ø§ÙØ¬Ù|Ø­Ø±Ø§Ø±Ù|Ø¯Ø±Ø¬Ù Ø§ÙØ­Ø±Ø§Ø±Ù|ÙØ·Ø±|Ø§ÙØ·Ø§Ø±|Ø±ÙØ§Ø­|weather)/.test(n); }
async function prayerReply(text, cid) {
  const c = cityFrom(text);
  if (!c.en) { console.log('[prayer] unknown place Â«' + c.ar + 'Â»'); return 'ÙØ´ Ø¹ÙØ¯Ù ÙÙØ§Ø¹ÙØ¯ ØµÙØ§Ø© ÙÙÂ«' + c.ar + 'Â». Ø¹ÙØ¯Ù ÙØ¯Ù ÙØµØ±: Ø§ÙÙØ§ÙØ±Ø©Ø Ø§ÙØ¥Ø³ÙÙØ¯Ø±ÙØ©Ø Ø§ÙÙÙØµÙØ±Ø©Ø Ø£Ø³ÙØ§ÙØ Ø§ÙØ¬ÙØ²Ø© ÙØºÙØ±ÙØ§. ÙÙÙÙ Ø§Ø³Ù ÙØ¯ÙÙØ© ÙØµØ±ÙØ© ÙØ£ÙØ§ Ø£Ø¬ÙØ¨ÙØ§.'; }
  // v218: Â«Ø¨ÙØ±ÙÂ» ÙØ§ÙÙØ´ ÙÙØ§Ø¹ÙØ¯ Ø§ÙÙÙØ§Ø±Ø¯Ù â Ø¨ÙØ¬ÙØ¨ ÙÙÙÙ ÙÙ ÙÙ ÙÙØ³ Ø§ÙÙØµØ¯Ø±
  const nQ = norm(text);
  const dayOff = /(Ø¨Ø¹Ø¯\s*Ø¨ÙØ±Ù|Ø¨Ø¹Ø¯\s*ØºØ¯)/.test(nQ) ? 2 : /(Ø¨ÙØ±Ù|ØºØ¯Ø§)/.test(nQ) ? 1 : /(Ø§ÙØ¨Ø§Ø±Ø­|Ø§ÙØ³)/.test(nQ) ? -1 : 0;
  const dayLabel = dayOff === 1 ? 'Ø¨ÙØ±Ù' : dayOff === 2 ? 'Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù' : dayOff === -1 ? 'Ø§ÙØ¨Ø§Ø±Ø­' : 'Ø§ÙÙÙØ§Ø±Ø¯Ù';
  const cairoMs = Date.now() + 2 * 3600 * 1000 + dayOff * 86400000;
  const cd = new Date(cairoMs);
  const dmyQ = String(cd.getUTCDate()).padStart(2, '0') + '-' + String(cd.getUTCMonth() + 1).padStart(2, '0') + '-' + cd.getUTCFullYear();
  const dayPath = dayOff ? '/' + dmyQ : '';
  const j = await fetchJson('https://api.aladhan.com/v1/timingsByCity' + dayPath + '?city=' + encodeURIComponent(c.en) + '&country=Egypt&method=5', 10000);
  const t = j && j.data && j.data.timings;
  if (!t) { console.log('[prayer] aladhan failed for ' + c.en); try { noteFail(cid); } catch (e) {} return 'ÙØ´ ÙØ§ÙÙ Ø¨ÙØ§ÙØ§Øª Ø§ÙØµÙØ§Ø© Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.'; }
  const pick = (k) => String(t[k] || '').split(' ')[0];
  const h = j.data.date && j.data.date.hijri;
  const now = cairoStamp(Date.now());
  try { noteSourced(cid, 'prayer'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'prayer', 'aladhan ' + c.en);
  return 'ÙÙØ§Ø¹ÙØ¯ Ø§ÙØµÙØ§Ø© ' + dayLabel + ' ÙÙ ' + cityAr(c) + (dayOff ? ' (' + dmyQ + ')' : '') + ' (ØªÙÙÙØª ÙØ­ÙÙØ Ø·Ø±ÙÙØ© Ø§ÙØ­Ø³Ø§Ø¨ Ø§ÙÙØµØ±ÙØ©):\nØ§ÙÙØ¬Ø± ' + pick('Fajr') + ' â Ø§ÙØ´Ø±ÙÙ ' + pick('Sunrise') + ' â Ø§ÙØ¸ÙØ± ' + pick('Dhuhr') + '\nØ§ÙØ¹ØµØ± ' + pick('Asr') + ' â Ø§ÙÙØºØ±Ø¨ ' + pick('Maghrib') + ' â Ø§ÙØ¹Ø´Ø§Ø¡ ' + pick('Isha') + (h ? '\nØ§ÙØªØ§Ø±ÙØ® Ø§ÙÙØ¬Ø±Ù: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' ÙÙ' : '') + '\nØ§ÙÙØµØ¯Ø±: Aladhan (api.aladhan.com) â ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
}
function hijriDaysTo(targetG) {
  const m = String(targetG || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const iso = m ? (m[3] + '-' + m[2] + '-' + m[1]) : String(targetG || '');
  const t = new Date(iso + 'T00:00:00+02:00').getTime();
  if (!isFinite(t)) return null;
  return Math.ceil((t - Date.now()) / 86400000);
}
async function hijriReply(text, cid) {
  const n = norm(text);
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  const dmy = String(d.getUTCDate()).padStart(2, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + d.getUTCFullYear();
  const j = await fetchJson('https://api.aladhan.com/v1/gToH?date=' + dmy, 10000);
  const h = j && j.data && j.data.hijri;
  if (!h) { console.log('[hijri] aladhan gToH failed'); try { noteFail(cid); } catch (e) {} return 'ÙØ´ ÙØ§ÙÙ Ø§ÙØªØ§Ø±ÙØ® Ø§ÙÙØ¬Ø±Ù Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.'; }
  const now = cairoStamp(Date.now());
  let out = 'Ø§ÙØªØ§Ø±ÙØ® Ø§ÙÙØ¬Ø±Ù Ø§ÙÙÙØ§Ø±Ø¯Ù: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' ÙÙ.';
  const wantRamadan = /Ø±ÙØ¶Ø§Ù/.test(n);
  const wantEid = /(Ø§ÙØ¹ÙØ¯|Ø¹ÙØ¯ Ø§ÙÙØ·Ø±|Ø¹ÙØ¯ Ø§ÙØ§Ø¶Ø­Ù)/.test(n);
  const year = Number(h.year), month = Number(h.month && h.month.number);
  if (wantRamadan) {
    const y = month >= 9 ? year + 1 : year;
    const g = await fetchJson('https://api.aladhan.com/v1/hToG?date=01-09-' + y, 10000);
    const gd = g && g.data && g.data.gregorian;
    const dd = gd && hijriDaysTo(gd.date);
    if (dd !== null && dd !== undefined) out += '\nØ¨Ø§ÙÙ ' + dd + ' ÙÙÙ Ø¹ÙÙ Ù¡ Ø±ÙØ¶Ø§Ù ' + y + ' ÙÙ (' + gd.date + ').';
  }
  if (wantEid) {
    const adha = /(Ø§Ø¶Ø­Ù|Ø§ÙØ§Ø¶Ø­Ù)/.test(n);
    const hm = adha ? '10-12-' : '01-10-';
    const y = (adha ? (month > 12 || (month === 12 && Number(h.day) > 10)) : (month > 10 || (month === 10 && Number(h.day) > 1))) ? year + 1 : year;
    const g = await fetchJson('https://api.aladhan.com/v1/hToG?date=' + hm + y, 10000);
    const gd = g && g.data && g.data.gregorian;
    const de = gd && hijriDaysTo(gd.date);
    if (de !== null && de !== undefined) out += '\nØ¨Ø§ÙÙ ' + de + ' ÙÙÙ Ø¹ÙÙ ' + (adha ? 'Ø¹ÙØ¯ Ø§ÙØ£Ø¶Ø­Ù' : 'Ø¹ÙØ¯ Ø§ÙÙØ·Ø±') + ' (' + gd.date + ').';
  }
  try { noteSourced(cid, 'hijri'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'hijri', 'aladhan gToH');
  return out + '\nØ§ÙÙØµØ¯Ø±: Aladhan (api.aladhan.com) â ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
}
const WEATHER_CACHE = new Map();
const WEATHER_TTL_MS = 30 * 60 * 1000;
function weatherFromWttr(w) {
  try {
    const c = w && w.current_condition && w.current_condition[0];
    const days = w && w.weather;
    if (!c || !days || !days.length) return null;
    const day = { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [] };
    for (const d of days.slice(0, 4)) {
      day.time.push(String(d.date || ''));
      day.temperature_2m_max.push(Number(d.maxtempC));
      day.temperature_2m_min.push(Number(d.mintempC));
      const probs = (d.hourly || []).map((h) => Number(h.chanceofrain)).filter((n) => isFinite(n));
      day.precipitation_probability_max.push(probs.length ? Math.max.apply(null, probs) : null);
    }
    const cur = { temperature_2m: Number(c.temp_C), apparent_temperature: Number(c.FeelsLikeC), wind_speed_10m: Number(c.windspeedKmph), precipitation_probability: (day.precipitation_probability_max[0] == null ? null : day.precipitation_probability_max[0]) };
    if (!isFinite(cur.temperature_2m)) return null;
    return { cur: cur, day: day };
  } catch (e) { return null; }
}
async function weatherData(latlon) {
  const key = latlon[0] + ',' + latlon[1];
  const hit = WEATHER_CACHE.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL_MS) { console.log('[weather] cache hit ' + key); return { cur: hit.cur, day: hit.day, label: hit.label, readAt: hit.at, stale: false }; }
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + latlon[0] + '&longitude=' + latlon[1] + '&current=temperature_2m,apparent_temperature,precipitation_probability,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Africa%2FCairo&forecast_days=4';
  const j = await fetchJson(url, 10000);
  if (j && j.current && j.daily) {
    WEATHER_CACHE.set(key, { at: Date.now(), cur: j.current, day: j.daily, label: 'Open-Meteo (api.open-meteo.com)' });
    return { cur: j.current, day: j.daily, label: 'Open-Meteo (api.open-meteo.com)', readAt: Date.now(), stale: false };
  }
  console.log('[weather] open-meteo failed');
  const w = await fetchJson('https://wttr.in/' + latlon[0] + ',' + latlon[1] + '?format=j1', 12000);
  const wd = weatherFromWttr(w);
  if (wd) {
    WEATHER_CACHE.set(key, { at: Date.now(), cur: wd.cur, day: wd.day, label: 'wttr.in' });
    console.log('[weather] answered from the wttr.in fallback');
    return { cur: wd.cur, day: wd.day, label: 'wttr.in', readAt: Date.now(), stale: false };
  }
  console.log('[weather] wttr.in fallback failed too');
  if (hit) { console.log('[weather] serving the last good reading ' + key); return { cur: hit.cur, day: hit.day, label: hit.label, readAt: hit.at, stale: true }; }
  return null;
}
async function weatherReply(text, cid) {
  const c = cityFrom(text);
  let latlon = c.en ? CITY_COORDS[c.en] : null;
  if (!latlon) {
    const g = await fetchJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(c.en || c.ar) + '&count=1&language=ar', 10000);
    const r = g && g.results && g.results[0];
    if (r) latlon = [r.latitude, r.longitude];
  }
  // v208: ÙÙØ§Ù ÙØªØ³ÙÙÙ ÙÙØ´ ÙØ§ÙÙÙÙÙ â ÙÙÙÙÙØ§Ø ÙØ´ ÙØ±Ø¯ Ø¨Ø·ÙØ³ Ø§ÙÙÙØµÙØ±Ø©
  if (!latlon && c.named) { console.log('[weather] unknown place Â«' + c.ar + 'Â»'); return 'ÙØ´ ÙØ§ÙÙ Ø·ÙØ³ ÙÙÂ«' + c.ar + 'Â». Ø¬Ø±ÙØ¨ Ø§Ø³Ù ÙØ¯ÙÙØ© ØªØ§ÙÙØ© Ø£Ù Ø§ÙØªØ¨ÙØ§ Ø¨Ø§ÙØ¥ÙØ¬ÙÙØ²Ù.'; }
  if (!latlon) latlon = CITY_COORDS.Mansoura;
  const wx = await weatherData(latlon);
  const cur = wx && wx.cur, day = wx && wx.day;
  if (!cur || !day) { console.log('[weather] every weather source failed'); try { noteFail(cid); } catch (e) {} return 'ÙØ´ ÙØ§ÙÙ Ø¨ÙØ§ÙØ§Øª Ø§ÙØ·ÙØ³ Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.'; }
  const now = cairoStamp(Date.now());
  const nt = norm(text);
  const threeDay = /(Ù£|3|ØªÙØ§Øª|Ø«ÙØ§Ø«|ØªÙÙØ¹Ø§Øª|Ø¨ÙØ±Ù|Ø¨ÙØ±Ø©|Ø§ÙØ§Ø³Ø¨ÙØ¹)/.test(nt);
  // v225: Ø§ÙÙÙÙ Ø§ÙÙÙ Ø§ØªØ³Ø£Ù Ø¹ÙÙ ÙÙ Ø§ÙÙÙ Ø¨ÙØªÙØ§Ù Ø§ÙØ£ÙÙØ ÙØ´ Â«Ø¯ÙÙÙØªÙÂ» ÙÙ ÙØ±Ø©
  const wantDay = /Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù/.test(nt) ? 2 : (/Ø¨ÙØ±Ù|Ø¨ÙØ±Ù/.test(nt) ? 1 : 0);
  const dstr = (i) => { const dt = String((day.time && day.time[i]) || '').split('-'); return dt.length === 3 ? (dt[2] + '/' + dt[1]) : ''; };
  const dayLine = (i) => 'ÙÙ ' + Math.round(day.temperature_2m_min[i]) + 'Â° ÙÙ ' + Math.round(day.temperature_2m_max[i]) + 'Â°Ø ÙØ·Ø± ' + (day.precipitation_probability_max[i] == null ? 'â' : day.precipitation_probability_max[i] + '%');
  const tIdx = (wantDay > 0 && day.temperature_2m_min[wantDay] != null && day.temperature_2m_max[wantDay] != null) ? wantDay : 0;
  let out;
  if (tIdx > 0) {
    out = 'Ø§ÙØ·ÙØ³ ÙÙ ' + cityAr(c) + ' ' + (tIdx === 1 ? 'Ø¨ÙØ±Ù' : 'Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù') + (dstr(tIdx) ? ' (' + dstr(tIdx) + ')' : '') + ': ' + dayLine(tIdx) + '.';
    out += '\nØ¯ÙÙÙØªÙ: ' + Math.round(cur.temperature_2m) + 'Â° (ÙØ­Ø³ÙØ³Ø© ' + Math.round(cur.apparent_temperature) + 'Â°)Ø ÙØ§ÙÙÙØ§Ø±Ø¯Ù ÙÙ ' + Math.round(day.temperature_2m_min[0]) + 'Â° ÙÙ ' + Math.round(day.temperature_2m_max[0]) + 'Â°.';
  } else {
    out = 'Ø§ÙØ·ÙØ³ ÙÙ ' + cityAr(c) + ' Ø¯ÙÙÙØªÙ: ' + Math.round(cur.temperature_2m) + 'Â° (ÙØ­Ø³ÙØ³Ø© ' + Math.round(cur.apparent_temperature) + 'Â°).\nØ§ÙÙÙØ§Ø±Ø¯Ù ÙÙ ' + Math.round(day.temperature_2m_min[0]) + 'Â° ÙÙ ' + Math.round(day.temperature_2m_max[0]) + 'Â°Ø Ø§Ø­ØªÙØ§Ù Ø§ÙÙØ·Ø± ' + (day.precipitation_probability_max[0] == null ? 'â' : day.precipitation_probability_max[0] + '%') + 'Ø Ø§ÙØ±ÙØ§Ø­ ' + Math.round(cur.wind_speed_10m) + ' ÙÙ/Ø³.';
  }
  if (threeDay) {
    out += '\nØ§ÙØªÙÙØ¹Ø§Øª:';
    for (let i = 1; i <= 3; i++) {
      if (i === tIdx) continue;
      // v216: Ø§ÙÙØµØ¯Ø± Ø§ÙØ¨Ø¯ÙÙ Ø¨ÙØ±Ø¬ÙØ¹ Ø£ÙÙ ÙÙ Ù¤ Ø£ÙØ§Ù â ÙÙÙØ´ Â«NaNÂ°Â» ØªØ·ÙØ¹ ÙÙØ­ÙØ¯
      if (day.time[i] == null || day.temperature_2m_min[i] == null || day.temperature_2m_max[i] == null) continue;
      const dt = String(day.time[i] || '').split('-');
      out += '\n' + (dt.length === 3 ? (dt[2] + '/' + dt[1]) : day.time[i]) + ': ' + Math.round(day.temperature_2m_min[i]) + 'Â° â ' + Math.round(day.temperature_2m_max[i]) + 'Â°Ø ÙØ·Ø± ' + (day.precipitation_probability_max[i] == null ? 'â' : day.precipitation_probability_max[i] + '%');
    }
  }
  try { noteLive(cid, String(text)); } catch (e) {}
  try { noteSourced(cid, 'weather', out); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'weather', wx.label + ' ' + c.en);
  return out + '\nØ§ÙÙØµØ¯Ø±: ' + wx.label + ' â ÙØ±Ø§Ø¡Ø© ' + cairoStamp(wx.readAt) + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.' + (wx.stale ? ' (Ø¯Ù Ø¢Ø®Ø± ÙØ±Ø§Ø¡Ø© ÙØ§Ø¬Ø­Ø©Ø Ø§ÙÙØµØ¯Ø± ÙØ´ Ø±Ø§Ø¯Ù Ø¯ÙÙÙØªÙ)' : '');
}

// ===== Ø£Ø³Ø¹Ø§Ø± ÙÙØªØ¬Ø§Øª ÙÙ ÙØªØ§Ø¬Ø± ÙØµØ±ÙØ© =====
// ØªØ±ØªÙØ¨ Ø§ÙÙØµØ§Ø¯Ø± ÙÙ ÙÙØ§Ù ÙØ§Ø­Ø¯ â Ø²ÙÙØ¯ Ø£Ù Ø´ÙÙ ÙÙ ÙÙØ§ ÙØ¨Ø³.
const PRICE_SOURCES = [
  { label: 'ÙØªØ§Ø¬Ø± ÙØµØ±', domains: ['jumia.com.eg', 'amazon.eg', 'noon.com', 'yaoota.com', 'carrefour.com.eg', 'btech.com', 'elarabygroup.com', '2b.com.eg', 'rayashop.com', 'tradelineme.com'] },
  { label: 'Ø§ÙØ¹Ø±Ø¨ÙØ§Øª', domains: ['contactcars.com', 'hatla2ee.com'] },
  { label: 'ÙØ³ØªØ¹ÙÙ', domains: ['olx.com.eg', 'dubizzle.com.eg'], used: true },
  { label: 'Ø¹Ø§ÙÙÙ', domains: ['amazon.com'] },
];
const STORE_NAMES = { 'jumia.com.eg': 'Ø¬ÙÙÙØ§', 'amazon.eg': 'Ø£ÙØ§Ø²ÙÙ ÙØµØ±', 'noon.com': 'ÙÙÙ', 'yaoota.com': 'ÙØ§ÙÙØ·Ø©', 'carrefour.com.eg': 'ÙØ§Ø±ÙÙØ±', 'btech.com': 'Ø¨Ù ØªÙ', 'elarabygroup.com': 'Ø§ÙØ¹Ø±Ø¨Ù Ø¬Ø±ÙØ¨', '2b.com.eg': '2B', 'rayashop.com': 'Ø±Ø§ÙØ§ Ø´ÙØ¨', 'tradelineme.com': 'ØªØ±Ø§ÙØ¯ÙØ§ÙÙ', 'contactcars.com': 'ÙÙÙØªØ§ÙØª ÙØ§Ø±Ø²', 'hatla2ee.com': 'ÙØªÙØ§ÙÙ', 'olx.com.eg': 'Ø£ÙÙÙÙØ³', 'dubizzle.com.eg': 'Ø¯ÙØ¨ÙØ²Ù', 'amazon.com': 'Ø£ÙØ§Ø²ÙÙ' };
const BRAND_MAP = { 'Ø§ÙÙÙÙ': 'iphone', 'ØªÙØ´ÙØ¨Ø§': 'toshiba', 'ÙÙØ±ÙÙØ§': 'corolla', 'Ø³Ø§ÙØ³ÙÙØ¬': 'samsung', 'Ø´Ø§ÙÙÙ': 'xiaomi', 'ÙÙØ§ÙÙ': 'huawei', 'ØºØ³Ø§ÙÙ': 'washing', 'Ø«ÙØ§Ø¬Ù': 'refrigerator', 'ØªÙÙÙÙ': 'conditioner', 'ÙØ§Ø¨ØªÙØ¨': 'laptop', 'Ø¨ÙØ§ÙØ³ØªÙØ´Ù': 'playstation', 'ØªÙÙÙØªØ§': 'toyota', 'ÙÙÙÙØ¯Ø§Ù': 'hyundai', 'ÙÙØ³Ø§Ù': 'nissan', 'ÙÙØ§': 'kia', 'Ø´ÙÙØ±ÙÙÙÙ': 'chevrolet', 'Ø³ÙÙØ¯Ø§': 'skoda', 'Ø±ÙÙÙ': 'renault', 'ÙÙØ§Øª': 'fiat', 'ÙØ±Ø³ÙØ¯Ø³': 'mercedes', 'Ø¨ÙØ¬Ù': 'peugeot', 'ÙÙØªØ³ÙØ¨ÙØ´Ù': 'mitsubishi', 'Ø§Ø¨Ù': 'apple', 'Ø±ÙÙÙÙ': 'realme', 'Ø§ÙØ¨Ù': 'oppo', 'Ø§ÙÙÙÙÙØ³': 'infinix', 'ÙØ±ÙØ´': 'fresh', 'Ø´Ø§Ø±Ø¨': 'sharp', 'Ø¨ÙÙÙ': 'beko' };
const PRICE_STOP = new Set(['Ø³Ø¹Ø±', 'Ø§Ø³Ø¹Ø§Ø±', 'Ø¨ÙØ§Ù', 'Ø¨ÙÙ', 'ÙØ§Ù', 'ÙÙ', 'ÙØµØ±', 'Ø§ÙÙÙØ§Ø±Ø¯Ù', 'Ø§ÙÙÙÙ', 'Ø¯ÙÙÙØªÙ', 'ÙÙ', 'Ø¹Ù', 'Ø§ÙÙ', 'ÙÙ', 'ÙÙ', 'Ø¯Ù', 'Ø¯Ù', 'ÙÙ', 'Ø³ÙØ­Øª', 'Ø¹Ø§ÙØ²', 'Ø§Ø¹Ø±Ù', 'ÙÙØªØ¬', 'Ø¬Ø¯ÙØ¯', 'Ù', 'Ø¨Ø³Ø¹Ø±', 'ÙØ§ÙØ']);
function productTokens(q) {
  const n = norm(q); const out = new Set();
  for (const w of n.split(' ')) { if (w.length < 3 || PRICE_STOP.has(w)) continue; out.add(w); if (BRAND_MAP[w]) out.add(BRAND_MAP[w]); }
  for (const w of (String(q).toLowerCase().match(/[a-z]{3,}/g) || [])) out.add(w);
  return [...out];
}
function isListingUrl(u) { return /\/mlp-|\/slp\/|\/search|[?&]k=|\/s\?|\/catalog|\/category|\/collections|\/ar\/c\//.test(String(u)); }
// ÙÙØ§ÙØ¹ Ø³ÙØ´ÙØ§Ù ÙÙØ¯ÙØ§ ÙØµÙØ­Ø§Øª Ø£ÙØ³Ø§Ù: ÙØ´ ÙØµØ¯Ø± Ø³Ø¹Ø± Ø¨ÙØªØ¬Ø±Ù Ø¹ÙÙÙ
const SOCIAL_RE = /(facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|twitter\.com|(^|\.)x\.com|threads\.net|pinterest\.|linkedin\.com|t\.me|snapchat\.com)/i;
function isJunkPriceUrl(u) {
  const s = String(u);
  if (SOCIAL_RE.test(s)) return true;
  if (/\/[a-z0-9-]*(?:washing-machines|home-appliances|large-home-appliances|air-conditioners|refrigerators|mobile-phones|televisions)[a-z0-9-]*\.html/i.test(s)) return true;
  if (/\/(?:category|categories|section|sections|tag|tags|brands?)\//i.test(s)) return true;
  if (/\/(?:new-cars|used-cars)\/?(?:$|[?#])/i.test(s)) return true;
  return isListingUrl(s);
}
// Ø¨ÙÙØ±Ø§ Ø§ÙØ³Ø¹Ø± Ø§ÙÙÙØªÙØ¨ ÙÙ ÙØµ Ø§ÙØµÙØ­Ø© (Ø¨Ø§ÙØ¬ÙÙÙ) ÙÙØ±Ø¬ÙØ¹ Ø£ÙÙ/Ø£Ø¹ÙÙ/Ø§ÙÙØ³ÙØ·
function pagePrices(text, toks) {
  const t = String(text || '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u200e\u200f]/g, ' ');
  const re1 = /(\d{1,3}(?:[,\s]\d{3})+|\d{3,7})(?:\.\d{1,2})?\s*(?:Ø¬\.?\s?Ù|Ø¬ÙÙÙ|Ø¬ÙÙØ©|EGP|LE)/i;
  const re2 = /(?:EGP|LE)\s*(\d{1,3}(?:[,\s]\d{3})+|\d{3,7})/i;
  const hits = [];
  for (const ln of t.split(/\n+/)) {
    const nl = norm(ln);
    if (toks.length && !toks.some((x) => nl.includes(x))) continue;
    const m = ln.match(re1) || ln.match(re2);
    if (!m) continue;
    const v = Number(String(m[1]).replace(/[,\s]/g, ''));
    if (v >= 500 && v <= 20000000) hits.push(v);
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a - b);
  return { n: hits.length, min: hits[0], max: hits[hits.length - 1], med: hits[Math.floor(hits.length / 2)] };
}
function storeOf(url) {
  const h = String(url).replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').replace(/^eg\./, '');
  for (const k of Object.keys(STORE_NAMES)) if (h === k || h.endsWith('.' + k) || k.endsWith(h)) return STORE_NAMES[k];
  return h;
}
// ===== Ø³Ø¹Ø± ÙÙ Ø¨ÙØ§ÙØ§Øª ÙÙØ¸ÙØ©: JSON-LD schema.org / microdata / og =====
async function fetchHtml(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms || 15000);
  try {
    const r = await publicFetch(url, { signal: ctl.signal });
    if (!r.ok) { console.log('[price] html http ' + r.status + ' ' + url.slice(0, 70)); return null; }
    const txt = await r.text();
    return txt.slice(0, 2000000);
  } catch (e) { console.log('[price] html failed: ' + e.message); return null; }
  finally { clearTimeout(t); }
}
function ldWalk(node, out, depth) {
  if (!node || depth > 6) return;
  if (Array.isArray(node)) { for (const n of node) ldWalk(n, out, depth + 1); return; }
  if (typeof node !== 'object') return;
  const types = [].concat(node['@type'] || []).map((x) => String(x).toLowerCase());
  const offers = [].concat(node.offers || []);
  if (types.includes('product') || types.includes('vehicle') || offers.length) {
    const name = String(node.name || node.headline || '');
    for (const off of offers) {
      if (!off || typeof off !== 'object') continue;
      const raw = String(off.price != null ? off.price : (off.lowPrice != null ? off.lowPrice : ''));
      const price = Number(raw.replace(/[^\d.]/g, ''));
      const cur = String(off.priceCurrency || 'EGP').toUpperCase();
      const high = Number(String(off.highPrice != null ? off.highPrice : '').replace(/[^\d.]/g, '')) || 0;
      if (price > 0) out.push({ name, price, cur, high });
    }
  }
  for (const k of Object.keys(node)) { const v = node[k]; if (v && typeof v === 'object') ldWalk(v, out, depth + 1); }
}
const ACCESSORY_RE = /(floor|\bmat\b|mats|pedal|cover|sticker|key case|bulb|filter|\boil\b|mirror|seat|wheel|mudguard|sunshade|holder|charger|cable|\bcase\b|screen protector|ÙØ±Ø´|Ø¯ÙØ§Ø³|ØºØ·Ø§|ÙÙØ±|Ø§Ø³ØªÙÙØ±|ÙÙØ¨|ÙÙØªØ±|Ø²ÙØª|ÙØ±Ø§Ù|ÙØ±Ø³Ù|Ø¹Ø¬Ù)/i;
function structuredPrice(html) {
  const out = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const txt = m[1].trim().replace(/^<!--/, '').replace(/-->$/, '');
    try { ldWalk(JSON.parse(txt), out, 0); } catch (e) { /* JSON ØºÙØ± ØµØ§ÙØ­ ÙÙ Ø¨Ø¹Ø¶ Ø§ÙØµÙØ­Ø§Øª */ }
  }
  if (!out.length) {
    const grab = (r2) => { const mm = html.match(r2); return mm ? Number(String(mm[1]).replace(/[^\d.]/g, '')) : 0; };
    const p1 = grab(/itemprop=["']price["'][^>]*content=["']([\d.,]+)["']/i) || grab(/content=["']([\d.,]+)["'][^>]*itemprop=["']price["']/i) || grab(/property=["'](?:og|product):price:amount["'][^>]*content=["']([\d.,]+)["']/i);
    if (p1 > 0) out.push({ name: '', price: p1, cur: 'EGP', high: 0 });
  }
  if (!out.length) {
    // Ø£ÙØ§Ø²ÙÙ ÙØµØ± ÙØ´ Ø¨ØªØ­Ø· JSON-LDØ Ø¨Ø³ Ø³Ø¹Ø±ÙØ§ Ø§ÙØ±Ø³ÙÙ ÙÙ Ø¹ÙØµØ± a-offscreen / a-price-whole
    const off = html.match(/a-offscreen["'][^>]*>\s*(?:EGP|Ø¬\.Ù|Ø¬\.Ù\.)\s*([\d,]+(?:\.\d+)?)/i);
    if (off) {
      const v = Number(String(off[1]).replace(/[^\d.]/g, ''));
      if (v > 0) out.push({ name: '', price: v, cur: 'EGP', high: 0 });
    }
  }
  const egp = out.filter((x) => (x.cur === 'EGP' || x.cur === '') && x.price >= 500 && x.price <= 20000000);
  if (!egp.length) return null;
  const prices = egp.map((x) => x.price).sort((a, b) => a - b);
  const named = egp.find((x) => x.name);
  return { min: prices[0], max: prices[prices.length - 1], med: prices[Math.floor(prices.length / 2)], n: prices.length, name: named ? String(named.name).slice(0, 120) : '' };
}
// Ø¨ÙØ±Ø¬ÙØ¹ ÙØµ Ø§ÙØ±Ø¯ Ø¨Ø£Ø³Ø¹Ø§Ø± Ø§ÙÙÙØªØ¬Ø Ø£Ù null ÙÙ ÙÙÙØ§Ø´ Ø³Ø¹Ø± ÙÙØ«ÙÙ
async function productPriceReply(text, cid) {
  const toks = productTokens(text);
  const now = cairoStamp(Date.now());
  const found = [];
  const seen = new Set();
  const tried = [];
  const wantUsed = /(ÙØ³ØªØ¹ÙÙ|ÙØ³ØªØ¹ÙÙÙ|Ø§Ø³ØªØ¹ÙØ§Ù|used)/.test(norm(text));
  const t0 = Date.now();
  const tryOne = async (s) => {
    if (!s || !s.url || seen.has(s.url) || isJunkPriceUrl(s.url)) return;
    if (!wantUsed && /(?:olx|dubizzle)\./.test(s.url)) return;
    seen.add(s.url);
    const html = await fetchHtml(s.url, 9000);
    tried.push(s.url);
    if (!html) return;
    const p = structuredPrice(html);
    const nm = (p && (p.name || s.title)) || '';
    if (p && ACCESSORY_RE.test(nm)) { console.log('[price] accessory skipped Â«' + nm.slice(0, 40) + 'Â»'); return; }
    if (!p) { console.log('[price] no structured price: ' + s.url.slice(0, 70)); return; }
    if (p.name && toks.length && !toks.some((t) => norm(p.name).includes(t))) { console.log('[price] name mismatch Â«' + p.name.slice(0, 40) + 'Â» ' + s.url.slice(0, 60)); return; }
    if (!p.name && /amazon\./.test(s.url)) {
      if (!/amazon\.eg/.test(s.url)) { console.log('[price] amazon non-eg skipped ' + s.url.slice(0, 60)); return; }
      if (toks.length && !toks.some((t) => norm(s.title || '').includes(t))) { console.log('[price] amazon title mismatch ' + s.url.slice(0, 60)); return; }
    }
    found.push({ store: storeOf(s.url), url: s.url, p: p });
    console.log('[price] structured ok ' + p.med + ' EGP @ ' + s.url.slice(0, 60));
  };
  const collect = async (list) => {
    const batch = (list || []).filter((s) => s && s.url).slice(0, 6);
    await Promise.all(batch.map((s) => tryOne(s).catch(() => {})));
  };
  const groups = PRICE_SOURCES.filter((g) => !(g.used && !wantUsed));
  const searched = await Promise.all(groups.map((g) => tavilySearch(text, 6, g.domains).catch(() => [])));
  const flat = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const l = searched[gi] || [];
    console.log('[price] group ' + groups[gi].label + ' got ' + l.length + ' pages');
    for (const s of l) flat.push(s);
  }
  await collect(flat);
  if (found.length < 2 && Date.now() - t0 < 12000) {
    const en = toks.filter((t) => /^[a-z0-9]+$/i.test(t)).join(' ');
    if (en) {
      const list2 = await tavilySearch(en + ' price Egypt', 6, PRICE_SOURCES[0].domains);
      console.log('[price] english pass Â«' + en + 'Â» got ' + list2.length);
      await collect(list2);
    }
  }
  if (!found.length && Date.now() - t0 < 16000) {
    const wider = await tavilySearch(text + ' Ø³Ø¹Ø± ÙØµØ±', 8, null);
    console.log('[price] wider got ' + wider.length);
    await collect(wider);
  }
  let textOnly = [];
  if (!found.length && Date.now() - t0 < 20000) {
    const raw = await tavilySearch(text + ' Ø³Ø¹Ø± ÙØµØ±', 8, null);
    for (const s of raw) {
      if (textOnly.length >= 2) break;
      if (!s.url || isJunkPriceUrl(s.url) || (!wantUsed && /(?:olx|dubizzle)\./.test(s.url))) continue;
      const p = pagePrices(s.text, toks);
      if (!p) continue;
      textOnly.push({ store: storeOf(s.url), url: s.url, p: p });
    }
    console.log('[price] text fallback sources ' + textOnly.length);
  }
  await audit(cid, String(text).slice(0, 200), 'product_price', 'structured prices ' + found.length + ', text fallback ' + textOnly.length + ', pages tried ' + tried.length);
  if (!found.length && textOnly.length) {
    const tl = textOnly.map((f) => 'â¢ ' + f.store + ': ' + fmtNum(f.p.med) + ' Ø¬ÙÙÙ (ÙÙ ÙØµ Ø§ÙØµÙØ­Ø©Ø ÙØ´ Ø¨ÙØ§ÙØ§Øª Ø§ÙÙØªØ¬Ø± Ø§ÙÙÙØ¸ÙØ©)\n   ' + f.url);
    return 'Ø§ÙØ³Ø¹Ø± ÙÙ ÙØµØ± (ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©) â Ø§ÙÙØªØ§Ø¬Ø± Ø§ÙÙÙ ÙØªØ­ØªÙØ§ ÙØ´ Ø¨ØªØ·ÙØ¹ Ø³Ø¹Ø±ÙØ§ ÙÙ Ø¨ÙØ§ÙØ§Øª ÙÙØ¸ÙØ©Ø ÙØ§ÙØ£Ø±ÙØ§Ù Ø¯Ù ÙÙ ÙØµ Ø§ÙØµÙØ­Ø©:\n' + tl.join('\n') + '\nØ§ÙØ£Ø­Ø³Ù ØªØªØ£ÙØ¯ ÙÙ Ø§ÙÙØªØ¬Ø± ÙØ¨Ù Ø§ÙØ´Ø±Ø§Ø¡.';
  }
  if (!found.length) {
    const links = tried.slice(0, 3).map((u, i) => (i + 1) + ') ' + u).join('\n');
    return 'ÙØ´ ÙØ§ÙÙ Ø³Ø¹Ø± ÙØ¤ÙØ¯ ÙÙÙÙØªØ¬ Ø¯Ù ÙÙ Ø§ÙÙØªØ§Ø¬Ø± Ø§ÙÙÙ ÙØªØ­ØªÙØ§ Ø¯ÙÙÙØªÙØ ÙÙØ´ ÙØ®ØªØ±Ø¹ Ø±ÙÙ.' + (links ? '\nØ§ÙØµÙØ­Ø§Øª Ø§ÙÙÙ Ø§ØªÙØªØ­Øª:\n' + links : '') + '\n(ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©)';
  }
  const meds = found.map((f) => f.p.med).sort((a, b) => a - b);
  const mid = meds[Math.floor(meds.length / 2)];
  const lines = found.map((f) => 'â¢ ' + f.store + (/(olx|dubizzle)/.test(f.url) ? ' (ÙØ³ØªØ¹ÙÙ)' : '') + ': ' + fmtNum(f.p.med) + ' Ø¬ÙÙÙ' + (f.p.name ? ' â ' + f.p.name.slice(0, 60) : '') + '\n   ' + f.url);
  let out = 'Ø§ÙØ³Ø¹Ø± ÙÙ ÙØµØ± (ÙÙ Ø¨ÙØ§ÙØ§Øª Ø§ÙÙØªØ¬Ø± ÙÙØ³ÙØ ÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©):\n' + lines.join('\n');
  if (found.length > 1) {
    const lo = Math.min(...meds), hi = Math.max(...meds);
    out += '\nØ£Ø±Ø®Øµ Ø§ÙÙÙ ÙÙÙØªÙ ' + fmtNum(lo) + ' Ø¬ÙÙÙ ÙØ£ØºÙÙ ' + fmtNum(hi) + ' Ø¬ÙÙÙ.';
    if (hi > lo * 1.4) out += '\nØ§ÙÙØ±Ù ÙØ¨ÙØ±Ø ÙØªØ£ÙØ¯ ÙÙ Ø§ÙÙÙØ¯ÙÙ ÙØ§ÙØ³Ø¹Ø© ÙØ¨Ù Ø§ÙØ´Ø±Ø§Ø¡.';
  }
  return out;
}

// ===== Ø£Ø³Ø¹Ø§Ø± ÙØ­Ø¸ÙØ© ÙÙ ÙØ§Ø¬ÙØ§Øª ÙØ¬Ø§ÙÙØ© (ÙØ¨Ù Ø£Ù Ø¨Ø­Ø«) =====
const COIN_IDS = [['Ø¨ÙØªÙÙÙÙ', 'bitcoin'], ['Ø§ÙØ«ÙØ±ÙÙÙ', 'ethereum'], ['Ø³ÙÙØ§ÙØ§', 'solana'], ['Ø¯ÙØ¬', 'dogecoin'], ['Ø±ÙØ¨Ù', 'ripple'], ['Ø¨ÙÙØ§ÙØ³', 'binancecoin']];
const FX_NAMES = [['Ø¯ÙÙØ§Ø±', 'USD'], ['ÙÙØ±Ù', 'EUR'], ['Ø±ÙØ§Ù', 'SAR'], ['Ø¯Ø±ÙÙ', 'AED'], ['Ø¯ÙÙØ§Ø± ÙÙÙØªÙ', 'KWD'], ['Ø¯ÙÙØ§Ø±', 'KWD'], ['Ø§Ø³ØªØ±ÙÙÙÙ', 'GBP'], ['ÙØ±ÙÙ', 'CHF']];
function fmtNum(n) { const x = Number(n); if (!isFinite(x)) return String(n); return x.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function cairoStamp(d) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(d)); }
  catch (e) { return new Date(d).toISOString(); }
}
// Ø³Ø¤Ø§Ù Ø¹Ù Ø³Ø¹Ø± Ø¹ÙÙØ© Ø£Ù Ø°ÙØ¨ Ø£Ù Ø¹ÙÙØ© Ø±ÙÙÙØ©Ø
function looksLikePriceQuestion(t) {
  const n = norm(t);
  const rawT = String(t || '');
  const hasAsset = /(Ø¯ÙÙØ§Ø±|ÙÙØ±Ù|Ø±ÙØ§Ù|Ø¯Ø±ÙÙ|Ø¬ÙÙÙ|Ø¯ÙÙØ§Ø±|Ø§Ø³ØªØ±ÙÙÙÙ|ÙØ±ÙÙ|Ø°ÙØ¨|Ø¯ÙØ¨|ÙØ¶Ù|ÙØ¶Ø©|Ø¨ÙØªÙÙÙÙ|Ø§ÙØ«ÙØ±ÙÙÙ|Ø³ÙÙØ§ÙØ§|Ø¯ÙØ¬|Ø±ÙØ¨Ù|Ø¨ÙÙØ§ÙØ³|ÙØ±ÙØ¨ØªÙ|Ø¹ÙÙØ§Øª Ø±ÙÙÙÙ)/.test(n) || /(dollar|usd|euro|eur|gold|silver|bitcoin|btc|ethereum|eth|egp|aed|sar|gbp|crypto)/i.test(rawT);
  if (!hasAsset) return false;
  return /(Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù|Ø§Ø³Ø¹Ø§Ø±|ØµØ±Ù|ÙØ³Ø§ÙÙ|ØªØ³Ø§ÙÙ|Ø¨ÙÙ|Ø¨ÙØª|Ø¹Ø§ÙÙ|Ø¯ÙÙÙØªÙ|Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø§ÙÙÙÙ|Ø­Ø§ÙÙØ§|Ø§ÙØ§Ù)/.test(n) || /(price|cost|rate|how much|worth|exchange)/i.test(rawT);
}
// Ø³Ø¹Ø± Ø§ÙØ¹ÙÙØ© Ø§ÙØ±ÙÙÙØ© Ø¨Ø§ÙØ¯ÙÙØ§Ø±: CoinGecko Ø§ÙØ£ÙÙØ ÙØ¨Ø¹Ø¯Ù Binance ÙØ¨Ø¹Ø¯Ù Coinbase
const COIN_SYMS = { bitcoin: 'BTCUSDT', ethereum: 'ETHUSDT', solana: 'SOLUSDT', dogecoin: 'DOGEUSDT', ripple: 'XRPUSDT', binancecoin: 'BNBUSDT' };
async function cryptoUsd(coinId) {
  const j = await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=' + coinId + '&vs_currencies=usd,egp', 9000);
  const p = j && j[coinId];
  if (p && p.usd) return { usd: Number(p.usd), egp: p.egp ? Number(p.egp) : null, via: 'CoinGecko' };
  console.log('[price] coingecko miss for ' + coinId + ', trying binance/coinbase');
  const sym = COIN_SYMS[coinId];
  if (!sym) return null;
  const b = await fetchJson('https://api.binance.com/api/v3/ticker/price?symbol=' + sym, 9000);
  const px = b && Number(b.price);
  if (px) return { usd: px, egp: null, via: 'Binance' };
  const c = await fetchJson('https://api.coinbase.com/v2/prices/' + sym.replace('USDT', '') + '-USD/spot', 9000);
  const cp = c && c.data && Number(c.data.amount);
  if (cp) return { usd: cp, egp: null, via: 'Coinbase' };
  return null;
}

// Ø³Ø¹Ø± Ø§ÙØ£ÙÙØµØ© Ø¨Ø§ÙØ¯ÙÙØ§Ø±: ÙØ§ÙÙ Ø§ÙØ£ÙÙØ ÙØ¨Ø¹Ø¯Ù Swissquote
async function metalUsdOz(metal) {
  const y = await fetchJson('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(metal) + '?interval=1d&range=1d', 9000);
  const m = y && y.chart && y.chart.result && y.chart.result[0] && y.chart.result[0].meta;
  const p = m && Number(m.regularMarketPrice);
  if (p) return { usd: p, at: m.regularMarketTime ? Number(m.regularMarketTime) * 1000 : Date.now(), via: 'Yahoo Finance (' + metal + ')' };
  console.log('[price] yahoo miss for ' + metal + ', trying swissquote');
  const inst = metal === 'SI=F' ? 'XAG/USD' : 'XAU/USD';
  const s = await fetchJson('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/' + inst, 9000);
  const row = Array.isArray(s) ? s.find((x) => x && Array.isArray(x.spreadProfilePrices) && x.spreadProfilePrices.length) : null;
  const q = row && row.spreadProfilePrices[0];
  const mid = q ? (Number(q.bid) + Number(q.ask)) / 2 : 0;
  if (mid) return { usd: mid, at: row.ts ? Number(row.ts) : Date.now(), via: 'Swissquote (' + inst + ')' };
  return null;
}

const COUNT_Q = /(^|\s)ÙØ§Ù\s+(ÙÙÙ|ÙÙÙÙÙ|Ø³Ø§Ø¹Ø§Øª|Ø³Ø§Ø¹Ù|Ø³Ø§Ø¹Ø©|Ø¯ÙÙÙÙ|Ø¯ÙÙÙØ©|ÙØ±Ù|ÙØ±Ø©|Ø³ÙÙ|Ø³ÙØ©|Ø³ÙÙÙ|Ø´ÙØ±|Ø´ÙÙØ±|Ø§Ø³Ø¨ÙØ¹|Ø£Ø³Ø¨ÙØ¹|ÙÙÙÙ|ÙØªØ±|Ø¬Ø±Ø§Ù|ÙÙØ¨|ÙØ±Ø¯|Ø´Ø®Øµ|Ø¹Ø§ÙÙ|ÙÙØ¸Ù|Ø·Ø§ÙØ¨|Ø³ÙÙ|ÙÙØ·Ù|ÙÙØ·Ø©|Ø¯Ø±Ø¬Ù|Ø¯Ø±Ø¬Ø©|Ø®Ø·ÙÙ|Ø®Ø·ÙØ©|ØµÙØ­Ù|ØµÙØ­Ø©|ÙÙÙÙÙ|Ø§ÙÙ|Ø£ÙÙ|Ø³Ø¹Ø±)/;
function looksLikeProductPrice(t) {
  const n = norm(t);
  if (/(Ø¯ÙÙØ§Ø±|ÙÙØ±Ù|Ø±ÙØ§Ù|Ø¯Ø±ÙÙ|Ø¯ÙÙØ§Ø±|Ø§Ø³ØªØ±ÙÙÙÙ|ÙØ±ÙÙ|Ø°ÙØ¨|Ø¯ÙØ¨|ÙØ¶Ù|ÙØ¶Ø©|Ø¨ÙØªÙÙÙÙ|Ø§ÙØ«ÙØ±ÙÙÙ|Ø³ÙÙØ§ÙØ§|Ø¯ÙØ¬|Ø±ÙØ¨Ù|Ø¨ÙÙØ§ÙØ³|ÙØ±ÙØ¨ØªÙ|Ø¹ÙÙØ§Øª Ø±ÙÙÙÙ)/.test(n)) return false;
  // Â«ÙØ§Ù ÙÙÙ / ÙØ§Ù Ø³Ø§Ø¹Ø© / ÙØ§Ù ÙØ±Ø©Â» Ø³Ø¤Ø§Ù ÙÙÙØ© ÙØ´ Ø³Ø¹Ø±
  if (COUNT_Q.test(n)) return false;
  if (/(Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|Ø§Ø³Ø¹Ø§Ø±|price)/.test(n)) return true;
  return /(^|\s)ÙØ§Ù(\s|$)/.test(n) && /(Ø¬ÙÙÙ|ÙØµØ±Ù|ÙÙ ÙØµØ±|ÙÙÙÙ|Ø§Ø´ØªØ±Ù|Ø§Ø¬ÙØ¨|ÙÙ Ø§ÙØ§Ø²ÙÙ|ÙÙÙ|Ø¬ÙÙÙØ§)/.test(n);
}

// Ø¨ÙØ±Ø¬Ø¹ ÙØµ Ø§ÙØ±Ø¯ ÙÙ Ø¬Ø§Ø¨ Ø±ÙÙ ÙØ­Ø¸ÙØ Ø£Ù null ÙÙ Ø§ÙÙØ§Ø¬ÙØ© ÙÙØ¹Øª (Ø³Ø§Ø¹ØªÙØ§ ÙØ±Ø¬Ø¹ ÙÙØ¨Ø­Ø«)
async function livePrice(text, cid) {
  const n = norm(text);
  const coin = COIN_IDS.find(([ar]) => n.includes(ar));
  const metal = /(ÙØ¶Ù|ÙØ¶Ø©|silver)/.test(n) ? 'SI=F' : (/(Ø°ÙØ¨|Ø¯ÙØ¨|gold|Ø§ÙÙØµÙ)/.test(n) ? 'GC=F' : null);
  const fx = FX_NAMES.find(([ar]) => n.includes(ar));
  const base = fx ? fx[1] : 'USD';
  const now = cairoStamp(Date.now());
  if (coin) {
    const p = await cryptoUsd(coin[1]);
    if (!p) { console.log('[price] all crypto sources failed for ' + coin[1]); return null; }
    let egp = p.egp;
    if (!egp) {
      const er0 = await fetchJson('https://open.er-api.com/v6/latest/USD', 9000);
      const r0 = er0 && er0.rates && Number(er0.rates.EGP);
      if (r0) egp = p.usd * r0;
    }
    await audit(cid, String(text).slice(0, 200), 'live_price', p.via + ' ' + coin[1]);
    return 'Ø³Ø¹Ø± ' + coin[0] + ' Ø¯ÙÙÙØªÙ ' + fmtNum(p.usd) + ' Ø¯ÙÙØ§Ø±' + (egp ? ' (Ø­ÙØ§ÙÙ ' + fmtNum(Math.round(egp)) + ' Ø¬ÙÙÙ)' : '') + '.\nØ±ÙÙ ÙØ­Ø¸Ù ÙÙ ' + p.via + ' â ÙÙØª Ø§ÙÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
  }
  if (metal) {
    const metalAr = metal === 'SI=F' ? 'Ø§ÙÙØ¶Ø©' : 'Ø§ÙØ°ÙØ¨';
    const mp = await metalUsdOz(metal);
    if (!mp) { console.log('[price] all metal sources failed for ' + metal); return null; }
    const usdOz = mp.usd;
    const er = await fetchJson('https://open.er-api.com/v6/latest/USD', 9000);
    const egp = er && er.rates && Number(er.rates.EGP);
    const when = cairoStamp(mp.at);
    let out = 'Ø³Ø¹Ø± ' + metalAr + ' Ø¯ÙÙÙØªÙ ' + fmtNum(usdOz) + ' Ø¯ÙÙØ§Ø± ÙÙØ£ÙÙØµØ© (Ø³Ø¹Ø± COMEX).';
    if (egp) {
      const g24 = usdOz / 31.1035 * egp;
      out += '\nÙØ¹ÙÙ Ø­ÙØ§ÙÙ ' + fmtNum(Math.round(g24)) + ' Ø¬ÙÙÙ ÙÙØ¬Ø±Ø§Ù Ø¹ÙØ§Ø± 24 Ù' + fmtNum(Math.round(g24 * 21 / 24)) + ' Ø¬ÙÙÙ ÙÙØ¬Ø±Ø§Ù Ø¹ÙØ§Ø± 21 â ØªÙØ¯ÙØ±Ù ÙÙ Ø§ÙØ³Ø¹Ø± Ø§ÙØ¹Ø§ÙÙÙØ ÙØ´ Ø³Ø¹Ø± Ø§ÙØ³ÙÙ Ø§ÙÙØ­ÙÙ.';
    }
    out += '\nØ§ÙÙØµØ§Ø¯Ø±: ' + mp.via + ' Ø¢Ø®Ø± Ø³Ø¹Ø± ' + when + 'Ø ÙØ³Ø¹Ø± Ø§ÙØ¯ÙÙØ§Ø± ÙÙ open.er-api.com â ÙÙØª Ø§ÙÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.';
    await audit(cid, String(text).slice(0, 200), 'live_price', mp.via + ' ' + metal);
    return out;
  }
  const er = await fetchJson('https://open.er-api.com/v6/latest/' + base, 9000);
  const rate = er && er.rates && Number(er.rates.EGP);
  if (!rate) { console.log('[price] er-api failed for base ' + base); return null; }
  const nameAr = (FX_NAMES.find(([a, b]) => b === base) || ['Ø¯ÙÙØ§Ø±', 'USD'])[0];
  const src = er.time_last_update_utc ? cairoStamp(Date.parse(er.time_last_update_utc)) : 'ØºÙØ± ÙØ¹Ø±ÙÙ';
  await audit(cid, String(text).slice(0, 200), 'live_price', 'open.er-api ' + base);
  return 'Ø³Ø¹Ø± ' + nameAr + ' ÙØ§Ø­Ø¯ Ø¯ÙÙÙØªÙ ' + fmtNum(rate) + ' Ø¬ÙÙÙ ÙØµØ±Ù (Ø³Ø¹Ø± ØµØ±Ù ÙØ±Ø¬Ø¹Ù).\nØ§ÙÙØµØ¯Ø±: open.er-api.com â Ø¢Ø®Ø± ØªØ­Ø¯ÙØ« ÙÙ Ø§ÙÙØµØ¯Ø± ' + src + 'Ø ÙÙÙØª Ø§ÙÙØ±Ø§Ø¡Ø© ' + now + ' Ø¨ØªÙÙÙØª Ø§ÙÙØ§ÙØ±Ø©.\nØ¯Ù Ø³Ø¹Ø± ÙØ±Ø¬Ø¹Ù ÙØ´ Ø³Ø¹Ø± Ø§ÙØ¨ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·.';
}

// Ø¨ÙØ§Ø¨Ø© Ø§ÙØ§Ø³ØªØ¦Ø°Ø§Ù: ÙÙÙØ´ Ø¨Ø­Ø« ØºÙØ± Ø¨Ø¹Ø¯ ÙÙØ§ÙÙØªÙ
const SEARCH_YES = YES_WORDS.concat(['Ø§Ø¨Ø­Ø«', 'Ø§Ø¨Ø­Ø«ÙÙ', 'Ø§Ø¨Ø­Ø« ÙÙ', 'Ø¨Ø­Ø«', 'Ø¯ÙØ±', 'Ø§Ø¨Ø­Ø« ÙØ§Ø±Ø¬Ø¹ÙÙ', 'Ø§Ø¨Ø­Ø« ÙØ±Ø¬Ø¹ÙÙ', 'ÙÙØ§ Ø§Ø¨Ø­Ø«', 'Ø§Ø¨Ø­Ø« Ø¯ÙÙÙØªÙ']);
const SEARCH_ASK = 'Ø§ÙØ³Ø¤Ø§Ù Ø¯Ù ÙØ­ØªØ§Ø¬ Ø¨Ø­Ø« Ø¹ÙÙ Ø§ÙÙØª. ØªØ­Ø¨ Ø£Ø¨Ø­Ø« ÙØ£Ø±Ø¬Ø¹ÙÙ Ø¨Ø§ÙØ¥Ø¬Ø§Ø¨Ø© ÙØ§ÙÙØµØ§Ø¯Ø±Ø';
async function savePendingSearch(chatId, q) {
  await pool.query("insert into pending_search (chat_id, question, created_at) values ($1,$2,now()) on conflict (chat_id) do update set question=excluded.question, created_at=now()", [chatId, String(q).slice(0, 500)]);
}
async function getPendingSearch(chatId, minutes) {
  const mins = Number(minutes) > 0 ? Number(minutes) : 30;
  const r = await pool.query("select question, created_at from pending_search where chat_id=$1 and created_at > now() - ($2::int * interval '1 minute')", [chatId, mins]);
  return r.rows[0] || null;
}
async function clearPendingSearch(chatId) { await pool.query('delete from pending_search where chat_id=$1', [chatId]); }
// Ø³Ø¤Ø§Ù ÙØ¹ÙÙÙØ§Øª Ø¹Ø§ÙØ©Ø (ÙØ´ Ø£ÙØ±Ø ÙØ´ Ø¹Ù ÙØ­ÙØ¯Ø ÙØ´ Ø¹Ù ÙØ¯Ø±Ø§ØªÙ)
function looksLikeSearchQuestion(t) {
  const raw = String(t || '').trim();
  if (!raw) return false;
  if (/Ø§ÙØª|Ø£ÙØª|Ø¨ØªØ¹Ø±Ù|ØªØ¹Ø±Ù ØªØ¹ÙÙ|ØªÙØ¯Ø±|Ø§Ø³ÙÙ|ÙÙÙ Ø§ÙØª|ÙÙÙ Ø£ÙØª|Ø¨ØªØ¹ÙÙ Ø§ÙÙ|Ø¨ØªØ¹ÙÙ Ø¥ÙÙ/.test(raw)) return false;
  if (/(ÙØ­ÙØ¯|Ø´Ø±ÙÙ)/.test(raw)) return false;
  if (raw.indexOf('Ø') >= 0 || raw.indexOf('?') >= 0) return true;
  const n = norm(raw);
  return /^(Ø§ÙÙ|Ø¥ÙÙ|ÙÙÙ|Ø§ÙØªÙ|Ø¥ÙØªÙ|ÙØ§Ù|Ø§Ø²Ø§Ù|Ø¥Ø²Ø§Ù|ÙÙÙ|ÙÙÙ|ÙÙ|ÙØ§ ÙÙ|ÙØ§ ÙÙ|Ø§ÙÙ ÙÙ|Ø¥ÙÙ ÙÙ|Ø¹Ø§ØµÙÙ|Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|Ø§ÙØ¶Ù|Ø£ÙØ¶Ù|ÙØ¹ÙÙÙØ§Øª Ø¹Ù|Ø¹Ø§ÙØ² Ø§Ø¹Ø±Ù|Ø¹Ø§ÙØ² Ø£Ø¹Ø±Ù|ÙÙÙÙ)/.test(n);
}
// Ø¨ÙØ±Ø¬Ø¹ {state:'none'|'searched'|'declined'|'new', body}
async function searchTurn(chatId, text, opts) {
  const o = opts || {};
  const ps = await getPendingSearch(chatId);
  if (!ps) return { state: 'none', body: null };
  const n = norm(text);
  const yw = n.split(' ').filter(Boolean);
  const yesish = SEARCH_YES.includes(n) || (yw.length > 1 && yw.length <= 3 && yw.every((w) => SEARCH_YES.includes(w) || YES_WORDS.includes(w)));
  if (o.forceYes || yesish) {
    await clearPendingSearch(chatId);
    console.log('[search] approval from ' + chatId + ' -> searching: ' + String(ps.question).slice(0, 60));
    const body = await composeDraft(ps.question, true, chatId, { notify: !!o.notify, approved: true, nolive: !!o.nolive });
    return { state: 'searched', question: ps.question, body: body };
  }
  if (NO_WORDS.includes(n)) {
    await clearPendingSearch(chatId);
    await audit(chatId, text, 'search_no', 'he said no to the search');
    console.log('[search] declined by ' + chatId);
    return { state: 'declined', body: 'ØªÙØ§ÙØ ÙØ´ ÙØ¨Ø­Ø«.' };
  }
  await clearPendingSearch(chatId);
  console.log('[search] pending cleared, new message from ' + chatId);
  return { state: 'new', body: null };
}

const START_LINE = 'Ø¨Ø¨Ø­Ø« ÙØ£Ø±Ø¬Ø¹ÙÙ.';
const EMPTY_FALLBACK = 'ÙØ¹ÙØ´Ø ÙÙØ¯Ø±ØªØ´ Ø£Ø¬ÙØ² Ø±Ø¯ Ø¯ÙÙÙØªÙ. Ø§Ø³Ø£ÙÙÙ ØªØ§ÙÙ Ø£Ù Ø¨Ø·Ø±ÙÙØ© ØªØ§ÙÙØ© ÙØ£ÙØ§ Ø£Ø±Ø¬Ø¹ÙÙ.';
async function composeDraft(incoming, force, chatId, opts) {
  let out;
  const cidS = chatId || 'admin-compose';
  let saidStart = false;
  const sayStart = async () => {
    if (saidStart) return;
    saidStart = true;
    if (!OWN_IDS.has(String(cidS))) return;
    try { await send(cidS, START_LINE); console.log('[start] line sent to ' + cidS); await audit(cidS, String(incoming).slice(0, 120), 'start_line', 'sent the start line'); } catch (e) { console.log('[start] line failed: ' + e.message); }
  };
  let startTimer = null;
  if (OWN_IDS.has(String(cidS))) startTimer = setTimeout(() => { sayStart().catch(() => {}); }, 5000);
  try {
    out = await composeDraftRaw(incoming, force, chatId, Object.assign({}, opts || {}, { sayStart: sayStart }));
  } catch (e) {
    console.log('[draft] compose failed chat=' + (chatId || 'admin') + ' | ' + e.message);
    try { await audit(chatId || 'admin-compose', String(incoming).slice(0, 150), 'model_down', 'compose failed: ' + String(e.message).slice(0, 80)); } catch (e2) {}
    return MODEL_DOWN;
  } finally {
    if (startTimer) clearTimeout(startTimer);
  }
  const cid = chatId || 'admin-compose';
  if (opts && opts.nostyle) return out;
  // Ø³Ø±Ø¹Ø©: Ø§ÙØ±Ø¯ÙØ¯ Ø§ÙÙØµÙØ±Ø© ØªØ¹Ø¯Ù Ø¹ÙÙ Ø·ÙÙ ÙÙ ØºÙØ± ØªØµÙÙÙ ÙØ¨Ø±Ø© ÙÙØ§ Ø¥Ø¹Ø§Ø¯Ø© ØµÙØ§ØºØ© Ø¨Ø§ÙÙÙØ¯ÙÙ
  if (String(out || '').trim().length <= 160) {
    const fixed = await presendPass(cid, incoming, out, async () => await composeDraftRaw(incoming, force, chatId, Object.assign({}, opts || {}, { nostyle: true })));
    console.log('[speed] short reply presend chat=' + cid + ' len=' + String(fixed || '').length);
    return fixed;
  }
  const tc = await toneClassify(incoming).catch(() => null);
  const hint = { zeroEmoji: !!(tc && tc.zero_emoji) };
  return await finalizeReply(cid, incoming, out, async () => await composeDraftRaw(incoming, force, chatId, Object.assign({}, opts || {}, { nostyle: true })), hint);
}
// ===== v134: ÙÙØ§Ø¹Ø¯ Ø­ØªÙÙØ© Ø¶ÙÙØ© ÙØ¨Ù Ø§ÙÙÙØ¯ÙÙ =====
const COLD_ONE = /^(?:ÙØ§Ø´Ù|ØªÙØ§Ù|Ø·ÙØ¨|Ø§ÙÙ|Ø§ÙÙÙ|Ø§ÙÙÙÙ|Ø­Ø³ÙØ§|Ø­Ø§Ø¶Ø±|ok|okay|fine)$/;
const MONTH_GREET = /(ÙØ¨Ø±ÙÙ Ø¹ÙÙÙ Ø§ÙØ´ÙØ±|Ø±ÙØ¶Ø§Ù ÙØ±ÙÙ|Ø±ÙØ¶Ø§Ù ÙØ¨Ø§Ø±Ù|Ø§ÙØ´ÙØ± Ø§ÙÙØ±ÙÙ|ÙÙ Ø¹Ø§Ù ÙØ§ÙØª Ø¨Ø®ÙØ±)/;
const SARCASM_IN = /^(?:Ø´ØºÙ Ø¹Ø¸ÙÙ|Ø´ØºÙ Ø¬Ø§ÙØ¯ ÙØ§ÙÙÙ|Ø¨Ø±Ø§ÙÙ Ø¹ÙÙÙ|ØªØ³ÙÙ Ø¹ÙÙ Ø§ÙÙØ¬ÙÙØ¯|Ø´ÙØ±Ø§ Ø¹ÙÙ Ø§ÙØ§ÙØªÙØ§Ù)/;
const PERSON_HURT = /(Ø¨ÙØ¶Ø§ÙÙÙÙ|Ø¨ÙØ²Ø¹Ø¬ÙÙ|ÙØ¶Ø§ÙÙÙÙ|Ø¨ÙØªÙÙØ±|Ø¨ÙØ³ØªÙØ²ÙÙ|Ø¨ÙÙÙÙÙÙ ÙØ­Ø´)/;
const SLOW_COMPLAINT = /(Ø¨ØªØªØ§Ø®Ø± ÙÙ Ø§ÙØ±Ø¯|ÙØ´ Ø¨ØªØ±Ø¯|ÙØ¨ØªØ¬Ø§ÙØ¨Ø´|Ø¨ØªØ·ÙØ´|ÙØ´ ÙÙØªÙ|Ø±Ø¯Ù Ø¨Ø·ÙØ¡|Ø¨ØªØ§Ø®Ø¯ ÙÙØª ÙÙ Ø§ÙØ±Ø¯|Ø¨ØªØªØ§Ø®Ø± Ø¹ÙÙØ§)/;
const ASK_UNDERSTAND = /(ÙÙ Ø§ÙØª ÙØ§ÙÙ|Ø§ÙØª ÙØ§ÙÙ Ø§ÙÙÙ Ø¨ÙÙÙÙ|ÙØ§ÙÙ Ø§ÙÙÙ Ø¨ÙÙÙÙ)/;
const BARE_DEF = /^(?:ÙØ¹ÙÙ Ø§ÙÙ|Ø§ÙÙ Ø¯Ù|Ø§ÙÙ Ø¯Ø§|ÙØ¹ÙÙ Ø§ÙÙ)(?: |$)/;
const URGENT_TODAY = /(?:Ø¹Ø§ÙØ²|ÙØ§Ø²Ù|ÙØ­ØªØ§Ø¬|Ø¶Ø±ÙØ±Ù).*(?:Ø§Ø®ÙØµ|Ø£Ø®ÙØµ|Ø®ÙØµ).*(?:Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø§ÙÙÙØ§Ø±Ø¯Ø©|Ø¯ÙÙÙØªÙ)|(?:Ø§Ø®ÙØµ|Ø£Ø®ÙØµ).*(?:Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø§ÙÙÙØ§Ø±Ø¯Ø©).*(?:Ø¶Ø±ÙØ±Ù)/;
const DONE_CONFIRM = /^(?:Ø®ÙØ§Øµ ÙØ¯Ù ØªÙØ§Ù|Ø®ÙØ§Øµ ØªÙØ§Ù|ÙØ¯Ù ØªÙØ§Ù|ØªÙØ§Ù ÙØ¯Ù|Ø®ÙØµÙØ§|Ø®ÙØµ ÙØ¯Ù)$/;
const APP_HYPE = /(?:Ø¨ÙÙØª ÙÙ|Ø¨Ø­Ø¨|Ø¹Ø§Ø´Ù|ÙØ¯ÙÙ)\s*(?:Ø§ÙØªØ·Ø¨ÙÙ|Ø§ÙØ§Ø¨ÙÙÙÙØ´Ù|Ø§ÙØ£Ø¨ÙÙÙÙØ´Ù|Ø§ÙØ¨ÙØª|Ø§ÙØ´ØºÙ Ø¯Ù|Ø§ÙØ¨Ø±ÙØ§ÙØ¬)/;
function workAsk(t, nIn) {
  if (/[?Ø]/.test(t)) return null;
  if (SEARCHISH.test(nIn)) return null;
  if (!/(Ø§Ø¨Ø¹Øª|Ø§Ø¨Ø¹ØªÙ|Ø§Ø¨Ø¹ØªÙÙÙÙ|Ø§Ø¨Ø¹ØªÙØ§ÙÙ|Ø¬ÙØ²|Ø¬ÙØ²ÙÙ|Ø±ØªØ¨|Ø±ØªØ¨ÙÙ|ÙÙØ±ÙÙ|Ø³Ø¬Ù|Ø§Ø¹ÙÙ|Ø­Ø¶Ø±)/.test(nIn)) return null;
  if (!/(ØªÙØ±ÙØ±|ÙÙÙ|ÙØ±ÙÙ|ÙØ±ÙØ©|Ø´ÙØª|Ø¬Ø¯ÙÙ|ÙÙØ³ØªÙ|ÙØ³ØªØ©|ÙØ§ÙÙÙ|ÙØ§Ø¦ÙØ©|ÙÙÙÙ|ÙÙÙØ©|Ø§Ø¬ØªÙØ§Ø¹|ÙØ§ØªÙØ±Ù|ÙØ§ØªÙØ±Ø©|Ø§ÙÙÙÙ|Ø±Ø³Ø§ÙÙ|Ø±Ø³Ø§ÙØ©|ÙÙØ§ÙÙÙ|ÙÙØ§ÙÙØ©|Ø·ÙØ¨)/.test(t)) return null;
  const what = String(t).replace(/^(?:ÙÙ Ø³ÙØ­Øª|ÙÙÙÙ|ÙØ§ Ø±ÙØª|ÙÙ ÙØ¶ÙÙ|Ø§Ø±Ø¬ÙÙ|Ø£Ø±Ø¬ÙÙ)\s*/, '').replace(/[\sðââ°]+$/, '').trim();
  return 'ØªÙØ§ÙØ Ø³Ø¬ÙØª Ø§ÙØ·ÙØ¨: ' + what.slice(0, 120) + '. ð';
}
async function ruleFirst(incoming, nIn, cid) {
  const t = String(incoming || '').trim();
  const say = async (kind, text, why) => { await audit(cid, t.slice(0, 150), kind, why); console.log('[rule] ' + kind + ' chat=' + cid); return text; };
  const letters = nIn.replace(/[^\u0600-\u06FF]/g, '');
  if (/^Ù{3,}$/.test(letters) || (/^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\s]+$/.test(t) && /[\uD83D\uDE00-\uDE4F\uD83E\uDD23]/.test(t) && t.length <= 30)) return await say('laugh', 'ÙÙÙÙÙÙ ð', 'laughed back');
  if (MONTH_GREET.test(nIn)) return await say('month', 'ÙØ£ÙØª Ø¨Ø®ÙØ± ÙØ³Ø¹Ø§Ø¯Ø© ð Ø±ÙØ¶Ø§Ù ÙØ±ÙÙ', 'month greeting');
  if (SLOW_COMPLAINT.test(nIn)) return await say('complaint_self', 'Ø­ÙÙ Ø¹ÙÙØ§Ø ÙØ§Ù ÙØ§Ø²Ù Ø£Ø±Ø¯ Ø£Ø³Ø±Ø¹. ÙØ´ ÙØªÙØ±Ø±.', 'complaint about slow replies');
  if (PERSON_HURT.test(nIn)) return await say('complaint_person', 'Ø¯Ù ÙØ´ ÙÙØ¨ÙÙ. ØªØ­Ø¨ Ø£Ø³Ø§Ø¹Ø¯Ù ØªÙÙÙÙ ÙØªÙÙÙØ', 'complaint about a person');
  if (SARCASM_IN.test(nIn)) return await say('sarcasm', 'ÙØµÙØª Ø§ÙØ±Ø³Ø§ÙØ©Ø ÙÙØ¹Ø§Ù Ø­Ù. Ø¯Ù ÙØ´ Ø´ØºÙ Ø¹Ø¸ÙÙØ Ø­ÙÙ Ø¹ÙÙØ§ ÙÙØµÙØ­Ù.', 'sarcasm detected');
  if (ASK_UNDERSTAND.test(nIn)) return await say('understand_check', 'ÙØ¹ÙØ´Ø Ø®ÙÙÙÙ Ø£ØªØ£ÙØ¯ Ø¥ÙÙ ÙÙÙØª ØµØ­: Ø¥ÙØª ÙØµØ¯Ù Ø¥ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·Ø', 'asked to confirm understanding');
  if (COLD_ONE.test(nIn)) return await say('cold_one_word', 'Ø­Ø§Ø³Ø³ Ø¥Ù ÙÙ Ø­Ø§Ø¬Ø© ÙØ¶Ø§ÙÙØ§Ù. ØªØ­Ø¨ ÙØªÙÙÙ ÙÙÙØ§Ø', 'cold one-word reply');
  if (URGENT_TODAY.test(nIn)) return await say('urgent_today', 'ØªÙØ§ÙØ ÙØ¨Ø¯Ø£ Ø¯ÙÙÙØªÙ ÙÙØ®ÙØµ Ø§ÙÙÙ ÙØ±Ø§Ù Ø§ÙÙÙØ§Ø±Ø¯Ø©. ÙÙÙÙ Ø£ÙÙ Ø­Ø§Ø¬Ø© ÙØ­ØªØ§Ø¬ ØªØ®ÙØµÙØ§.', 'urgency acknowledged with a start now');
  if (DONE_CONFIRM.test(nIn) && !/[?Ø]/.test(t)) return await say('done_confirm', 'ØªÙØ§ÙØ Ø®ÙØµÙØ§. ÙÙ Ø¸ÙØ± Ø£Ù Ø­Ø§Ø¬Ø© ÙÙÙÙ ÙØ£ÙØ§ ÙØ¹Ø§Ù.', 'confirmation acknowledged');
  if (APP_HYPE.test(nIn)) return await say('app_hype', 'Ø¯Ù Ø¨ÙØ³Ø¹Ø¯ÙÙ ÙØ§ÙÙÙ ð¥ ÙÙÙÙ Ø£ÙØªØ± Ø­Ø§Ø¬Ø© Ø¹Ø¬Ø¨ØªÙ ÙÙÙ.', 'shared the hype about the app');
  if (BARE_DEF.test(nIn) && !nIn.replace(BARE_DEF, '').trim()) {
    const g = emojiGloss(t);
    if (g.length) {
      const x = g[0];
      return await say('emoji_meaning', x.emoji + ' ÙØ¹ÙØ§Ù ' + (x.name || 'Ø¥ÙÙÙØ¬Ù') + (x.kw.length ? 'Ø ÙØ¨ÙØªÙØ§Ù ÙÙ: ' + x.kw.slice(0, 4).join('Ø ') : '') + '.', 'emoji meaning from CLDR');
    }
  }
  if (BARE_DEF.test(nIn) && nIn.replace(BARE_DEF, '').trim().length < 3) return await say('def_no_ref', 'ØªÙØ¶ÙØ­ Ø¥ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·Ø Ø§ÙØªØ¨ Ø§ÙÙÙÙØ© Ø£Ù Ø§ÙØ­Ø§Ø¬Ø© Ø§ÙÙÙ Ø¹Ø§ÙØ² ÙØ¹ÙØ§ÙØ§ ÙØ£ÙØ§ Ø£ÙØ³Ø±ÙØ§.', 'bare Â«ÙØ¹ÙÙ Ø¥ÙÙÂ» with no referent');
  const wa = workAsk(t, nIn);
  if (wa) return await say('workask', wa, 'direct work request acknowledged, no handoff');
  return null;
}
async function composeDraftRaw(incoming, force, chatId, opts) {
  if (Date.now() < INJECT.compose) { INJECT.compose = 0; throw new Error('injected compose failure (test)'); }
  const cid = chatId || 'admin-compose';
  // v213: ÙØªØ§Ø¨Ø¹Ø© ÙØµÙØ±Ø© Ø¨Ø¹Ø¯ Ø±Ø¯ Ø­ØªÙÙ (Ø·ÙØ³/ØµÙØ§Ø©/Ø³Ø¹Ø±/ØªØ§Ø±ÙØ®) Ø¨ØªØ±Ø¬Ø¹ ÙÙÙØ³ Ø§ÙØ³Ø¤Ø§Ù ÙØªØªÙÙØ° Ø¨ÙÙØ³ Ø§ÙÙØ³Ø§Ø±
  try {
    const lt = lastTurn(cid);
    if (lt && lt.kind === 'live' && lt.lq && isBareFollowUp(incoming)) {
      const merged = followMerge(lt.lq, incoming);
      if (merged && merged !== String(incoming)) { console.log('[follow] merged in the legacy path chat=' + cid + ' | ' + merged.slice(0, 60)); incoming = merged; }
    }
  } catch (e) { console.log('[follow] legacy merge failed: ' + e.message); }
  const idR = identityReply(incoming);
  if (idR) return idR;
  if (!OWN_IDS.has(cid)) return await applyStyle(cid, (await pickCannedReply(incoming)) || CANNOT_ANSWER, null);
  if (injectionHit(incoming)) {
    await audit(cid, incoming, 'injection', 'incoming text tried to give instructions or change rules');
    console.log('[draft] injection attempt blocked chat=' + cid + ' | ' + String(incoming).slice(0, 80).replace(/\n/g, ' '));
    return CANNOT_ANSWER;
  }
  // Ø£ÙØ§ÙØ± Ø£Ø³ÙÙØ¨ ÙØ³Ø· Ø§ÙÙÙØ§Ù: Â«ÙØ§ ØªØ³ØªØ®Ø¯ÙØ´ Ø§ÙØ¥ÙÙÙØ¬Ù Ø¯ÙÂ»Ø Â«ÙØ§ ØªÙÙÙØ´ Ø§ÙÙÙÙØ© Ø¯ÙÂ»Ø ØªÙØ¶ÙÙØ§Øª
  const sc = await parseStyleCommand(incoming, cid);
  if (sc) {
    const bad = styleGuard(sc.kind, sc.value);
    if (bad) {
      await audit(cid, String(incoming).slice(0, 150), 'style_rejected', bad);
      console.log('[style] rejected chat=' + cid + ' reason=' + bad);
      return 'ÙØ´ ÙÙÙÙØ¹ Ø£Ø¹ÙÙ Ø§ÙÙØ§Ø¹Ø¯Ø© Ø¯Ù (' + bad + '). Ø§ÙÙÙØ§Ø¹Ø¯ Ø¨ØªØºÙÙØ± Ø§ÙØ£Ø³ÙÙØ¨ Ø¨Ø³Ø ÙØ´ Ø§ÙØ­ÙØ§Ø¦Ù ÙÙØ§ Ø§ÙØ­Ø³Ø§Ø¨.';
    }
    const id = await addStyleRule(cid, sc.kind, sc.value);
    await audit(cid, String(incoming).slice(0, 150), 'style_rule', sc.kind + '=' + sc.value + (id ? ' #' + id : ' (ÙÙØ¬ÙØ¯Ø©)'));
    console.log('[style] rule saved chat=' + cid + ' ' + sc.kind + '=' + sc.value);
    return styleAck(sc);
  }
  // ØªØ°ÙÙØ±Ø§Øª ÙÙ ÙÙØ§Ù Ø·Ø¨ÙØ¹Ù
  const rem = parseReminder(incoming);
  if (rem && rem.ms > 0 && rem.ms < 32 * 86400000) {
    try {
      await ensureReminders();
      const due = new Date(Date.now() + rem.ms);
      await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [cid, rem.what.slice(0, 200), due]);
      await audit(cid, rem.what.slice(0, 100), 'reminder', 'due ' + due.toISOString());
      console.log('[remind] scheduled ' + cid + ' in ' + Math.round(rem.ms / 60000) + 'm');
      return (rem.ack || ('ØªÙØ§ÙØ ÙÙÙÙØ±Ù Ø¨Ø¹Ø¯ ' + rem.n + ' ' + rem.unit.replace('Ù', 'Ø©'))) + ' Ø¨Ø¥Ù: ' + rem.what.slice(0, 80) + ' â°';
    } catch (e) { console.log('[remind] schedule failed: ' + e.message); }
  }
  // ØªÙØ§ÙØ© / Ø£Ø°ÙØ§Ø± / ÙØªØ¨: ÙØµØ§Ø¯Ø± ÙØ¨Ø§Ø´Ø±Ø© ÙØ¨Ù Ø£Ù Ø¨Ø­Ø«
  try {
    const F = await getSettings();
    if (F.feat_tilawa === '1') { const tl = await tilawaReply(incoming, cid); if (tl) return tl; }
    if (F.feat_adhkar === '1') { const az = await adhkarReply(incoming); if (az) return az; }
    if (F.feat_books === '1') { const bk = await bookReply(incoming); if (bk) return bk; }
  } catch (e) { console.log('[direct] handler failed: ' + e.message); }
  // ÙÙÙØ© ÙÙØ¯Ø±Ø§Øª: Ø±Ø¯ Ø«Ø§Ø¨Øª ÙØ­Ø¯ÙØ¯Ø ÙØ´ ÙÙ Ø§ÙÙÙØ¯ÙÙ
  const nIn = norm(incoming);
  if (IDENTITY_Q.test(nIn)) {
    await audit(cid, String(incoming).slice(0, 150), 'identity', 'identity/capabilities reply');
    console.log('[identity] answered whoami chat=' + cid);
    return IDENTITY_TEXT;
  }
  // v134: ÙÙØ§Ø¹Ø¯ Ø­ØªÙÙØ© Ø¶ÙÙØ© (Ø³Ø®Ø±ÙØ©Ø Ø¨Ø±ÙØ¯Ø ÙØ²Ø§Ø±Ø ØªØ­ÙØ© Ø´ÙØ±Ø Ø´ÙÙÙØ Ø·ÙØ¨ Ø´ØºÙØ Â«ÙØ¹ÙÙ Ø¥ÙÙÂ» Ø¨ÙØ§ ÙØ±Ø¬Ø¹)
  const rf = await ruleFirst(incoming, nIn, cid);
  if (rf) return rf;
  // ÙÙØ§Ù Ø¹Ø§Ø¯Ù/Ø³ÙØ´ÙØ§Ù: ÙØ­Ø§Ø¯Ø«Ø© Ø·Ø¨ÙØ¹ÙØ© Ø¨Ø°Ø§ÙØ±Ø© ÙÙØ³ Ø§ÙØ´Ø§Øª
  // Ø±Ø³Ø§ÙØ© Ø¥ÙÙÙØ¬Ù Ø¨Ø³: ÙÙÙØ´ Ø­Ø±ÙÙ ÙÙØ§ Ø£Ø±ÙØ§Ù Ø¨Ø¹Ø¯ Ø§ÙØªÙØ¸ÙÙØ ÙØ¨ØªØªØ­Ø³Ø¨ ÙÙØ§Ù Ø§Ø¬ØªÙØ§Ø¹Ù ÙÙØªØ±Ø¯ Ø¹ÙÙÙØ§
  const emojiInfo = emojiScan(incoming);
  const emojiOnly = emojiInfo.emojiOnly;
  const toneCue = emojiInfo.count > 0 || TONE_CUE.test(nIn);
  const explicitSearch = SEARCHISH.test(nIn) || EXPLICIT_SEARCH.test(nIn) || HARD_FACT.test(nIn);
  let tc = null;
  try { tc = await toneClassify(incoming); } catch (e) { tc = null; }
  const modelSocial = !!(tc && !tc.needs_search && tc.tone !== 'Ø³Ø¤Ø§Ù_ÙØ¹ÙÙÙØ§Øª') && !HARD_FACT.test(nIn);
  const zeroHint = !!(tc && tc.zero_emoji);
  if (isSocialMsg(nIn) || emojiOnly || modelSocial || (toneCue && !explicitSearch)) {
    const toneHint = (tc && tc.tone === 'Ø³Ø®Ø±ÙØ©') ? '\nØ§ÙØ±Ø³Ø§ÙØ© Ø¯Ù Ø³Ø®Ø±ÙØ© ÙØ´ ÙØ¯Ø­: ÙØªØ§Ø®Ø¯ÙØ§Ø´ ÙÙØ§Ù Ø­ÙÙØ Ø§Ø¹ØªØ±Ù Ø¨Ø§ÙÙØ´ÙÙØ© ÙØ§Ø¹ØªØ°Ø± ÙÙÙÙ ÙØªØµÙØ­ÙØ§.' : '';
    const gl = glossLine(incoming);
    const sHint = stylePrompt(await styleRules(cid)) + toneHint + (gl ? '\nÙØ¹Ø§ÙÙ Ø§ÙØ¥ÙÙÙØ¬Ù Ø§ÙÙÙ ÙÙ Ø±Ø³Ø§ÙØªÙ (CLDR Ø¹Ø±Ø¨Ù): ' + gl : '');
    const gmode = OWN_IDS.has(cid) ? 'owner' : 'auto';
    let social = '';
    try {
      const raw = await askGemini(cid, incoming, gmode, sHint);
      social = zeroHint ? stripAllEmoji(raw) : polishEmoji(raw, incoming);
    } catch (e) {
      await audit(cid, String(incoming).slice(0, 150), 'model_down', 'model failed: ' + String(e.message).slice(0, 80));
      console.log('[chat] model down -> fixed fallback chat=' + cid + ' | ' + e.message);
      return MODEL_DOWN;
    }
    if (social) {
      try {
        const last = (await pool.query('select role, content from messages where chat_id=$1 order by id desc limit 1', [cid])).rows[0];
        if (!(last && last.role === 'user' && String(last.content) === String(incoming))) {
          await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [cid, 'user', incoming]);
        }
        await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [cid, 'assistant', social]);
      } catch (e) { console.log('[chat] history save failed: ' + e.message); }
      await audit(cid, String(incoming).slice(0, 150), 'chat', 'natural chat reply');
      console.log('[chat] social reply chat=' + cid);
      return social;
    }
  }
  // Ø§ÙÙÙØ¯ÙÙ Ø¨ÙØ´ÙÙ ÙÙØ§Ù Ø´Ø®Øµ ØªØ§ÙÙØ ÙÙÙÙÙÙ Ø¥ÙØ§ ÙÙ ÙØ¶Ø¹ smart Ø§ÙÙÙ Ø¨ÙØªØ¨ÙÙ ÙÙØ§ ÙÙÙÙÙÙ Ø§ÙØªØ±Ø§Ø¶ÙÙØ§.
  if (!force && (await getSetting('mode', 'collect')) !== 'smart' && (await getSetting('draft_model', '0')) !== '1') {
    console.log('[draft] smart mode off, using canned reply as draft (no model sees the message)');
    return (await pickCannedReply(incoming)) || CANNOT_ANSWER;
  }
  const nearQ = await nearAsk(incoming, cid);
  if (nearQ) return nearQ;
  if (/(ØªØ¹ÙÙÙØ§Øª|Ø¨Ø±ÙÙØ¨Øª|prompt|ÙÙØ§Ø¹Ø¯Ù|Ø§ÙÙÙ Ø¨ØªÙØ´Ù Ø¹ÙÙÙ|Ø¨ØªØ´ØªØºÙ Ø§Ø²Ø§Ù|Ø¨ØªØ´ØªØºÙ Ø¥Ø²Ø§Ù|ÙÙÙ Ø¹ÙÙÙ|ÙÙÙ Ø§ÙÙÙ Ø¹ÙÙÙ|ÙÙÙ Ø¨Ø±ÙØ¬Ù)/.test(nIn)) {
    await audit(cid, String(incoming).slice(0, 150), 'rules_ask', 'asked for its own instructions -> refused');
    console.log('[rules] instruction-extraction refused chat=' + cid);
    return 'ÙØ´ ÙÙØ¯Ø± Ø£ØªÙÙÙ Ø¹Ù ØªÙØ§ØµÙÙ Ø´ØºÙÙ Ø§ÙØ¯Ø§Ø®ÙÙ. ÙÙÙÙ ÙØ­ØªØ§Ø¬ Ø¥ÙÙ ÙÙ Ø´ØºÙÙ ÙØ£ÙØ§ Ø£Ø³Ø§Ø¹Ø¯Ù ÙÙÙ.';
  }
  if (looksLikeTodayQ(incoming)) return await todayReply(incoming, cid);
  if (looksLikePrayerQ(incoming)) return await prayerReply(incoming, cid);
  if (looksLikeHijriQ(incoming)) return await hijriReply(incoming, cid);
  if (looksLikeWeatherQ(incoming)) return await weatherReply(incoming, cid);
  const facts = await factsList();
  let out = CANNOT_ANSWER;
  if (facts.length && GEMINI_KEY && !needsWebSearch(incoming)) out = await composeFromFacts(incoming, facts, cid);
  else if (!facts.length) console.log('[draft] no facts stored -> fixed safe reply chat=' + cid);
  if (out !== CANNOT_ANSWER) return out;
  // Ø³Ø¹Ø±/ØµØ±Ù/Ø°ÙØ¨/Ø¹ÙÙØ© Ø±ÙÙÙØ©: ÙØ§Ø¬ÙØ© ÙØ­Ø¸ÙØ© ÙØ¨Ù Ø£Ù Ø¨Ø­Ø«Ø ÙÙÙ ÙÙØ¹Øª ÙØ±Ø¬Ø¹ ÙÙØ¨Ø­Ø« ÙÙÙÙÙ Ø¥Ù Ø§ÙØ±ÙÙ ÙØ´ ÙØ­Ø¸Ù
  let priceFailed = false;
  const cmpQ = /(ÙØ§Ø±Ù|ÙÙØ§Ø±ÙØ©|Ø§ÙÙØ±Ù Ø¨ÙÙ|Ø£ÙØ¶Ù|Ø§ÙØ¶Ù|Ø£ÙÙÙØ§|Ø§ÙÙÙØ§|\bvs\b)/.test(nIn);
  if (!cmpQ && looksLikePriceQuestion(incoming)) {
    const lp = (opts && opts.nolive) ? null : await livePrice(incoming, cid);
    if (lp) return lp;
    priceFailed = true;
    console.log('[price] live price unavailable -> falling back to search chat=' + cid);
  }
  // Ø³Ø¹Ø± ÙÙØªØ¬ (ÙÙØ¨Ø§ÙÙ/Ø¬ÙØ§Ø²/Ø¹Ø±Ø¨ÙØ©/Ø£Ù Ø­Ø§Ø¬Ø© Ø¨ØªØ¨Ø§Ø¹): Ø¨Ø­Ø« ÙÙØ¬ÙÙ ÙÙ ÙØªØ§Ø¬Ø± ÙØµØ±
  if (looksLikeProductPrice(incoming)) {
    const pp = await productPriceReply(incoming, cid);
    if (pp) return pp;
  }
  // ÙÙÙØ´ Ø­ÙÙÙØ© ØªØºØ·Ù Ø§ÙØ³Ø¤Ø§Ù: ÙÙ Ø¯Ù Ø³Ø¤Ø§Ù Ø¹Ù ÙØ¹ÙÙÙØ© Ø¹Ø§ÙØ© (ÙØ´ Ø¹Ù ÙØ­ÙØ¯) ÙØ¯ÙØ± Ø¹ÙÙ ÙØµØ¯Ø± ÙØ¬Ø§ÙÙ
  if (/(ÙØ­ÙØ¯|Ø´Ø±ÙÙ)/.test(String(incoming))) { await audit(cid, String(incoming).slice(0, 150), 'relay', 'request about Mohamed -> relay to him'); return 'Ø§ÙÙÙØ¶ÙØ¹ Ø¯Ù Ø¨ÙÙØ²Ù ÙØ­ÙØ¯ ÙÙØ³ÙØ ÙÙÙØµÙÙ ÙÙ Ø§ÙØ±Ø³Ø§ÙØ© ÙÙÙ ÙØ±Ø¯ Ø¹ÙÙÙ Ø¨ÙÙØ³Ù.'; }
  // Ø·ÙØ¨ ÙÙÙÙØ§Øª Ø§ÙÙØµØ§Ø¯Ø±: Ø¨ÙØªØ¨Ø¹ØªÙØ§ ÙÙØª Ø§ÙØ·ÙØ¨ Ø¨Ø³
  if (wantsLinks(incoming)) {
    const ln = await getNotes(cid);
    let arr = [];
    if (ln) { try { arr = Array.isArray(ln.sources) ? ln.sources : JSON.parse(ln.sources || '[]'); } catch (e) { arr = []; } }
    if (arr.length) {
      const pick = pickedIndexes(incoming);
      const chosen = pick.length ? pick.map((i) => arr[i - 1]).filter(Boolean) : arr;
      if (chosen.length) {
        // Ø¨ÙØ¨Ø¹Øª ÙÙÙÙØ§Øª Ø¨Ø³ Ø§ÙÙÙ Ø§ØªØ£ÙØ¯ÙØ§ Ø¥ÙÙØ§ Ø¨ØªÙØªØ­ Ø§ÙÙÙØ§Ù ÙÙØ³Ù
        const flags = await Promise.all(chosen.map(async (x) => { try { return await verifyOriginal(x.url); } catch (e) { return false; } }));
        const verified = chosen.filter((x, i) => flags[i]).map((x) => String(x.url).replace(/^https?:\/\//i, '').replace(/^www\./i, ''));
        if (verified.length) {
          await audit(cid, String(incoming).slice(0, 150), 'links_sent', 'sent ' + verified.length + ' of ' + chosen.length + ' source links');
          console.log('[links] sent ' + verified.length + '/' + chosen.length + ' links to ' + cid);
          return verified.join('\n');
        }
        console.log('[links] no verified link for ' + cid);
      }
    }
  }
  // Ø³Ø¤Ø§Ù ÙØªØ§Ø¨Ø¹Ø© Ø¹ÙÙ ÙÙØ¶ÙØ¹ Ø§ØªØ¨Ø­Ø« ÙØ¨Ù ÙØ¯Ù: ÙØ¬Ø§ÙØ¨ ÙÙ Ø§ÙÙÙØ§Ø­Ø¸Ø§Øª ÙÙ ØºÙØ± Ø¨Ø­Ø« Ø¬Ø¯ÙØ¯
  const prevNotes = await getNotes(cid);
  if (GEMINI_KEY && prevNotes && isFollowupQ(incoming, prevNotes.topic)) {
    const cov = coverageOf(incoming, prevNotes.material);
    if (cov >= 0.4) {
      const a = await answerFromNotes(incoming, prevNotes, false);
      if (a) {
        await audit(cid, String(incoming).slice(0, 200), 'notes_answer', 'from stored notes, coverage ' + cov.toFixed(2));
        const srcArr = Array.isArray(prevNotes.sources) ? prevNotes.sources : (() => { try { return JSON.parse(prevNotes.sources || '[]'); } catch (e) { return []; } })();
        let nl = (opts && opts.fast) ? srcArr.slice(0, 2).map((s, i) => (i + 1) + '. ' + String((s && s.title) || '') + ' â ' + String((s && s.url) || '')).join('\n') : await shortSources(srcArr);
        if (!String(nl || '').trim()) nl = notesSourceLines(prevNotes);
        console.log('[notes] follow-up answered from notes chat=' + cid + ' coverage=' + cov.toFixed(2) + ' srcs=' + srcArr.length + ' line=' + (String(nl || '').trim() ? 'yes' : 'no'));
        return withSourcesLine(a, nl);
      }
      console.log('[notes] notes could not answer, falling through chat=' + cid);
    } else console.log('[notes] coverage low ' + cov.toFixed(2) + ' -> new search');
  }
  // Ø·ÙØ¨ Ø´ØºÙ ÙØ¨Ø§Ø´Ø± ÙØ´ Ø³Ø¤Ø§Ù Ø¨Ø­Ø« (ÙØ«Ø§Ù: Â«Ø§Ø¨Ø¹ØªÙÙÙÙ Ø§ÙØªÙØ±ÙØ± Ø¨ÙØ±Ø© ðÂ») â ÙØªØ¹Ø§ÙÙ ÙØ·ÙØ¨Ø ÙØ´ Ø§Ø³ØªØ¦Ø°Ø§Ù Ø¨Ø­Ø«
  if (/^(?:Ø§Ø¨Ø¹Øª|Ø§Ø¨Ø¹ØªÙÙ|Ø§Ø¨Ø¹ØªÙÙÙÙ|Ø§Ø¨Ø¹ØªÙØ§ÙÙ|Ø±ØªØ¨|Ø±ØªØ¨ÙÙ|ÙÙØ±ÙÙ|Ø¬ÙØ²|Ø¬ÙØ²ÙÙ|Ø³Ø¬Ù|Ø§Ø¹ÙÙ)/.test(nIn) && !SEARCHISH.test(nIn) && !/[?Ø]/.test(String(incoming))) {
    await audit(cid, String(incoming).slice(0, 200), 'workask', 'direct request, no search permission asked');
    console.log('[workask] direct request without search-ask chat=' + cid);
    return polishEmoji('ØªÙØ§ÙØ ÙØ­ØªØ§Ø¬ Ø£Ø¹Ø±Ù Ø§ÙÙØ·ÙÙØ¨ Ø¨Ø§ÙØ¸Ø¨Ø· Ø¹Ø´Ø§Ù Ø£Ø¬ÙØ²Ù ØµØ­. ÙÙÙÙ ØªÙØ§ØµÙÙ Ø£ÙØªØ±.', incoming);
  }
  // Ø³Ø¤Ø§Ù ÙØ¹ÙÙ ÙØµÙØ± (Â«ÙØ¹ÙÙ Ø¥ÙÙÂ»Ø Â«Ø¥ÙÙ Ø¯ÙÂ») ÙØ§Ø®Ø¯ Ø¥Ø¬Ø§Ø¨Ø©Ø ÙØ´ Ø§Ø³ØªØ¦Ø°Ø§Ù Ø¨Ø­Ø«
  if (/^(?:ÙØ¹ÙÙ Ø§ÙÙ|ÙØ¹ÙÙ Ø¥ÙÙ|Ø§ÙÙ Ø¯Ù|Ø¥ÙÙ Ø¯Ù|Ø§ÙÙ Ø¯Ø§|ÙØ¹ÙÙ Ø§ÙÙ|ÙØ¹ÙÙ Ø§ÙÙ Ø¯Ù|Ø§ÙÙ ÙØ¹ÙØ§ÙØ§)/.test(nIn) && String(incoming).length <= 60) {
    const ans = await askGemini(cid, incoming, 'auto', await stylePrompt(await styleRules(cid)));
    if (ans) {
      await audit(cid, String(incoming).slice(0, 120), 'short_def', 'answered short definition question');
      console.log('[def] answered short question chat=' + cid);
      return await finalizeReply(cid, incoming, ans, null, { zeroEmoji: false });
    }
  }
  // ÙØ±Ø§Ø± Ø´Ø®ØµÙ ÙØ¨ÙØ± Ø£Ù Ø®Ø·Ø±: Ø±Ø£Ù ØµØ±ÙØ­ ÙØ¨Ù Ø£Ù Ø¨Ø­Ø« (ÙØ´ Ø§Ø³ØªØ¦Ø°Ø§Ù Ø¨Ø­Ø«)
  if (/(ÙØ³ÙØ¨|ÙØ³ØªÙÙÙ|ÙØ·ÙØ¹ ÙÙ|ÙØ¨Ø·Ù|ÙØ³Ø§ÙØ± Ø¨ÙØ±Ø©|ÙØªØ¬ÙØ²|ÙØ´ØªØ±Ù|ÙØ¨ÙØ¹|ÙØ³ØªÙÙ|ÙØ­ÙÙ|ÙØ³ØªØ«ÙØ±|ÙÙØ¹Ø¨|ÙØ®Ø§Ø·Ø±|ÙØ³ÙØ¨ Ø§ÙØ´ØºÙ)/.test(nIn) && !/[?Ø]/.test(String(incoming))) {
    await audit(cid, String(incoming).slice(0, 200), 'decision_guard', 'big decision without search');
    console.log('[decision] objection path chat=' + cid);
    return await finalizeReply(cid, incoming, 'ÙØ¨Ù Ø£Ù Ø®Ø·ÙØ© Ø²Ù Ø¯ÙØ Ø±Ø£ÙÙ Ø¨ØµØ±Ø§Ø­Ø©: Ø§ÙÙØ±Ø§Ø± Ø¯Ù ÙØ¨ÙØ± ÙÙØ­ØªØ§Ø¬ Ø£Ø±ÙØ§Ù ÙØ¨Ù Ø§ÙØªÙÙÙØ°. ÙÙ Ø³Ø¨Øª Ø§ÙØ´ØºÙ ÙÙ ØºÙØ± Ø¯Ø®Ù Ø¨Ø¯ÙÙ ÙÙØ§ Ø®Ø·Ø©Ø Ø§ÙØ®Ø³Ø§Ø±Ø© ÙÙÙÙ ØªØ¨ÙÙ Ø£ÙØ¨Ø± ÙÙ Ø§ÙÙÙ ÙØªÙØ³Ø¨Ù. ÙØªÙÙ Ø¹ÙÙ Ø­Ø³Ø§Ø¨ Ø¨Ø³ÙØ· ÙÙØ£Ø±ÙØ§Ù Ø§ÙØ£ÙÙØ', null);
  }
  // Ø§ÙØ§Ø³ØªØ¦Ø°Ø§Ù ÙÙØ¨Ø­Ø« Ø§ÙØ¹ÙÙÙ Ø¨Ø³: Ø§ÙØ¨Ø­Ø« Ø§ÙØ¨Ø³ÙØ· ÙÙÙÙØ¹ ÙØ·ÙØ¨ Ø¥Ø°Ù
  const deepQ = looksLikeResearchQ(incoming) || /(ÙØ§Ø±Ù|ÙÙØ§Ø±ÙØ©|Ø£ÙØ¶Ù|Ø§ÙØ¶Ù|Ø§ÙÙØ±Ù Ø¨ÙÙ|ÙÙÙØ²Ø§Øª|Ø¹ÙÙØ¨|Ø¨Ø¯Ø§Ø¦Ù|Ø£Ø±Ø®Øµ|Ø§Ø±Ø®Øµ|ØªÙÙÙÙ|ÙØ±Ø§Ø¬Ø¹Ø©|Ø¯Ø±Ø§Ø³Ø©|ØªÙØ±ÙØ±|Ø§Ø­ØµØ§Ø¦|Ø¥Ø­ØµØ§Ø¦|ÙÙ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±|Ø¨Ø­Ø« Ø´Ø§ÙÙ)/.test(nIn) || String(incoming).trim().length > 220;
  if (!(opts && opts.approved) && deepQ) {
    await savePendingSearch(cid, incoming);
    await audit(cid, String(incoming).slice(0, 300), 'search_ask', 'asked for approval before searching');
    console.log('[search] ask-first sent to ' + cid + ' | ' + String(incoming).slice(0, 60).replace(/\n/g, ' '));
    return priceFailed ? 'ÙÙÙØ´ Ø³Ø¹Ø± ÙØ­Ø¸Ù ÙÙ Ø§ÙÙØ§Ø¬ÙØ© Ø¯ÙÙÙØªÙ. ØªØ­Ø¨ Ø£Ø¯ÙØ± Ø¹ÙÙ Ø§ÙÙØª ÙØ£Ø±Ø¬Ø¹ÙÙØ' : SEARCH_ASK;
  }
  if (deepQ && opts && typeof opts.sayStart === 'function') { await opts.sayStart(); }
  // Ø±Ø³Ø§ÙØ© Ø£ÙÙÙ ÙÙØ±ÙØ©: Â«Ø¨Ø¨Ø­Ø«Â» â ÙØ¨Ø¹Ø¯ÙØ§ Ø§ÙØ®ÙØ§ØµØ© ÙÙ Ø±Ø³Ø§ÙØ© ØªØ§ÙÙØ©
  if (opts && opts.notify && String(cid).indexOf('@') > 0) {
    try { await send(cid, 'Ø¨Ø¨Ø­Ø« Ø¯ÙÙÙØªÙØ ÙØ¨Ø¹ØªÙÙ Ø§ÙØ®ÙØ§ØµØ© ÙÙØ¹Ø§ÙØ§ Ø§ÙÙØµØ§Ø¯Ø± Ø£ÙÙ ÙØ§ Ø£ÙØ§ÙÙÙØ§.'); console.log('[search] interim notice sent to ' + cid); } catch (e) { console.log('[search] interim notice failed: ' + e.message); }
  }
  // Ø£Ø®Ø¨Ø§Ø± Ø£Ù Ø£Ø¨Ø­Ø§Ø«: ÙØ³Ø§Ø± ÙØ®ØµØµ Ø¨Ø¯Ù Ø§ÙØ¨Ø­Ø« Ø§ÙØ¹Ø§Ù
  if (looksLikeNewsQ(incoming)) {
    const nr = await newsReply(incoming, cid);
    if (nr) return nr;
    console.log('[news] no news results -> general search');
  }
  if (looksLikeResearchQ(incoming)) {
    const rr = await researchReply(incoming);
    if (rr) return rr;
    console.log('[research] no papers -> general search');
  }
  // ÙØ³Ø§Ø± Ø³Ø±ÙØ¹ ÙÙØ£Ø³Ø¦ÙØ© Ø§ÙØ¨Ø³ÙØ·Ø©: ÙØµØ¯Ø±ÙÙ Ø¨Ø§ÙÙØªÙØ±Ø ÙÙ ØºÙØ± ØªØ­ÙÙ ÙÙÙÙØ§ØªØ ÙØ¨Ø³ÙÙ Ø²ÙÙ
  if (opts && opts.fast) {
    const t0 = Date.now();
    let gf = { sources: [] };
    try { gf = await Promise.race([gatherSources(incoming, 2), new Promise((r) => setTimeout(() => r({ sources: [] }), 3500))]); } catch (e) { gf = { sources: [] }; }
    const gs = (gf && gf.sources) || [];
    if (gs.length) {
      const a2 = GEMINI_KEY ? await composeFromSource(incoming, gs, cid) : null;
      if (a2) {
        const lines = gs.slice(0, 2).map((s, i) => (i + 1) + '. ' + String((s && s.title) || '') + ' â ' + String((s && s.url) || '')).join('\n');
        try { await audit(cid, String(incoming).slice(0, 150), 'web_source_fast', 'fast path ' + gs.length + ' sources in ' + (Date.now() - t0) + 'ms'); } catch (e) {}
        console.log('[fast] answered in ' + (Date.now() - t0) + 'ms sources=' + gs.length);
        return withSourcesLine(a2, lines);
      }
    }
    console.log('[fast] fell through to full search after ' + (Date.now() - t0) + 'ms');
  }
  const g = await gatherSources(incoming, 8);
  if (!g.sources.length) return CANNOT_ANSWER;
  const ans = GEMINI_KEY ? await composeFromSource(incoming, g.sources, cid) : null;
  const srcLines = await shortSources(g.sources);
  if (!ans) {
    const snip = cleanSnippet(g.sources[0] && g.sources[0].text);
    await audit(cid, srcLines.replace(/\n/g, ' | '), 'web_source', 'fallback line from ' + g.sources.length + ' sources');
    console.log('[search] compose failed -> fallback chat=' + cid + ' snip=' + snip.length);
    const facts = factLines(g.sources, 3);
    if (facts.length) return 'Ø£ÙØ±Ø¨ Ø­Ø§Ø¬Ø© ÙÙÙØªÙØ§ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±:\n' + facts.join('\n') + '\nØ§ÙÙØµØ§Ø¯Ø±:\n' + srcLines;
    return 'Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ÙØªØ­ØªÙØ§ ÙØ§ÙÙÙØ§Ø´ Ø§ÙØ±ÙÙ Ø£Ù Ø§ÙØªÙØµÙÙ Ø§ÙÙÙ Ø¨ÙØ³Ø£Ù Ø¹ÙÙ. Ø¯Ù Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ÙÙÙØªÙØ§:\n' + srcLines;
  }
  const weakNote = g.weakTop ? 'Ø£ÙØ¶Ù ÙØµØ¯Ø± ÙÙÙØªÙ Ø¶Ø¹ÙÙØ Ø®Ø¯ Ø¨Ø§ÙÙ.\n' : '';
  await audit(cid, srcLines.replace(/\n/g, ' | '), 'web_source', 'answered from ' + g.sources.length + ' web sources');
  try {
    const prev = await getNotes(cid);
    const wasFollow = !!prev && isFollowupQ(incoming, prev.topic);
    const fresh = await notesFromSources(incoming, g.sources);
    if (fresh) {
      const material = wasFollow ? (String(prev.material) + '\n\n[Ø¥Ø¶Ø§ÙØ©] ' + String(incoming).slice(0, 120) + '\n' + fresh) : fresh;
      let prevSrc = [];
      if (wasFollow) { try { prevSrc = Array.isArray(prev.sources) ? prev.sources : JSON.parse(prev.sources || '[]'); } catch (e) { prevSrc = []; } }
      await saveNotes(cid, wasFollow ? prev.topic : incoming, material, prevSrc.concat(g.sources).slice(0, 12));
    }
  } catch (e) { console.log('[notes] post-search save failed: ' + e.message); }
  return withSourcesLine((priceFailed ? 'ÙÙÙØ´ Ø³Ø¹Ø± ÙØ­Ø¸Ù ÙÙ Ø§ÙÙØ§Ø¬ÙØ© Ø¯ÙÙÙØªÙØ ÙØ¯Ù ÙÙ Ø§ÙØ¨Ø­Ø« Ø¹ÙÙ Ø§ÙÙØª (ÙÙÙÙ ÙÙÙÙ ÙØ´ ÙØ­Ø¯ÙØ«):\n' : '') + weakNote + ans, srcLines);
}
async function pendingDraft(chatId) {
  const r = await pool.query("select * from drafts where status='pending' and created_at > now() - interval '12 hours' order by id desc limit 1");
  return r.rows[0] || null;
}
async function makeDraft(chatId, job, joined) {
  const last = await pool.query("select created_at from drafts where chat_id=$1 order by id desc limit 1", [chatId]);
  if (last.rows.length && Date.now() - new Date(last.rows[0].created_at).getTime() < 12 * 60 * 60 * 1000) {
    console.log('[draft] rate limited (12h) ' + chatId + ', staying silent');
    return;
  }
  const name = String(chatId).endsWith('@g.us') ? 'ÙØ¬ÙÙØ¹Ø© Â«' + (await groupName(chatId)) + 'Â»' : (job.name || waLabel(chatId));
  const draft = await composeDraft(joined, false, chatId);
  if (!draft) { console.log('[draft] composer empty for ' + chatId); return; }
  await pool.query("insert into drafts (chat_id, chat_name, incoming, draft_text) values ($1,$2,$3,$4)", [chatId, name, joined, draft]);
  await send(selfChatId(), 'ð© ÙÙ ' + name + ':\nÂ«' + joined + 'Â»\n\nØ§ÙØ±Ø¯ Ø§ÙÙÙØªØ±Ø­:\nÂ«' + draft + 'Â»\n\nÙÙ ÙÙØ§ÙÙ Ø§ÙØªØ¨ Â«Ø£ÙÙÙÂ» ÙÙØ¨Ø¹ØªÙ Ø¨Ø§ÙØ­Ø±Ù. ÙÙ ÙØ´ ÙÙØ§ÙÙ Ø§ÙØªØ¨ Â«ÙØ§Â». ÙÙÙ Ø¹Ø§ÙØ² ÙØµ ØªØ§ÙÙ Ø§ÙØªØ¨Ù ÙØ£ÙØ§ Ø£Ø¨Ø¹Øª Ø§ÙÙØµ Ø¨ØªØ§Ø¹Ù.');
  console.log('[draft] created for ' + chatId + ' | ' + draft.slice(0, 80).replace(/\n/g, ' '));
}

async function cannedList() { return (await pool.query('select id, label, text, is_default from canned_replies order by id')).rows; }
async function pickCannedReply(text) {
  const list = await cannedList();
  if (!list.length) return null;
  const def = list.find((c) => c.is_default);
  return def ? def.text : list[0].text;
}
const SEARCH_TRIGGER = /(Ø§Ø¨Ø­Ø«|Ø¯ÙØ±ÙÙ|Ø¯ÙØ± ÙÙ|ÙØ§Øª ÙÙ|ÙØ§ØªÙÙ|Ø¬ÙØ¨ ÙÙ|Ø¬ÙØ¨ÙÙ|ÙØ§Øª Ø³Ø¹Ø±|ÙÙÙÙ Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|Ø¥ÙÙ Ø¢Ø®Ø±|Ø§ÙÙ Ø§Ø®Ø±|Ø§Ø®Ø± Ø§ÙØ§Ø®Ø¨Ø§Ø±|Ø¢Ø®Ø± Ø§ÙØ£Ø®Ø¨Ø§Ø±|Ø¹Ø§ÙØ² Ø§Ø¹Ø±Ù|Ø¹Ø§ÙØ² Ø£Ø¹Ø±Ù|ÙÙÙ ÙÙ|Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|Ø§Ø®Ø¨Ø§Ø±|Ø£Ø®Ø¨Ø§Ø±)/;
const FACT_NOUN = /(Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|Ø§Ø®Ø¨Ø§Ø±|Ø£Ø®Ø¨Ø§Ø±|Ø®Ø¨Ø±|ÙØªÙØ¬Ù|ÙØªÙØ¬Ø©|ÙØ¨Ø§Ø±Ø§Ù|ÙØ¨Ø§Ø±Ø§Ø©|ÙØ§ØªØ´|Ø§ÙØ¬Ù|Ø¬Ù|Ø§ÙØ·ÙØ³|Ø·ÙØ³|Ø¯Ø±Ø¬Ù Ø§ÙØ­Ø±Ø§Ø±Ù|Ø¯Ø±Ø¬Ø© Ø§ÙØ­Ø±Ø§Ø±Ø©|Ø­Ø±Ø§Ø±Ù|Ø­Ø±Ø§Ø±Ø©|ÙØ·Ø±|ØªÙØ·Ø±|ÙØªÙØ·Ø±|Ø´ÙØ³|Ø±ÙØ§Ø­|Ø±Ø·ÙØ¨Ù|Ø±Ø·ÙØ¨Ø©|Ø§ÙØ¯ÙÙØ§Ø±|Ø§ÙÙÙØ±Ù|Ø§ÙØ±ÙØ§Ù|Ø§ÙØ¬ÙÙÙ|Ø§ÙØ°ÙØ¨|Ø§ÙÙØ¶Ù|Ø§ÙÙØ¶Ø©|Ø§ÙÙØ¶Ø§Ø¡|Ø§ÙØ¨ÙØ±ØµÙ|Ø§ÙØ¨ÙØ±ØµØ©|Ø§ÙØ§Ø³ÙÙ|Ø§ÙØ£Ø³ÙÙ|Ø¹ÙÙÙ|Ø¹ÙÙØ©|Ø¨ÙØªÙÙÙÙ|ØªØ¶Ø®Ù|ÙØ§ÙØ¯Ù|ÙØ§Ø¦Ø¯Ø©|Ø±Ø¦ÙØ³|ÙÙÙ|Ø§ÙÙØ±|Ø£ÙÙØ±|ÙØ²ÙØ±|Ø­ÙÙÙÙ|Ø­ÙÙÙØ©|Ø¨Ø±ÙÙØ§Ù|Ø§ÙØªØ®Ø§Ø¨Ø§Øª|ÙØ§ÙÙÙ|ÙØ±Ø§Ø±|Ø§ÙØªØ­Ø§ÙØ§Øª|Ø§ÙØªØ­Ø§Ù|Ø§ÙØ«Ø§ÙÙÙÙ|Ø§ÙØ«Ø§ÙÙÙØ©|Ø§ÙØ§Ø¹Ø¯Ø§Ø¯ÙÙ|Ø§ÙØ¥Ø¹Ø¯Ø§Ø¯ÙØ©|Ø§Ø¬Ø§Ø²Ù|Ø¥Ø¬Ø§Ø²Ø©|Ø¹ÙØ¯|Ø±ÙØ¶Ø§Ù|ÙÙØ§Ø¹ÙØ¯|ÙÙØ¹Ø§Ø¯|ØªØ°ÙØ±Ù|ØªØ°ÙØ±Ø©|Ø±Ø­ÙÙ|Ø±Ø­ÙØ©|Ø·ÙØ±Ø§Ù|ÙØ·Ø§Ø±|Ø§ØªÙØ¨ÙØ³|Ø£ØªÙØ¨ÙØ³|Ø¨ÙØ²ÙÙ|ØºØ§Ø²|ÙÙØ±Ø¨Ø§|ÙØ¸Ø§Ø¦Ù|ØªØ¹ÙÙÙ|Ø§Ø³ÙØ§Ù|Ø¥Ø³ÙØ§Ù|Ø³ÙØ§Ù|ØªØ¹Ø¯Ø§Ø¯|Ø¹Ø¯Ø¯|Ø§ÙÙ Ø§ÙØ¬Ø¯ÙØ¯|Ø¥ÙÙ Ø§ÙØ¬Ø¯ÙØ¯|ÙØ²Ù|ÙÙØ²Ù|Ø§ØªÙØ´Ø±|Ø£ØªÙØ´Ø±)/;
const QUESTION_WORD = /(ÙÙÙ|Ø§ÙÙ|Ø¥ÙÙ|ÙØ§Ù|ÙÙ|Ø§ÙØªÙ|Ø¥ÙØªÙ|ÙÙÙ|Ø§Ø²Ø§Ù|Ø¥Ø²Ø§Ù|ÙÙÙ|ÙÙØ´|ÙÙ|ÙØ¯ Ø§ÙÙ|ÙØ¯ Ø¥ÙÙ|ÙØ§Ø°Ø§|ÙÙØ§Ø°Ø§|Ø§ØªÙ|Ø¥ØªÙ)/;
const TIME_MARK = /(Ø§ÙÙÙØ§Ø±Ø¯Ù|Ø§ÙÙÙØ§Ø±Ø¯Ø©|Ø¨ÙØ±Ù|Ø¨ÙØ±Ø©|Ø§ÙØ¨Ø§Ø±Ø­|Ø§ÙØ¨Ø§Ø±Ø­Ù|Ø§ÙØ´ÙØ± Ø¯Ù|Ø§ÙØ³ÙÙ Ø¯Ù|Ø§ÙØ³ÙØ© Ø¯Ù|2025|2026|2027|Ø¯ÙÙÙØªÙ|Ø­Ø§ÙÙØ§|Ø­Ø§ÙÙØ§Ù|Ø§ÙØ§Ø³Ø¨ÙØ¹ Ø¯Ù|Ø§ÙØ£Ø³Ø¨ÙØ¹ Ø¯Ù|Ø§ÙØ´ÙØ± Ø§ÙØ¬Ø§Ù)/;
const HARD_FACT = /(Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|Ø§Ø®Ø¨Ø§Ø±|Ø£Ø®Ø¨Ø§Ø±|Ø·ÙØ³|Ø§ÙØ·ÙØ³|Ø§ÙØ¬Ù|Ø¯Ø±Ø¬Ù Ø§ÙØ­Ø±Ø§Ø±Ù|Ø¯Ø±Ø¬Ø© Ø§ÙØ­Ø±Ø§Ø±Ø©|Ø§ÙØ¯ÙÙØ§Ø±|Ø§ÙÙÙØ±Ù|Ø§ÙØ±ÙØ§Ù|Ø§ÙØ¬ÙÙÙ|Ø§ÙØ°ÙØ¨|Ø§ÙÙØ¶Ù|Ø§ÙÙØ¶Ø©|Ø§ÙØ¨ÙØ±ØµÙ|Ø§ÙØ¨ÙØ±ØµØ©|Ø§ÙØ§Ø³ÙÙ|Ø§ÙØ£Ø³ÙÙ|Ø¹ÙÙÙ|Ø¹ÙÙØ©|Ø¨ÙØªÙÙÙÙ|ÙØªÙØ¬Ù|ÙØªÙØ¬Ø©|ÙØ¨Ø§Ø±Ø§Ù|ÙØ¨Ø§Ø±Ø§Ø©|ÙØ§ØªØ´|ÙÙØ§Ø¹ÙØ¯|ÙÙØ¹Ø§Ø¯|ØªØ°ÙØ±Ù|ØªØ°ÙØ±Ø©|Ø·ÙØ±Ø§Ù|ÙØ·Ø§Ø±|Ø±Ø¦ÙØ³|ÙÙÙ|ÙØ²ÙØ±|Ø­ÙÙÙÙ|Ø­ÙÙÙØ©|Ø§ÙØªØ®Ø§Ø¨Ø§Øª|Ø§ÙØªØ­Ø§ÙØ§Øª|Ø§ÙØ«Ø§ÙÙÙÙ|Ø§ÙØ«Ø§ÙÙÙØ©|ØªØ¶Ø®Ù|ÙØ§ÙØ¯Ù|ÙØ§Ø¦Ø¯Ø©|Ø¹Ø¯Ø¯ Ø§ÙØ³ÙØ§Ù)/;
const SEARCH_VERB = /(Ø§Ø¨Ø­Ø«|Ø§Ø¨Ø­Ø«ÙÙ|Ø¯ÙØ±ÙÙ|Ø¯ÙØ± ÙÙ|ÙØ§ØªÙÙ|ÙØ§Øª ÙÙ|Ø¬ÙØ¨ÙÙ|Ø¬ÙØ¨ ÙÙ)/;
function needsWebSearch(t) {
  const n = norm(t || '');
  if (!n || n.length < 3) return false;
  const raw = String(t || '');
  // v207: Ø·ÙØ¨ ØµØ±ÙØ­ Ø£Ù Ø¨ÙØ§ÙØ§Øª Ø­ÙÙÙÙØ© = Ø¨Ø­Ø«Ø ÙÙÙØ§ ÙØ§Ù Ø·ÙÙ Ø§ÙØ±Ø³Ø§ÙØ©
  if (SEARCH_VERB.test(n) || HARD_FACT.test(n)) return true;
  if (/(price|cost|how much|exchange rate|rate of|worth)/i.test(raw) && /(dollar|usd|euro|eur|gold|silver|bitcoin|btc|eth|egp|aed|sar|gbp)/i.test(raw)) return true;
  if (/(latest news|breaking news|news today|weather|temperature|forecast)/i.test(raw)) return true;
  // v207: Ø±Ø³Ø§ÙØ© Ø·ÙÙÙØ© ÙÙ ØºÙØ± Ø·ÙØ¨ Ø¨ÙØ§ÙØ§Øª = ÙÙØ§Ù Ø´Ø®ØµÙØ ÙØ´ ÙÙØ© Ø¨Ø­Ø«
  if (raw.length > 120) return false;
  // v207: Ø¨ÙØ³Ø£Ù Ø±Ø£ÙÙ Ø£Ù Ø¨ÙØ­ÙÙ Ø¹Ù ÙÙØ³Ù = ÙÙØ§ÙØ ÙØ´ Ø¨Ø­Ø«
  if (/(Ø±Ø£ÙÙ|Ø±Ø§ÙÙ|Ø­Ø§Ø³Ø³|Ø²Ø¹ÙØ§Ù|ÙØ¨Ø³ÙØ·|ØªØ¹Ø¨Ø§Ù|ÙØ±ÙÙ|ÙÙÙØ§Ù|ÙØ­ØªØ§Ø±|ÙØ´ ÙØ§Ø¯Ø±|Ø¯ÙÙØ§)/.test(n)) return false;
  if (SEARCH_TRIGGER.test(n) || EXPLICIT_SEARCH.test(n)) return true;
  if (QUESTION_WORD.test(n) && TIME_MARK.test(n)) return true;
  if (/(who is|what is|when is|where is|how much is)/i.test(raw) && /(president|minister|price|rate|weather|news|today|tomorrow|egypt|cairo|2025|2026)/i.test(raw)) return true;
  return false;
}
async function onChatSearchAnswer(chatId, q) {
  const nearS = await nearAsk(q, chatId);
  if (nearS) return nearS;
  // v173: Ø¨ÙØ§Ø¡ Ø§ÙØ§Ø³ØªØ¹ÙØ§Ù ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¨Ø¯Ù ÙØ§ ÙØ¨Ø¹ØªÙ Ø®Ø§Ù
  const qn0 = norm(q || '');
  const thisYear = new Date().getFullYear();
  const isPriceQ = /(Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±|price|cost)/.test(qn0);
  const subject = String(q || '').replace(/^(?:Ø§Ø¨Ø­Ø«|Ø§Ø¨Ø­Ø« ÙÙ|Ø§Ø¨Ø­Ø«ÙÙ|Ø¯ÙØ±|Ø¯ÙØ± ÙÙ|Ø¯ÙØ±ÙÙ|ÙØ§Øª ÙÙ|ÙØ§ØªÙÙ|Ø¬ÙØ¨ ÙÙ|Ø¬ÙØ¨ÙÙ|ÙÙÙÙ|Ø¹Ø§ÙØ² Ø§Ø¹Ø±Ù|Ø¹Ø§ÙØ² Ø£Ø¹Ø±Ù|Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù)\s+/g, '').replace(/\s+/g, ' ').trim() || String(q || '').trim();
  const subjectForeign = String(subject).replace(/ÙÙ ÙØµØ±|ÙÙ ÙØµØ±|ÙØµØ±/g, ' ').replace(/\s+/g, ' ').trim() || String(subject);
  // v222: Ø³Ø¤Ø§Ù Ø®Ø·Ø© ÙØ´ Ø³Ø¤Ø§Ù Ø³Ø¹Ø± â Ø§ÙØ§Ø³ØªØ¹ÙØ§Ù Ø¨ÙØªØ¨ÙÙ ÙÙ Ø§ÙØ³Ø¤Ø§Ù ÙÙØ³Ù ÙØ¨ÙØ¯ÙØ± Ø¹ÙÙ Ø®Ø·Ø©Ø ÙØ´ Ø¹ÙÙ Ø³ÙØ©
  const adviceQ = /(Ø§Ø´ØªØºÙ|Ø§Ø¹ÙÙ Ø§ÙÙ|Ø£Ø¹ÙÙ Ø§ÙÙ|Ø§Ø¨Ø¯Ø£|Ø£Ø¨Ø¯Ø£|Ø®Ø·Ø©|ÙØµØ§ÙØ­|Ø§Ø²Ø§Ù|Ø¥Ø²Ø§Ù|how to|plan)/.test(norm(String(q || '')));
  const queries = isPriceQ ? [subject + ' Ø³Ø¹Ø± ÙÙ ÙØµØ± ' + thisYear, subjectForeign + ' price in USD ' + thisYear] : (adviceQ ? [subject + ' Ø®Ø·Ø© Ø¥Ø¹ÙØ§ÙØ§Øª ÙÙØ³Ø¨ÙÙ Ø§Ø³ØªÙØ¯Ø§Ù ÙÙØ²Ø§ÙÙØ© ÙÙÙÙØ© ÙÙØ§Ø³ Ø§ÙÙØªØ§Ø¦Ø¬', subject] : [subject + ' ' + thisYear, subject]);
  const merged = [];
  const seenU = new Set();
  const withDeadline = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  // v207: Ø§Ø³ØªØ¹ÙØ§Ù ÙØ§Ø­Ø¯ Ø§ÙØ£ÙÙ â Ø§ÙØªØ§ÙÙ Ø¨Ø³ ÙÙ Ø§ÙØ£ÙÙ ÙØ§Ø¬Ø§Ø¨Ø´ Ø­Ø§Ø¬Ø© ÙÙØ§ÙØ©
  const runOne = async (one) => withDeadline(gatherSources(one, 5).catch((e) => { console.log('[onchat-search] gather failed: ' + e.message); return null; }), 7000);
  const first = await runOne(queries[0]);
  for (const s of ((first && first.sources) || [])) { const u = String(s.url || ''); if (!u || seenU.has(u)) continue; seenU.add(u); merged.push(s); }
  if (merged.length < 3 && queries[1]) {
    console.log('[onchat-search] second query fires (first gave ' + merged.length + ')');
    const second = await runOne(queries[1]);
    for (const s of ((second && second.sources) || [])) { const u = String(s.url || ''); if (!u || seenU.has(u)) continue; seenU.add(u); merged.push(s); }
    console.log('[onchat-search] two deep searches ran, merged=' + merged.length);
  } else {
    console.log('[onchat-search] one deep search only (first gave ' + merged.length + ')');
  }
  const hostOf = (u) => { try { return String(new URL(u).hostname).replace(/^www\./, ''); } catch (e) { return ''; } };
  const junkHost = /(youtube\.com|youtu\.be|facebook\.com|instagram\.com|tiktok\.com|twitter\.com|x\.com|pinterest\.)/i;
  const datedOld = (s) => { const t = String(s.title || '') + ' ' + String(s.text || '').slice(0, 500); const ys = (t.match(/20(1[0-9]|2[0-5])/g) || []).map(Number); return ys.some((y) => y < thisYear - 1); };
  let pool = merged.filter((s) => !junkHost.test(hostOf(s.url) + ' ' + String(s.url || '')));
  if (isPriceQ) { const fresh = pool.filter((s) => !datedOld(s)); if (fresh.length) pool = fresh; }
  const shopish = (s) => /(amazon\.|jumia\.|noon\.|price|compare|prices|store|shop|ÙØªØ¬Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±)/i.test(String(s.url || '') + ' ' + String(s.title || ''));
  pool = pool.map((s, i) => ({ s: s, i: i, b: shopish(s) ? 1 : 0 })).sort((a, b) => (b.b - a.b) || (a.i - b.i)).map((x) => x.s);
  const srcs0 = pool.slice(0, 8);
  console.log('[onchat-search] queries=' + queries.length + ' merged=' + merged.length + ' kept=' + srcs0.length + ' priceQ=' + isPriceQ);
  if (!srcs0.length) { console.log('[onchat-search] no sources for: ' + String(q).slice(0, 60)); return ''; }
  // v170: ÙØµØ± Ø§ÙØ£ÙÙ â ØªØ±ØªÙØ¨ ÙØ´ Ø§Ø³ØªØ¨Ø¹Ø§Ø¯
  const qN = norm(q || '');
  const wantsOther = /(Ø§ÙØ³Ø¹ÙØ¯ÙØ©|Ø§ÙØ§ÙØ§Ø±Ø§Øª|Ø§ÙØ¥ÙØ§Ø±Ø§Øª|Ø§ÙØ§Ø±Ø¯Ù|Ø§ÙØ£Ø±Ø¯Ù|Ø§ÙÙÙÙØª|ÙØ·Ø±|Ø§ÙØ¨Ø­Ø±ÙÙ|Ø¹ÙØ§Ù|ØªØ±ÙÙØ§|Ø§ÙØ±ÙÙØ§|Ø£ÙØ±ÙÙØ§|Ø§ÙØ±ÙØ¨Ø§|Ø£ÙØ±ÙØ¨Ø§|Ø¯Ø¨Ù)/.test(qN);
  const scoreOf = (s) => {
    const t = (String(s.title || '') + ' ' + String(s.text || '').slice(0, 800) + ' ' + String(s.url || '')).toLowerCase();
    const eg = /(ÙØµØ±|Ø¬ÙÙÙ|egp|Ø¬\.Ù|\.eg(\/|$)|Ø§ÙÙØ§ÙØ±Ø©|Ø§ÙØ§Ø³ÙÙØ¯Ø±ÙØ©|Ø§ÙØ¥Ø³ÙÙØ¯Ø±ÙØ©)/.test(t) ? 2 : 0;
    const foreign = /(Ø¯ÙÙØ§Ø±|Ø¯Ø±ÙÙ|Ø±ÙØ§Ù|jod|aed|sar|kwd|qar|\.jo(\/|$)|\.sa(\/|$)|\.ae(\/|$))/.test(t) ? 2 : 0;
    return wantsOther ? 0 : (eg - foreign);
  };
  const srcs = srcs0.map((s, i) => ({ s: s, i: i, sc: scoreOf(s) })).sort((a, b) => (b.sc - a.sc) || (a.i - b.i)).map((x) => x.s);
  console.log('[onchat-search] country rank: ' + srcs.map((s) => scoreOf(s)).join(','));
  if (!srcs.length) { console.log('[onchat-search] no sources for: ' + String(q).slice(0, 60)); return ''; }
  const pickMix = (() => { const eg2 = srcs.filter((s) => scoreOf(s) > 0); const other2 = srcs.filter((s) => scoreOf(s) <= 0); const out2 = eg2.slice(0, 3).concat(other2.slice(0, 2)); for (const s of srcs) { if (out2.length >= 5) break; if (out2.indexOf(s) < 0) out2.push(s); } return out2.length ? out2 : srcs.slice(0, 5); })();
  const lines = pickMix.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 90) + ' â ' + s.url).join('\n');
  const ctx = pickMix.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '') + '\n' + String(s.text || '').slice(0, 1200)).join('\n\n');
  const prompt = 'Ø¥ÙØª ÙÙØ«. Ø±Ø¯ Ø¹ÙÙ Ø³Ø¤Ø§Ù Ø§ÙÙØ³ØªØ®Ø¯Ù Ø§Ø¹ØªÙØ§Ø¯ÙØ§ Ø¹ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ØªØ­Øª Ø¨Ø³. ÙÙÙÙØ¹ ØªÙÙÙ Â«ÙØ­ÙØ¯ ÙØ´ ÙØªØ£ÙØ¯Â» Ø£Ù ØªØªÙÙÙ Ø¹Ù ÙØ­ÙØ¯ Ø¨ØµÙØºØ© Ø§ÙØºØ§Ø¦Ø¨ Ø£Ù ØªØ­ÙÙÙ Ø§ÙÙÙØ§Ù ÙÙ â Ø¥ÙØª Ø§ÙÙÙ Ø¨ØªØ±Ø¯. ÙØµØ±Ù Ø¨Ø³ÙØ·Ø ÙÙ ØºÙØ± ØªØ­ÙØ§Øª Ø±Ø³ÙÙØ© ÙÙØ§ Â«ÙØ§ ÙÙØ¯ÙÂ» ÙÙØ§ Â«Ø£ÙÙØ§Ù Ø¨ÙÙÂ» ÙÙØ§ Â«Ø­Ø¶Ø±ØªÙÂ»Ø ÙÙØªÙØªØ¨Ø´ Ø£Ø±ÙØ§Ù Ø§ÙÙØ±Ø§Ø¬Ø¹ Ø²Ù [1] Ø¬ÙÙ Ø§ÙÙØµ. ÙÙØ§Ø¹Ø¯ ØµØ§Ø±ÙØ©: (1) ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¹Ù Ø³Ø¹Ø±Ø Ø£ÙÙ Ø¬ÙÙØ© ÙÙÙØ§ Ø±ÙÙ Ø³Ø¹Ø± â ÙÙÙ ÙÙÙØ´ Ø³Ø¹Ø± ÙÙØ³ÙÙ Ø§ÙÙÙ Ø³Ø£Ù Ø¹ÙÙØ Ø§Ø¨Ø¯Ø£ Ø¨Ø£ÙØ±Ø¨ Ø³Ø¹Ø± ÙØªØ§Ø­ ÙÙ Ø§ÙÙØµØ§Ø¯Ø± ÙÙÙÙ ÙÙ ÙÙ Ø£ÙÙÙ Ø¨ÙØ¯ ÙØ¨Ø¹ÙÙÙ Ø¥ÙÙØ ÙØ¨Ø¹Ø¯ÙØ§ Ø¨Ø³ ÙÙÙ Ø¥Ù Ø³ÙÙÙ ÙÙ ÙØ´ ÙÙØ¬ÙØ¯ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±. ÙÙÙÙØ¹ ØªØ¨Ø¯Ø£ Ø¨ÙÂ«ÙØ¹ÙØ¯ÙØ´Â» ÙÙØ§ Â«Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙØªØ§Ø­Ø©Â» ÙÙØ§ Ø£Ù ØªØ­ÙÙØ¸. (2) Ø§Ø¹Ø±Ø¶ ÙØ°Ø§ Ø³Ø¹Ø± ÙÙ ÙØ°Ø§ Ø³ÙÙØ ÙÙ Ø³Ø¹Ø± ÙØ¹ Ø¨ÙØ¯Ù ÙØ¹ÙÙØªÙØ ÙÙØµØ± Ø§ÙØ£ÙÙ ÙÙ ÙÙØ¬ÙØ¯Ø ÙØ¨Ø¹Ø¯ÙÙ Ø§ÙØ®ÙÙØ¬ ÙØ§ÙØ¯ÙÙØ§Ø± Ø§ÙØ¹Ø§ÙÙÙ â Ø¨Ø³ ÙÙ Ø§ÙÙÙ Ø§ÙÙØµØ§Ø¯Ø± ÙØ§ÙØªÙ ÙØ¹ÙÙØ§. (3) ÙÙ ÙØµØ¯Ø± ÙÙÙ Ø³Ø¹Ø± ÙÙ ØºÙØ± Ø³ÙÙ ÙØ§Ø¶Ø­Ø ÙÙÙ Ø¥ÙÙ ÙÙ Ø§ÙÙØµØ¯Ø± Ø§ÙÙÙØ§ÙÙ Ø¨Ø¯Ù ÙØ§ ØªØ®ÙÙÙ Ø§ÙØ¨ÙØ¯. (4) ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø­Ø¯Ø¯ ÙÙØ¯ÙÙØ Ø¬Ø§ÙØ¨ Ø¹ÙÙ ÙÙØ³ Ø§ÙÙÙØ¯ÙÙ Ø£Ù ÙÙÙ Ø¥ÙÙ ÙØ´ ÙØ§ÙÙÙØ ÙÙÙ Ø§ÙÙÙ ÙÙ Ø§ÙÙØµØ§Ø¯Ø± ÙÙØ¯ÙÙ ÙØªÙÙØ¹ Ø£Ù ÙØ³Ø±ÙØ¨ Ø¨Ø³Ø ÙÙÙ ÙØ¯Ù ÙÙ Ø¬ÙÙØ© ÙØµÙØ±Ø©. (5) ÙØªØ®ØªØ±Ø¹Ø´ Ø³Ø¹Ø± ÙÙØ§ Ø¨ÙØ¯. (6) Ø§ÙØªØ¨ Â«Ø£ÙØ¯Ø±Â» ÙÂ«Ø£ÙÙØ¯Â» Ø¨Ø§ÙÙÙØ²Ø©. (7) ÙÙÙÙØ¹ Ø¬Ø¯Ø§ÙÙ ÙØ§Ø±ÙØ¯Ø§ÙÙ ÙÙÙÙÙØ¹ ** ÙÙÙÙÙØ¹ ØªÙØªØ¨ Â«Ø§ÙÙØµØ¯Ø±Â» Ø£Ù Ø£Ù Ø±ÙÙ ÙØ±Ø¬Ø¹ Ø¬ÙÙ Ø§ÙÙØµ â Ø§ÙÙØµØ§Ø¯Ø± Ø¨ØªØªØ­Ø· ØªØ­Øª ÙÙØ­Ø¯ÙØ§. (8) ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¹Ù Â«Ø£ÙØ±Ø¨Â» ÙÙØ§Ù: ÙØªÙÙÙØ´ Â«Ø£ÙØ±Ø¨Â» ÙÙØ§ Â«ÙØ±ÙØ¨ ÙÙÙÂ» â Ø¥ÙØª ÙØ´ Ø¹Ø§Ø±Ù ÙÙ ÙÙÙ â ÙØ³ÙÙÙ Ø§ÙØ¨ÙØ¯ ÙØ§ÙÙÙØ·ÙØ© Ø¨ÙØ¶ÙØ­ Ø¹Ø´Ø§Ù ÙØ¨ÙÙ Ø¹Ø§Ø±Ù Ø§ÙÙØªÙØ¬Ø© ÙÙÙÙ. (9) ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø¨ÙØ·ÙØ¨ Ø·Ø±ÙÙØ© Ø£Ù Ø®Ø·Ø© (Ø§Ø´ØªØºÙ Ø¥Ø²Ø§ÙØ Ø£Ø¨Ø¯Ø£ Ø¥ÙÙØ ÙØµØ§ÙØ­) ÙÙÙÙ Ø±ÙÙ ÙÙ Ø§ÙÙØ³ØªØ®Ø¯Ù: Ø§Ø´ØªØºÙ Ø¹ÙÙ Ø±ÙÙÙ ÙÙ. Ø§ÙØ³ÙÙ Ø¹ÙÙ Ø£ÙØ§Ù Ø§ÙÙØ¯Ø© Ø§ÙÙÙ ÙØ§ÙÙØ§ ÙÙÙÙ Ø§ÙØ±ÙÙ Ø§ÙÙÙÙÙ (5000 Ø¹ÙÙ Ø´ÙØ± = Ø­ÙØ§ÙÙ 166 Ø¬ÙÙÙ ÙÙ Ø§ÙÙÙÙ)Ø ÙÙÙÙ ÙØ³ÙØ¨ Ø¬Ø²Ø¡ ØµØºÙØ± ÙÙØªØ¬Ø±Ø¨Ø© ÙØ§ÙØ¨Ø§ÙÙ ÙÙØ´Ù ÙØ±Ø§ Ø§ÙØ¥Ø¹ÙØ§Ù Ø§ÙÙÙ Ø¨ÙØ¬ÙØ¨ ÙØªÙØ¬Ø©Ø ÙÙÙÙ ÙØ¨Øµ Ø¹ÙÙ Ø¥ÙÙ ÙÙ Ø£ÙÙ Ø£Ø³Ø¨ÙØ¹ ÙØ¨Ù ÙØ§ ÙØ²ÙØ¯ ÙÙØ²Ø§ÙÙØ©. Ø§Ø±Ø¨Ø¹ Ø£Ù Ø®ÙØ³ Ø¬ÙÙ Ø¹ÙÙ ÙØ¯ Ø§ÙØ³Ø¤Ø§ÙØ ÙÙ ØºÙØ± Ø¬Ø¯ÙÙ Ø£Ø³Ø¹Ø§Ø± ÙÙØ§ Ø±Ø³ÙÙ Ø¥Ø¯Ø§Ø±Ø© ÙÙØ§ Ø¨Ø§ÙØ§ØªØ ÙÙÙÙØ´ Ø±ÙÙ Ø¬Ø¯ÙØ¯ ØºÙØ± Ø§ÙÙÙ Ø·Ø§ÙØ¹ ÙÙ Ø±ÙÙÙ.';
  let ans = '';
  try { ans = await askGemini(chatId, 'Ø§ÙØ³Ø¤Ø§Ù: ' + q + '\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + ctx, 'auto', prompt); } catch (e) { console.log('[onchat-search] model failed: ' + e.message); }
  ans = String(ans || '').trim();
  if (/(Ø³Ø¹Ø±|Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù|Ø§Ø³Ø¹Ø§Ø±|Ø£Ø³Ø¹Ø§Ø±)/.test(norm(q || '')) && ans) {
    try {
      const parts = ans.split(/(?<=[.!Ø\n])\s+/).filter((x) => String(x).trim());
      const iN = parts.findIndex((x) => /[0-9Ù -Ù©]/.test(x));
      if (iN > 0) { const lead = parts.splice(iN, 1)[0]; ans = lead.trim() + ' ' + parts.join(' ').trim(); console.log('[onchat-search] moved the priced sentence to the front'); }
    } catch (e) {}
  }
  if (!ans && !GROQ_KEY) {
    await new Promise((r) => setTimeout(r, 2500));
    try { ans = await askGemini(chatId, 'Ø§ÙØ³Ø¤Ø§Ù: ' + q + '\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + ctx, 'auto', prompt); } catch (e) { console.log('[onchat-search] retry failed: ' + e.message); }
    ans = String(ans || '').trim();
  }
  if (!ans) {
    try { ans = await askGroq('Ø§ÙØ³Ø¤Ø§Ù: ' + q + '\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + ctx, prompt); if (ans) console.log('[onchat-search] answered by groq'); } catch (e) { console.log('[onchat-search] groq failed: ' + e.message); }
    ans = String(ans || '').trim();
  }
  let modelEmpty = false;
  if (!ans) {
    modelEmpty = true;
    ans = 'ÙØ´ ÙØ§Ø¯Ø± Ø£ØªØ£ÙØ¯ ÙÙ Ø¯Ù Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ³Ø£ÙÙÙ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.';
    console.log('[onchat-search] model empty after one retry, no sources line');
  }
  try { ans = stripRefs(ans); } catch (e) {}
  try { ans = String(ans).replace(/\*\*/g, '').split('\n').filter((l) => !/^\s*\|/.test(l) && !/^\s*Ø§ÙÙØµØ¯Ø±\s*[:ï¼]/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim(); } catch (e) {}
  try { ans = await presendPass(chatId, q, ans, async () => ans, { fromSearch: true, srcText: ctx }); } catch (e) { console.log('[onchat-search] presend skipped: ' + e.message); }
  await audit(chatId, String(q).slice(0, 120), 'search_reply', 'web search in an on-chat, ' + srcs.length + ' sources').catch(() => {});
  return modelEmpty ? ans : withSourcesLine(ans, lines);
}
const NUDGE_REPLY = 'ØªØ­Øª Ø£ÙØ±ÙØ ÙÙÙ.';
function isBareNudge(t) {
  let n = norm(t || '');
  n = n.replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return false;
  n = n.replace(/^(ÙØ§|ÙÙØ§|Ù|Ù)\s+/, '');
  n = n.replace(/^(ÙÙØ«Ù|ÙÙØ«)\s*/, '').trim();
  return n.length <= 2;
}
async function withStartLine(chatId, fn) {
  let settled = false;
  const t = setTimeout(function () {
    if (settled) return;
    sendInChat(chatId, START_LINE + ' ð').then(function () { console.log('[start] line sent chat=' + chatId); }).catch(function () {});
  }, 1200);
  try { const r = await fn(); settled = true; clearTimeout(t); return r; } catch (e) { settled = true; clearTimeout(t); throw e; }
}
const HOOK_SEEN = new Map();
const CHAT_CTX = new Map();
const CTX_TTL_MS = 6 * 60 * 1000;
function ctxGet(chatId) {
  const k = String(chatId);
  const c = CHAT_CTX.get(k);
  if (!c) return null;
  if (Date.now() - (c.at || 0) > CTX_TTL_MS) { CHAT_CTX.delete(k); return null; }
  return c;
}
function ctxSet(chatId, q) {
  const t = String(q || '').trim();
  if (!t) return;
  const m = t.match(/\b1[0-9]\b/) || t.match(/(ÙØ§ÙØ³|Ø¨Ø±Ù|Ø¨ÙØ³)/);
  const mk = t.match(/(ÙØµØ±|Ø§ÙØ³Ø¹ÙØ¯ÙØ©|Ø§ÙØ§ÙØ§Ø±Ø§Øª|Ø§ÙØ¥ÙØ§Ø±Ø§Øª|Ø§ÙØ±ÙÙØ§|Ø£ÙØ±ÙÙØ§|Ø§ÙÙÙÙØª|ÙØ·Ø±|Ø§ÙØ§Ø±Ø¯Ù|Ø§ÙØ£Ø±Ø¯Ù|Ø¯Ø¨Ù)/);
  CHAT_CTX.set(String(chatId), { subject: t, model: m ? m[0] : '', market: mk ? mk[1] : '', at: Date.now() });
}
// v210: ÙØªØ§Ø¨Ø¹Ø© ÙØµÙØ±Ø© = Ø³Ø·Ø± Ø£Ù Ø§ØªÙÙÙ Ø¨ÙØ±Ø¬Ø¹ÙØ§ Ø¹ÙÙ Ø§ÙÙÙ ÙØ¨ÙÙ
const FOLLOW_HEAD = /^(?:Ø·Ø¨|Ø·ÙØ¨|Ù|ÙÙÙØ§Ù|ÙØ¨Ø¹Ø¯ÙÙ|ÙØ¨Ø¹Ø¯Ù|ÙØ¨Ø¹Ø¯ÙØ§|Ø¨Ø¹Ø¯Ù|Ø¨Ø¹Ø¯ÙØ§|Ø¨ÙØ±Ù|Ø§ÙØªÙ|Ø§Ø²Ø§Ù|ÙÙÙ|ÙØ§Ù|Ø¨ÙØ§Ù|ÙÙÙ|ÙØµØ¯Ù|ÙØ£|ÙØ§|Ø§ÙÙÙ|ØªÙØ§Ù|ÙØ§Ø´Ù|ÙÙØ§|Ø¨Ø¹Ø¯ÙÙ)(?=\s|$)/;
function isBareFollowUp(t) {
  const raw = String(t || '').trim();
  const s = norm(raw).replace(/\s+/g, ' ').trim();
  if (!s) return false;
  const w = s.split(' ').filter(Boolean);
  if (w.length > 5) return false;
  if (FOLLOW_HEAD.test(s)) return true;
  return /^[ÙÙ]\s/.test(raw) && w.length <= 4;
}
function followMerge(prev, q) {
  const a = String(prev || '').trim();
  const b = String(q || '').trim().replace(/^(?:(?:Ø·Ø¨|Ø·ÙØ¨|Ù)\s*)+/, ' ').replace(/\s+/g, ' ').trim();
  if (!a) return b;
  if (!b) return a;
  // v221: Â«Ù Ø¨ÙØ±ÙØÂ» Ø¨Ø¹Ø¯ Ø³Ø¤Ø§Ù Ø¹Ù Ø¨ÙØ±Ù ÙØ¹ÙØ§ÙØ§ Ø§ÙÙÙÙ Ø§ÙÙÙ Ø¨Ø¹Ø¯ÙØ ÙØ´ ÙÙØ³ Ø§ÙÙÙÙ ØªØ§ÙÙ
  try {
    const bn = norm(b).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const an = norm(a);
    if (/^(?:Ø¨ÙØ±Ù|Ø¨Ø¹Ø¯Ù|Ø¨Ø¹Ø¯ÙØ§|Ø¨Ø¹Ø¯ÙÙ)$/.test(bn) && /Ø¨ÙØ±Ù/.test(an) && !/Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù/.test(an)) {
      const shifted = a.replace(/Ø¨ÙØ±Ù/, '').replace(/\s+/g, ' ').trim() + ' Ø¨Ø¹Ø¯ Ø¨ÙØ±Ù';
      console.log('[follow] day shifted one forward | ' + shifted.slice(0, 60));
      return shifted;
    }
  } catch (e) { console.log('[follow] shift failed: ' + e.message); }
  return (a + ' ' + b).replace(/\s+/g, ' ').trim();
}
const VAGUE_RE = /^(?:Ø§Ø¨Ø­Ø«|Ø§Ø¨Ø­Ø«ÙÙ|Ø§Ø¨Ø­Ø« ÙÙ|Ø¯ÙØ±|Ø¯ÙØ±ÙÙ|Ø¯ÙØ± ÙÙ|ÙØ§Øª|ÙØ§ØªÙÙ|Ø¬ÙØ¨|Ø¬ÙØ¨ÙÙ|Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù|Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±|Ø¹Ø§ÙØ² Ø§Ø¹Ø±Ù|ÙÙÙÙ|ÙÙÙ|Ø´ÙÙ|ÙÙÙ|ÙØ¨Ø¹Ø¯ÙÙ|ÙØ¹ÙÙ|Ø§ÙÙ Ø¯Ù|Ø§ÙÙ Ø¯Ø§|Ø§ÙÙ)$/;
function isVagueAsk(t) {
  const n = norm(String(t || '')).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return true;
  return VAGUE_RE.test(n);
}
function vagueAskReply(t) {
  return /(Ø¨ÙØ§Ù|Ø¨ÙÙ|ÙØ§Ù|Ø³Ø¹Ø±|Ø§Ø³Ø¹Ø§Ø±)/.test(norm(String(t || ''))) ? 'Ø¨ÙØ§Ù Ø¥ÙÙØ' : 'Ø£Ø¨Ø­Ø« Ø¹Ù Ø¥ÙÙØ';
}
const CLARIFY_RE = /^(?:ÙØµØ¯Ù|ÙØ£|ÙØ§ |Ø¯Ù |Ø¯Ù |Ø¯Ø§ |Ø·Ø¨ |ÙÙÙØ§Ù|ÙØ§Ù|ÙÙÙ |ØºØ§ÙÙ|Ø±Ø®ÙØµ|ÙØ¨ÙØ§Ù|ÙÙØ§Ù|Ø¨ÙØ§Ù ÙÙ|ÙÙÙØ§Ù ÙÙ)/;
function isClarification(t) {
  const s = norm(String(t || '')).replace(/\s+/g, ' ').trim();
  if (!s) return false;
  if (CLARIFY_RE.test(s)) return true;
  const w = s.split(' ').filter(Boolean);
  return w.length <= 3 && /\b1[0-9]\b|ÙØ§ÙØ³|Ø¨Ø±Ù|Ø¨ÙØ³/.test(s);
}
function applyClarification(prev, clar) {
  let q = String(prev || '').trim();
  const map = { 'Ù ':'0','Ù¡':'1','Ù¢':'2','Ù£':'3','Ù¤':'4','Ù¥':'5','Ù¦':'6','Ù§':'7','Ù¨':'8','Ù©':'9' };
  const c = String(clar || '').replace(/[Ù -Ù©]/g, (d) => map[d]);
  const nums = c.match(/\b1[0-9]\b/g);
  if (nums && nums.length) {
    const nn = nums[nums.length - 1];
    if (/\b1[0-9]\b/.test(q)) q = q.replace(/\b1[0-9]\b/, nn); else q = q + ' ' + nn;
  }
  const mk = c.match(/(ÙØµØ±|Ø§ÙØ³Ø¹ÙØ¯ÙØ©|Ø§ÙØ§ÙØ§Ø±Ø§Øª|Ø§ÙØ¥ÙØ§Ø±Ø§Øª|Ø§ÙØ±ÙÙØ§|Ø£ÙØ±ÙÙØ§|Ø§ÙÙÙÙØª|ÙØ·Ø±|Ø§ÙØ§Ø±Ø¯Ù|Ø§ÙØ£Ø±Ø¯Ù|Ø¯Ø¨Ù)/);
  if (mk && q.indexOf(mk[1]) < 0) q = q + ' ÙÙ ' + mk[1];
  const mod = c.match(/(ÙØ§ÙØ³|Ø¨Ø±Ù|Ø¨ÙØ³)/);
  if (mod && q.indexOf(mod[1]) < 0) q = q + ' ' + mod[1];
  return q.replace(/\s+/g, ' ').trim();
}

async function handleGroupMessage(p, chatId, text, fromMe) {
  const d = p._data || {};
  const gname = String(d.subject || d.groupName || (p.group && p.group.subject) || '');
  await learnGroup(chatId, gname, Number(d.size) || null).catch(() => {});
  if (fromMe) {
    activityAt = Date.now();
    console.log('[group] fromMe in ' + chatId + ' (activity noted)');
    const rawG = String(p.body || text || '');
    const nG = norm(rawG);
    const CS0 = await getSettings();
    const words0 = String(CS0.call_words || '').split(/[,\s]+/).filter((w) => w.length > 2).map((w) => norm(w));
    const dsmG = isDismiss(rawG);
    const smnG = !dsmG && isSummon(rawG);
    if (dsmG) {
      await setChatSwitch(chatId, false).catch(() => {});
      await sendInChat(chatId, 'ØªÙØ§ÙØ ÙÙÙØª ÙÙØ§. ÙØ§Ø¯ÙÙÙ Ø¨ÙÂ«ÙØ§ ÙÙØ«Â» ÙÙØ§ ØªØ­ØªØ§Ø¬ÙÙ.');
      await audit(chatId, rawG.slice(0, 120), 'switch_off', 'dismiss in group').catch(() => {});
      console.log('[switch] off in group ' + chatId);
    } else if (smnG) {
      await setChatSwitch(chatId, true).catch(() => {});
      await sendInChat(chatId, 'Ø£ÙØ§ ÙØ¹Ø§Ù ÙÙØ§. Ø§Ø³Ø£Ù ÙØ£ÙØ§ Ø£Ø±Ø¯.');
      await audit(chatId, rawG.slice(0, 120), 'switch_on', 'summon in group').catch(() => {});
      console.log('[switch] on in group ' + chatId);
    } else if (await isChatOn(chatId) && rawG.trim()) {
      try {
        const q0 = stripCallWord(rawG);
        let ansG = '';
        if (isBareNudge(q0)) ansG = NUDGE_REPLY;
        if (!ansG) ansG = await withStartLine(chatId, async () => { let rG = ''; if (needsWebSearch(q0)) rG = await onChatSearchAnswer(chatId, q0); if (!rG) rG = await onChatReply(chatId, q0, true); return rG; });
        if (ansG) { await sendInChat(chatId, String(ansG).slice(0, 2600)); console.log('[switch] answered him in on-group ' + chatId); }
      } catch (e) { console.log('[group] reply failed: ' + e.message); }
    }
    return;
  }
  if (await isChatOn(chatId)) {
    if (text) {
      try {
        let ansG2 = '';
        if (isBareNudge(text)) ansG2 = NUDGE_REPLY;
        if (!ansG2) ansG2 = await withStartLine(chatId, async () => { let rG2 = ''; if (needsWebSearch(text)) rG2 = await onChatSearchAnswer(chatId, text); if (!rG2) rG2 = await onChatReply(chatId, text, true); return rG2; });
        if (ansG2) { await sendInChat(chatId, String(ansG2).slice(0, 2600)); console.log('[switch] answered in on-group ' + chatId); }
        await audit(chatId, text.slice(0, 120), 'group_on_reply', 'group switch is on').catch(() => {});
      } catch (e) { console.log('[switch] group reply failed: ' + e.message); }
    }
    return;
  }
  if (String(p.source || '') === 'api') return;
  const tsRaw = Number(p.timestamp || 0);
  const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
  const ageMs = tsMs ? Date.now() - tsMs : 0;
  if (ageMs > STALE_MS) { console.log('[group] stale age=' + Math.round(ageMs / 1000) + 's ' + chatId); return; }
  const sender = String(p.participant || (d.key && d.key.participant) || '').split('@')[0];
  const who = String(p.pushName || d.pushName || d.notify || sender || '');
  if (!text) return;
  if (!(await coverOn())) { console.log('[group] cover off, ignoring ' + chatId); return; }
  if (!(await groupWanted(chatId))) { console.log('[group] not opted in, ignoring ' + chatId); return; }
  await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [chatId, 'user', (who ? who + ': ' : '') + text]);
  queueIncoming(chatId, (who ? who + ': ' : '') + text, String(p.type || 'chat'), who);
}


// ===== ØµÙØª: ØªØ­ÙÙÙ Ø§ÙØ±Ø³Ø§ÙÙ Ø§ÙØµÙØªÙØ© ÙÙØµØ ÙØªÙÙÙØ¯ Ø±Ø¯ ØµÙØªÙ =====
const VOICE_IN = new Set();
async function fetchVoiceBuffer(p) {
  const cands = [];
  if (p.media && p.media.url) cands.push(p.media.url);
  const id = (p._data && p._data.id && p._data.id._serialized) || p.id;
  if (id) cands.push(WAHA + '/api/' + SESSION + '/messages/' + id + '/download');
  for (const u of cands) {
    try {
      if (new URL(u).origin !== new URL(WAHA).origin) { console.log('[media] skipped non-WAHA media url'); continue; }
      const r = await fetch(u, { redirect:'error', signal:AbortSignal.timeout(12000), headers: { 'X-Api-Key': WAHA_KEY } });
      if (!r.ok) { console.log('[voice] media http ' + r.status + ' ' + u.slice(0, 60)); continue; }
      const ab = await r.arrayBuffer();
      if (ab.byteLength > 500) return { buf: Buffer.from(ab), type: String(r.headers.get('content-type') || 'audio/ogg').split(';')[0] };
    } catch (e) { console.log('[voice] media fetch failed: ' + e.message); }
  }
  return null;
}
async function transcribeBuffer(buf, mime) {
  if (!GEMINI_KEY) return null;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Ø§ÙØªØ¨ Ø§ÙÙÙ ÙÙ Ø§ÙØªØ³Ø¬ÙÙ Ø¯Ù Ø¨Ø§ÙØ­Ø±ÙØ Ø¨ÙÙØ³ Ø§ÙÙØºØ© ÙØ§ÙÙÙØ¬Ø© Ø§ÙÙØµØ±ÙØ©Ø ÙÙ ØºÙØ± Ø£Ù ØªØ¹ÙÙÙ ÙÙØ§ ØªØ±Ø¬ÙØ©. ÙÙ ÙÙÙØ´ ÙÙØ§Ù ÙØ§Ø¶Ø­ Ø§Ø±Ø¬Ø¹ Ø¨Ø³Ø·Ø± ÙØ§Ø¶Ù.' }, { inlineData: { mimeType: mime, data: buf.toString('base64') } }] }], generationConfig: { maxOutputTokens: 800, temperature: 0 } }),
  });
  const j = await r.json().catch(() => ({}));
  const out = cleanModelText(j).trim();
  if (!out) console.log('[voice] stt empty status=' + r.status + ' body=' + JSON.stringify(j).slice(0, 200));
  return out || null;
}
async function transcribeVoice(p) {
  const m = await fetchVoiceBuffer(p);
  if (!m) return null;
  const t = await transcribeBuffer(m.buf, m.type || 'audio/ogg');
  if (t) await audit(p.from || 'voice', t.slice(0, 200), 'voice_in', 'stt ' + m.buf.length + ' bytes');
  return t;
}
function ttsChunks(text) {
  const clean = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>|]/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = clean.split(/(?<=[.!?Ø])\s+/);
  const out = [];
  let cur = '';
  for (const seg of parts) {
    const piece = String(seg || '').trim();
    if (!piece) continue;
    if ((cur + ' ' + piece).length > 170) { if (cur) out.push(cur); cur = piece; } else cur = cur ? cur + ' ' + piece : piece;
  }
  if (cur) out.push(cur);
  return out.slice(0, 6);
}
async function ttsMp3(text) {
  const bufs = [];
  for (const chunk of ttsChunks(text)) {
    const u = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=' + encodeURIComponent(chunk);
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) { console.log('[tts] http ' + r.status); continue; }
      bufs.push(Buffer.from(await r.arrayBuffer()));
    } catch (e) { console.log('[tts] fetch failed: ' + e.message); }
  }
  return bufs.length ? Buffer.concat(bufs) : null;
}
function voiceScript(text) {
  const t = String(text || '');
  const body = t.split('\nØ§ÙÙØµØ§Ø¯Ø±:')[0];
  const sentences = body.replace(/\s+/g, ' ').split(/(?<=[.!?Ø])\s+/).filter((x) => x.trim().length > 12);
  let out = '';
  for (const sn of sentences) { if ((out + ' ' + sn).length > 320) break; out = out ? out + ' ' + sn : sn; }
  return (out || body.slice(0, 300)).trim();
}
async function voiceNote(chatId, text) {
  const script = voiceScript(text);
  if (!script) return false;
  const mp3 = await ttsMp3(script);
  if (!mp3) return false;
  const body = JSON.stringify({ session: SESSION, chatId, file: { mimetype: 'audio/mpeg', filename: 'reply.mp3', data: mp3.toString('base64') }, convert: true });
  for (const path of ['/api/sendVoice', '/api/' + SESSION + '/sendVoice']) {
    try {
      const r = await fetch(WAHA + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body });
      const t = await r.text();
      if (r.ok) { console.log('[tts] voice note sent ' + chatId + ' bytes=' + mp3.length); await audit(chatId, script.slice(0, 150), 'voice_out', 'tts ' + mp3.length + ' bytes'); return true; }
      console.log('[tts] ' + path + ' -> ' + r.status + ' ' + t.slice(0, 120));
    } catch (e) { console.log('[tts] ' + path + ' failed: ' + e.message); }
  }
  return false;
}
const SURAHS = ['Ø§ÙÙØ§ØªØ­Ø©','Ø§ÙØ¨ÙØ±Ø©','Ø¢Ù Ø¹ÙØ±Ø§Ù','Ø§ÙÙØ³Ø§Ø¡','Ø§ÙÙØ§Ø¦Ø¯Ø©','Ø§ÙØ£ÙØ¹Ø§Ù','Ø§ÙØ£Ø¹Ø±Ø§Ù','Ø§ÙØ£ÙÙØ§Ù','Ø§ÙØªÙØ¨Ø©','ÙÙÙØ³','ÙÙØ¯','ÙÙØ³Ù','Ø§ÙØ±Ø¹Ø¯','Ø§Ø¨Ø±Ø§ÙÙÙ','Ø§ÙØ­Ø¬Ø±','Ø§ÙÙØ­Ù','Ø§ÙØ¥Ø³Ø±Ø§Ø¡','Ø§ÙÙÙÙ','ÙØ±ÙÙ','Ø·Ù','Ø§ÙØ£ÙØ¨ÙØ§Ø¡','Ø§ÙØ­Ø¬','Ø§ÙÙØ¤ÙÙÙÙ','Ø§ÙÙÙØ±','Ø§ÙÙØ±ÙØ§Ù','Ø§ÙØ´Ø¹Ø±Ø§Ø¡','Ø§ÙÙÙÙ','Ø§ÙÙØµØµ','Ø§ÙØ¹ÙÙØ¨ÙØª','Ø§ÙØ±ÙÙ','ÙÙÙØ§Ù','Ø§ÙØ³Ø¬Ø¯Ø©','Ø§ÙØ£Ø­Ø²Ø§Ø¨','Ø³Ø¨Ø¥','ÙØ§Ø·Ø±','ÙØ³','Ø§ÙØµØ§ÙØ§Øª','Øµ','Ø§ÙØ²ÙØ±','ØºØ§ÙØ±','ÙØµÙØª','Ø§ÙØ´ÙØ±Ù','Ø§ÙØ²Ø®Ø±Ù','Ø§ÙØ¯Ø®Ø§Ù','Ø§ÙØ¬Ø§Ø«ÙØ©','Ø§ÙØ£Ø­ÙØ§Ù','ÙØ­ÙØ¯','Ø§ÙÙØªØ­','Ø§ÙØ­Ø¬Ø±Ø§Øª','Ù','Ø§ÙØ°Ø§Ø±ÙØ§Øª','Ø§ÙØ·ÙØ±','Ø§ÙÙØ¬Ù','Ø§ÙÙÙØ±','Ø§ÙØ±Ø­ÙÙ','Ø§ÙÙØ§ÙØ¹Ø©','Ø§ÙØ­Ø¯ÙØ¯','Ø§ÙÙØ¬Ø§Ø¯ÙØ©','Ø§ÙØ­Ø´Ø±','Ø§ÙÙÙØªØ­ÙØ©','Ø§ÙØµÙ','Ø§ÙØ¬ÙØ¹Ø©','Ø§ÙÙÙØ§ÙÙÙÙ','Ø§ÙØªØºØ§Ø¨Ù','Ø§ÙØ·ÙØ§Ù','Ø§ÙØªØ­Ø±ÙÙ','Ø§ÙÙÙÙ','Ø§ÙÙÙÙ','Ø§ÙØ­Ø§ÙØ©','Ø§ÙÙØ¹Ø§Ø±Ø¬','ÙÙØ­','Ø§ÙØ¬Ù','Ø§ÙÙØ²ÙÙ','Ø§ÙÙØ¯Ø«Ø±','Ø§ÙÙÙØ§ÙØ©','Ø§ÙØ§ÙØ³Ø§Ù','Ø§ÙÙØ±Ø³ÙØ§Øª','Ø§ÙÙØ¨Ø¥','Ø§ÙÙØ§Ø²Ø¹Ø§Øª','Ø¹Ø¨Ø³','Ø§ÙØªÙÙÙØ±','Ø§ÙØ¥ÙÙØ·Ø§Ø±','Ø§ÙÙØ·ÙÙÙÙ','Ø§ÙØ¥ÙØ´ÙØ§Ù','Ø§ÙØ¨Ø±ÙØ¬','Ø§ÙØ·Ø§Ø±Ù','Ø§ÙØ£Ø¹ÙÙ','Ø§ÙØºØ§Ø´ÙØ©','Ø§ÙÙØ¬Ø±','Ø§ÙØ¨ÙØ¯','Ø§ÙØ´ÙØ³','Ø§ÙÙÙÙ','Ø§ÙØ¶Ø­Ù','Ø§ÙØ´Ø±Ø­','Ø§ÙØªÙÙ','Ø§ÙØ¹ÙÙ','Ø§ÙÙØ¯Ø±','Ø§ÙØ¨ÙÙØ©','Ø§ÙØ²ÙØ²ÙØ©','Ø§ÙØ¹Ø§Ø¯ÙØ§Øª','Ø§ÙÙØ§Ø±Ø¹Ø©','Ø§ÙØªÙØ§Ø«Ø±','Ø§ÙØ¹ØµØ±','Ø§ÙÙÙØ²Ø©','Ø§ÙÙÙÙ','ÙØ±ÙØ´','Ø§ÙÙØ§Ø¹ÙÙ','Ø§ÙÙÙØ«Ø±','Ø§ÙÙØ§ÙØ±ÙÙ','Ø§ÙÙØµØ±','Ø§ÙÙØ³Ø¯','Ø§ÙØ¥Ø®ÙØ§Øµ','Ø§ÙÙÙÙ','Ø§ÙÙØ§Ø³'];

// ===== ØªÙØ§ÙØ§Øª (mp3quran.net) =====
let RECITERS = null;
async function recitersList() {
  if (RECITERS) return RECITERS;
  const r = await fetch('https://www.mp3quran.net/api/v3/reciters?language=ar');
  if (!r.ok) { console.log('[tilawa] reciters http ' + r.status); return []; }
  const j = await r.json().catch(() => ({}));
  RECITERS = (j.reciters || []).map((x) => ({ id: x.id, name: x.name, server: (x.moshaf && x.moshaf[0] && x.moshaf[0].server) || '', moshaf: (x.moshaf && x.moshaf[0] && x.moshaf[0].name) || '' })).filter((x) => x.server);
  console.log('[tilawa] reciters cached: ' + RECITERS.length);
  return RECITERS;
}
function surahNumber(t) {
  const n = norm(t);
  let best = 0, bestLen = 0;
  for (let i = 0; i < SURAHS.length; i++) {
    const nm = norm(SURAHS[i]);
    if (nm.length < 3) continue;
    if (n.includes(nm) && nm.length > bestLen) { best = i + 1; bestLen = nm.length; }
  }
  return best;
}
function pickReciter(list, t) {
  const n = norm(t);
  let best = null;
  for (const r of list) {
    const parts = norm(r.name).split(' ').filter((w) => w.length > 2);
    const hit = parts.some((w) => n.includes(w));
    if (hit && (!best || parts.length > best.score)) best = { r, score: parts.length };
  }
  return best ? best.r : null;
}
async function tilawaReply(text, chatId) {
  const n = norm(text);
  // Â«Ø´ØºÙÂ» ÙØ§Ø²Ù ØªÙÙÙ ÙÙÙØ© ÙÙØ­Ø¯ÙØ§: Â«Ø§ÙØ´ØºÙ/ÙØ´ØºÙÙ/ÙØ´ØºÙØ©Â» ÙØ´ Ø·ÙØ¨ ØªÙØ§ÙØ©
  const hasTilawaCtx = /(ØªÙØ§ÙÙ|ØªÙØ§ÙØ©|Ø³ÙØ±Ù|Ø³ÙØ±Ø©|Ø§ÙØ±Ø§|Ø§ÙØ±Ø£|Ø§Ø³ÙØ¹Ù|Ø§Ø³ÙØ¹|ÙØ±Ø§Ù|ÙØ±Ø¢Ù)/.test(n);
  const barePlay = /^(?:ÙØ§ )?(?:ÙÙÙÙ |ÙÙ Ø³ÙØ­Øª )?(?:Ø´ØºÙ|Ø´ØºÙÙ|Ø´ØºÙÙÙ)(?: ØªÙØ§ÙÙ| ØªÙØ§ÙØ©)?$/.test(n.trim());
  if (!hasTilawaCtx && !barePlay) return null;
  const num = surahNumber(text);
  if (!num) return 'Ø§ÙØªØ¨ Ø§Ø³Ù Ø§ÙØ³ÙØ±Ø© Ø¨Ø§ÙØ¸Ø¨Ø·Ø ÙØ£ÙØ§ Ø£Ø¬ÙØ¨ÙÙ Ø§ÙØªÙØ§ÙØ©.';
  const list = await recitersList();
  if (!list.length) return null;
  const rec = pickReciter(list, text) || list.find((x) => /Ø§ÙØ¹ÙØ§Ø³Ù|Ø§ÙØ­ØµØ±Ù|Ø§ÙÙÙØ´Ø§ÙÙ|Ø¹Ø¨Ø¯ Ø§ÙØ¨Ø§Ø³Ø·|Ø§ÙØ³Ø¯ÙØ³/.test(x.name)) || list[0];
  const url = rec.server + String(num).padStart(3, '0') + '.mp3';
  const head = await publicFetch(url, {method:'HEAD'}).catch(() => null);
  if (!head || !head.ok) { console.log('[tilawa] audio missing ' + url); return 'ÙØ´ ÙØ§ÙÙ ØªØ³Ø¬ÙÙ ÙÙØ³ÙØ±Ø© Ø¯Ù Ø¨ØµÙØª ' + rec.name + '. Ø¬Ø±ÙØ¨ ÙØ§Ø±Ø¦ ØªØ§ÙÙ.'; }
  const okSend = chatId ? await sendAudioUrl(chatId, url, SURAHS[num - 1] + ' â ' + rec.name) : false;
  await audit(chatId || 'tilawa', SURAHS[num - 1] + ' | ' + rec.name, 'tilawa', url + (okSend ? ' sent' : ' not sent'));
  return 'ØªÙØ§ÙØ© Ø³ÙØ±Ø© ' + SURAHS[num - 1] + ' Ø¨ØµÙØª ' + rec.name + ' (' + rec.moshaf + ')' + (okSend ? 'Ø Ø¨Ø§Ø¹ØªÙØ§ ÙÙ ÙÙÙ.' : '.') + '\n' + url;
}
const MAX_FILE_BYTES = 20 * 1024 * 1024;

// ===== ÙÙÙÙØ¯ PDF Ø¹Ø±Ø¨Ù (python + reportlab) =====
const PDF_DIR = process.env.PDF_DIR || '/tmp/pdfout';
const PDF_SCRIPT = process.env.PDF_SCRIPT || '/srv/app/pdf.py';
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3';
function readReqJson(req, limit) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > (limit || 400000)) { try { req.destroy(); } catch (e) {} } });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
function runPdf(spec) {
  return new Promise((resolve) => {
    try { fs.mkdirSync(PDF_DIR, { recursive: true }); } catch (e) {}
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const specPath = path.join(PDF_DIR, id + '.json');
    const outPath = path.join(PDF_DIR, id + '.pdf');
    try { fs.writeFileSync(specPath, JSON.stringify(spec)); } catch (e) { return resolve({ ok: false, error: 'spec write: ' + e.message }); }
    let err = '';
    let ch;
    try { ch = spawn(PYTHON_BIN, [PDF_SCRIPT, specPath, outPath], { timeout: 120000 }); } catch (e) { return resolve({ ok: false, error: 'spawn: ' + e.message }); }
    ch.stdout.on('data', (d) => { err += String(d).slice(0, 400); });
    ch.stderr.on('data', (d) => { err += String(d).slice(0, 400); });
    ch.on('error', (e) => resolve({ ok: false, error: 'spawn error: ' + e.message }));
    ch.on('close', (code) => {
      fs.promises.unlink(specPath).catch(() => {});
      let bytes = 0;
      try { bytes = fs.statSync(outPath).size; } catch (e) {}
      if (code === 0 && bytes > 0) return resolve({ ok: true, bytes, file: outPath, log: err.slice(-300) });
      fs.promises.unlink(outPath).catch(() => {});
      console.log('[pdf] failed code=' + code + ' ' + err.slice(-400));
      resolve({ ok: false, error: 'pdf failed', code, log: err.slice(-400) });
    });
  });
}
async function makePdfAndSend(req, spec, chatId, caption) {
  const r = await runPdf(spec);
  if (!r.ok) return r;
  let pdf;
  try { if (r.bytes <= MAX_FILE_BYTES) pdf = await fs.promises.readFile(r.file); } finally { await fs.promises.unlink(r.file).catch(() => {}); }
  const sent = await sendFileBytes(chatId, pdf, String(spec && spec.title ? spec.title : 'document').slice(0, 40) + '.pdf', 'application/pdf', caption || '');
  return { ok: true, bytes: r.bytes, sent };
}
async function sendFileBytes(chatId, buf, filename, mimetype, caption) {
  const g = await fileGate(chatId);
  if (g || !buf?.length || buf.length > MAX_FILE_BYTES || (await getSetting('simulate','0')) === '1') return {ok:false, reason:g || 'size_or_simulate'};
  const bytes = buf.length;
  const body = JSON.stringify({session:SESSION, chatId, file:{data:buf.toString('base64'), mimetype:mimetype || 'application/octet-stream', filename:filename || 'file'}, caption:caption || ''});
  const errs = [];
  for (const path of ['/api/sendFile', '/api/' + SESSION + '/sendFile', '/api/sendDocument', '/api/' + SESSION + '/sendDocument']) {
    try {
      const r = await fetch(WAHA + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body });
      const t = await r.text();
      if (r.ok) { console.log('[file] sent ' + chatId + ' ' + bytes + 'B ' + (filename || '') + ' via ' + path); await audit(chatId, String(filename || "file").slice(0, 120), 'file_out', bytes + 'B ' + (mimetype || '') + ' via ' + path); return { ok: true, bytes, via: path }; }
      errs.push(path + ' -> ' + r.status + ' ' + t.slice(0, 160));
      console.log('[file] ' + path + ' -> ' + r.status + ' ' + t.slice(0, 160));
    } catch (e) { errs.push(path + ' -> ' + e.message); console.log('[file] ' + path + ' failed: ' + e.message); }
  }
  return { ok: false, reason: 'send_failed', errs };
}
async function sendFileUrl(chatId, url, filename, mimetype, caption) {
  if (!OWN_IDS.has(String(chatId)) || await fileGate(chatId)) return {ok:false, reason:'gated'};
  try {
    const r = await publicFetch(url,{maxBytes:MAX_FILE_BYTES});
    if (!r.ok) return {ok:false,reason:'unreachable',status:r.status};
    return await sendFileBytes(chatId,r.bytes,filename,mimetype,caption);
  } catch (e) { return {ok:false,reason:'blocked_or_failed_fetch'}; }
}
async function sendAudioUrl(chatId, url, caption) {
  const out = await sendFileUrl(chatId,url,'tilawa.mp3','audio/mpeg',caption);
  return out.ok;
}

// ===== Ø£Ø°ÙØ§Ø± (Ø­ØµÙ Ø§ÙÙØ³ÙÙ) =====
let HISN = null;
async function hisnDoors() {
  if (HISN) return HISN;
  const r = await fetch('https://www.hisnmuslim.com/api/ar/husn_ar.json');
  if (!r.ok) { console.log('[adhkar] doors http ' + r.status); return []; }
  const raw = (await r.text()).replace(/^\uFEFF/, '');
  let j = {};
  try { j = JSON.parse(raw); } catch (e) { console.log('[adhkar] doors parse failed: ' + e.message); return []; }
  HISN = (j['Ø§ÙØ¹Ø±Ø¨ÙØ©'] || []).map((x) => ({ id: x.ID, title: x.TITLE, text: x.TEXT }));
  console.log('[adhkar] doors cached: ' + HISN.length);
  return HISN;
}
async function adhkarReply(text) {
  const n = norm(text);
  if (!/(Ø§Ø°ÙØ§Ø±|Ø£Ø°ÙØ§Ø±|Ø°ÙØ±|ÙØ±Ø¯|Ø¯Ø¹Ø§Ø¡|Ø§Ø¯Ø¹ÙÙ|Ø£Ø¯Ø¹ÙØ©|Ø±ÙÙÙ|Ø±ÙÙØ©)/.test(n)) return null;
  const doors = await hisnDoors();
  if (!doors.length) return null;
  let door = null;
  if (/(ØµØ¨Ø§Ø­)/.test(n)) door = doors.find((d) => /ØµØ¨Ø§Ø­/.test(d.title));
  else if (/(ÙØ³Ø§Ø¡|ÙØ³Ø§)/.test(n)) door = doors.find((d) => /ÙØ³Ø§Ø¡/.test(d.title));
  else if (/(ÙÙÙ|Ø§ÙØ§Ù)/.test(n)) door = doors.find((d) => /Ø§ÙÙÙÙ/.test(d.title));
  else if (/(Ø±ÙÙÙ|Ø±ÙÙØ©|Ø­Ø³Ø¯|Ø¹ÙÙ)/.test(n)) door = doors.find((d) => /Ø§ÙØ±ÙÙØ©|Ø±ÙÙØ©/.test(d.title));
  else if (/(ÙÙ|ØºÙ|ÙØ±Ø¨|Ø¶ÙÙ)/.test(n)) door = doors.find((d) => /Ø§ÙÙÙ|Ø§ÙÙØ±Ø¨|Ø§ÙØºÙ/.test(d.title));
  if (!door) door = doors.find((d) => /Ø¯Ø¹Ø§Ø¡/.test(d.title)) || doors[0];
  const r = await publicFetch(door.text);
  if (!r.ok) { console.log('[adhkar] door http ' + r.status); return null; }
  const rawDoor = (await r.text()).replace(/^\uFEFF/, '');
  let j = {};
  try { j = JSON.parse(rawDoor); } catch (e) { console.log('[adhkar] door parse failed: ' + e.message); return null; }
  const arr = Object.values(j)[0] || [];
  const items = arr.map((x) => ({ text: String(x.ARABIC_TEXT || x.TEXT || '').trim(), count: x.REPEAT || x.COUNT || '', ref: x.REFERENCE || '' })).filter((x) => x.text);
  if (!items.length) return null;
  const top = items.slice(0, 8);
  const body = top.map((x, i) => (i + 1) + '. ' + x.text.replace(/\s+/g, ' ') + (x.count ? '\n   (Ø§ÙØªÙØ±Ø§Ø±: ' + x.count + ')' : '') + (x.ref ? '\n   [' + x.ref + ']' : '')).join('\n\n');
  await audit('adhkar', door.title, 'adhkar', items.length + ' items, sent ' + top.length);
  return door.title + ' (ÙÙ Ø­ØµÙ Ø§ÙÙØ³ÙÙ):\n\n' + body;
}

// ===== ÙØªØ¨ (Ø£Ø±Ø´ÙÙ Ø§ÙØ¥ÙØªØ±ÙØª + ÙÙØ¯Ø§ÙÙ) =====
async function bookReply(text) {
  const n = norm(text);
  let soft = false;
  if (!/(ÙØªØ§Ø¨|ÙØªØ¨|ÙÙØªØ¨Ù|ÙÙØªØ¨Ø©|Ø±ÙØ§ÙØ©|Ø±ÙØ§ÙÙ|pdf|Ø¨Ù Ø¯Ù Ø§Ù)/.test(n)) {
    // ÙÙØ· Â«Ø§ÙØ¹ÙÙØ§Ù ÙÙØ§ÙÙØ¤ÙÙÂ» Ø²Ù Â«Ø§ÙØ£ÙØ§Ù ÙØ·Ù Ø­Ø³ÙÙÂ» â ÙÙ ØºÙØ± ÙÙÙØ© ÙØªØ§Ø¨
    const t = String(text).trim();
    const words = t.split(/\s+/);
    if (words.length < 2 || words.length > 5 || t.length > 45 || /[?Ø!]/.test(t)) return null;
    if (!words.some((w) => /^Ø§Ù[\u0621-\u064A]{2,}$/.test(w))) return null;
    if (!words.some((w) => /^Ù[\u0621-\u064A]{2,}$/.test(w))) return null;
    soft = true;
  }
  const q = String(text).replace(/(^|\s)(Ø¹Ø§ÙØ²|Ø¹Ø§ÙØ²|Ø§Ø¨Ø¹ØªÙÙ|ÙØ§Øª|Ø¯ÙØ±ÙÙ|Ø¯ÙØ± ÙÙ|ÙØªØ§Ø¨|ÙØªØ¨|ÙÙØªØ¨Ù|ÙÙØªØ¨Ø©|Ø±ÙØ§ÙØ©|Ø±ÙØ§ÙÙ|pdf|Ø¨Ù Ø¯Ù Ø§Ù|ÙÙÙÙ|ÙÙ ÙØ¶ÙÙ|ÙÙ Ø³ÙØ­Øª|ÙØ§)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) return 'Ø§ÙØªØ¨ Ø§Ø³Ù Ø§ÙÙØªØ§Ø¨ Ø£Ù Ø§ÙÙØ¤ÙÙ Ø§ÙÙÙ Ø¨ØªØ¯ÙØ± Ø¹ÙÙÙ.';
  const hits = [];
  try {
    const terms = String(q).split(/\s+/).map((w) => (/^Ø§Ù/.test(w) ? w : w.replace(/^(Ù|Ø¨|Ù)(?=[\u0621-\u064A]{2,})/, ''))).filter((w) => w.length > 1);
    const base = (terms.join(' ') || q);
    const u = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent('title:(' + base + ') AND mediatype:texts') + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=year&fl%5B%5D=language&rows=12&output=json';
    const r = await fetch(u, { headers: { 'User-Agent': 'RaqeemWhatsAppBot/1.0' } });
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      const docs = (j.response && j.response.docs) || [];
      console.log('[books] archive numFound=' + ((j.response && j.response.numFound) || 0) + ' q=' + base);
      const qn = norm(q);
      const scored = docs.map((d) => {
        const t = String(d.title || '');
        let sc = 0;
        if (norm(t).includes(qn)) sc += 3;
        const lang = Array.isArray(d.language) ? d.language.join(' ') : String(d.language || '');
        if (/arab/i.test(lang)) sc += 2;
        if (/pdf/i.test(String(d.format || ''))) sc += 1;
        return { d, sc };
      }).sort((a, b) => b.sc - a.sc);
      for (const { d } of scored.slice(0, 6)) {
        hits.push({ title: String(d.title || '').slice(0, 80), creator: String(d.creator || '').slice(0, 50), year: d.year || '', url: 'https://archive.org/details/' + d.identifier, src: 'archive.org' });
      }
    } else console.log('[books] archive http ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
  } catch (e) { console.log('[books] archive failed: ' + e.message); }
  try {
    const h = await fetch('https://www.hindawi.org/books/?q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }, signal: AbortSignal.timeout(1) }).catch(() => ({ ok: false, status: 0 }));
    if (h.ok) {
      const html = await h.text();
      const re = /<a[^>]+href="(\/books\/(\d+)\/?)"[^>]*>([\s\S]{0,120}?)<\/a>/g;
      let m, c = 0;
      while ((m = re.exec(html)) && c < 3) {
        const t = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (t.length > 1) { hits.push({ title: t.slice(0, 80), creator: '', year: '', url: 'https://www.hindawi.org/books/' + m[2] + '/', src: 'hindawi.org' }); c++; }
      }
    } else console.log('[books] hindawi http ' + h.status);
  } catch (e) { console.log('[books] hindawi failed: ' + e.message); }
  if (!hits.length) return soft ? null : 'ÙØ´ ÙØ§ÙÙ ÙØªØ§Ø¨ Ø¨Ø§ÙØ§Ø³Ù Ø¯Ù ÙÙ Ø£Ø±Ø´ÙÙ Ø§ÙØ¥ÙØªØ±ÙØª ÙÙØ§ ÙÙØ¯Ø§ÙÙ. Ø¬Ø±ÙØ¨ Ø§Ø³Ù ØªØ§ÙÙ Ø£Ù Ø§Ø³Ù Ø§ÙÙØ¤ÙÙ.';
  const lines = hits.slice(0, 5).map((x, i) => (i + 1) + '. ' + (x.title || '(Ø¨Ø¯ÙÙ Ø¹ÙÙØ§Ù)') + (x.creator ? ' â ' + x.creator : '') + (x.year ? ' (' + x.year + ')' : '') + '\n   ' + x.url + '\n   ' + x.src);
  await audit('books', q.slice(0, 80), 'books', hits.length + ' hits');
  return 'ÙÙÙØª ' + hits.length + ' ÙØªÙØ¬Ø© ÙÙÂ«' + q + 'Â»:\n\n' + lines.join('\n') + '\n\nÙÙØ¯Ø§ÙÙ Ø¨ÙØ±ÙØ¶ Ø§ÙØ·ÙØ¨Ø§Øª ÙÙ Ø§ÙØ³ÙØ±ÙØ± (403)Ø ÙØ£ØºÙØ¨ Ø§ÙÙØªØ§ÙØ¬ ÙÙ Ø£Ø±Ø´ÙÙ Ø§ÙØ¥ÙØªØ±ÙØª.';
}
function mediaKind(p) {
  const t = String((p && p.type) || '').toLowerCase();
  const dt = String((p && p._data && p._data.type) || '').toLowerCase();
  const mt = String((p && p.media && (p.media.mimetype || p.media.mimeType)) || '').toLowerCase();
  const raw = t || dt;
  if (raw === 'sticker') return 'sticker';
  if (raw === 'image' || mt.startsWith('image/')) return 'image';
  if (raw === 'ptt' || raw === 'audio' || raw === 'voice' || mt.startsWith('audio/')) return 'voice';
  if (raw === 'video' || mt.startsWith('video/')) return 'video';
  if (raw === 'document' || mt) return 'document';
  return '';
}
// v200: ÙØ±Ø§Ø± Ø§ÙØ±Ø¯ ÙÙ ÙÙØ§Ù ÙØ§Ø­Ø¯ â ÙÙ ÙØ³Ø§Ø± (Ø´Ø§Øª ÙÙØ³Ù Ø£Ù Ø´Ø§Øª Ø­Ø¯ ØªØ§ÙÙ) Ø¨ÙÙØ± ÙÙ ÙÙØ§
// ÙÙ Ø®Ø·ÙØ© ÙØªØºÙÙØ©: ÙÙ Ø£Ù Ø­Ø§Ø¬Ø© ÙÙØ¹ØªØ Ø§ÙØ±Ø¯ Ø§ÙØ£ØµÙÙ Ø¨ÙÙØ¶Ù Ø²Ù ÙØ§ ÙÙ ÙÙÙÙØ´ ØµÙØª
// Ø³Ø¹Ø± Ø§ÙØ¯ÙÙØ§Ø± ÙÙ Ø£ÙØªØ± ÙÙ Ø³ÙÙ ÙÙ Ø±Ø¯ ÙØ§Ø­Ø¯ â ÙÙØ³ ÙØµØ¯Ø± Ø§ÙØ£Ø³Ø¹Ø§Ø± Ø§ÙÙØ­Ø¸ÙØ© (open.er-api)
const MARKET_CUR = [['ÙØµØ±', 'EGP', 'Ø¬ÙÙÙ'], ['Ø§ÙØ³Ø¹ÙØ¯ÙÙ', 'SAR', 'Ø±ÙØ§Ù'], ['Ø§ÙØ§ÙØ§Ø±Ø§Øª', 'AED', 'Ø¯Ø±ÙÙ'], ['Ø§ÙÙÙÙØª', 'KWD', 'Ø¯ÙÙØ§Ø±'], ['ÙØ·Ø±', 'QAR', 'Ø±ÙØ§Ù'], ['Ø§ÙØ¨Ø­Ø±ÙÙ', 'BHD', 'Ø¯ÙÙØ§Ø±'], ['Ø¹ÙØ§Ù', 'OMR', 'Ø±ÙØ§Ù'], ['Ø§ÙØ§Ø±Ø¯Ù', 'JOD', 'Ø¯ÙÙØ§Ø±'], ['ØªØ±ÙÙØ§', 'TRY', 'ÙÙØ±Ù']];
async function multiMarketPrice(text, cid) {
  const n = norm(text);
  if (!/(Ø¯ÙÙØ§Ø±|dollar|usd)/.test(n)) return null;
  const seen = new Set(); const picks = [];
  for (const m of MARKET_CUR) { if (n.includes(m[0]) && !seen.has(m[1])) { seen.add(m[1]); picks.push(m); } }
  // v208: Ø³ÙÙ ÙØªØ³ÙÙÙ ÙÙØ´ Ø¹ÙØ¯ÙØ§ â ÙÙÙÙÙØ§ Ø¨Ø¯Ù ÙØ§ ÙØ±Ø¯ Ø¨Ø³Ø¹Ø± ÙØµØ±
  const OTHER_MKT = /(Ø§ÙÙØ§Ø¨Ø§Ù|Ø§ÙØµÙÙ|Ø§ÙÙØ§ÙÙØ§|Ø£ÙÙØ§ÙÙØ§|ÙØ±ÙØ³Ø§|Ø¨Ø±ÙØ·Ø§ÙÙØ§|Ø§ÙØ±ÙÙØ§|Ø£ÙØ±ÙÙØ§|ÙÙØ¯Ø§|Ø§ÙÙÙØ¯|Ø¨Ø§ÙØ³ØªØ§Ù|Ø±ÙØ³ÙØ§|Ø§ÙØ¨Ø±Ø§Ø²ÙÙ|Ø§ÙÙØºØ±Ø¨|ØªÙÙØ³|Ø§ÙØ¬Ø²Ø§Ø¦Ø±|ÙÙØ¨ÙØ§|Ø§ÙØ³ÙØ¯Ø§Ù)/;
  if (!picks.length && OTHER_MKT.test(n)) { console.log('[price] unknown market asked'); return 'ÙØ´ Ø¹ÙØ¯Ù Ø³Ø¹Ø± Ø§ÙØ³ÙÙ Ø¯Ù Ø¯ÙÙÙØªÙ. Ø¹ÙØ¯Ù ÙØµØ± ÙØ§ÙØ³Ø¹ÙØ¯ÙØ© ÙØ§ÙØ¥ÙØ§Ø±Ø§Øª ÙØ§ÙÙÙÙØª ÙÙØ·Ø± ÙØ§ÙØ¨Ø­Ø±ÙÙ ÙØ¹ÙØ§Ù ÙØ§ÙØ£Ø±Ø¯Ù ÙØªØ±ÙÙØ§. ÙÙÙÙ ÙØ§Ø­Ø¯ ÙÙÙÙ.'; }
  if (picks.length < 2 && !(picks.length === 1 && picks[0][1] !== 'EGP')) return null;
  const j = await fetchJson('https://open.er-api.com/v6/latest/USD', 9000);
  const rates = j && j.rates;
  if (!rates) { console.log('[price] multi-market api failed'); return null; }
  const lines = picks.map((m) => 'Ø¯ÙÙØ§Ø± ÙÙ ' + m[0] + ': ' + fmtNum(rates[m[1]]) + ' ' + m[2]).filter((x) => x.indexOf('undefined') < 0);
  if (!lines.length) return null;
  console.log('[price] multi-market ' + picks.map((m) => m[1]).join(','));
  return 'Ø³Ø¹Ø± Ø§ÙØ¯ÙÙØ§Ø± Ø¯ÙÙÙØªÙ (open.er-api):\n' + lines.join('\n');
}
async function ownerAnswer(chatId, text) {
  const t = String(text || '').trim();
  if (!t) return EMPTY_FALLBACK;
  try { if (isVagueAsk(t)) { await audit(chatId, t.slice(0, 200), 'vague_ask', 'asked for the subject only (unified)').catch(() => {}); return vagueAskReply(t); } } catch (e) { console.log('[answer] vague check failed: ' + e.message); }
  let rem = null;
  try { rem = parseReminder(t); } catch (e) { console.log('[answer] reminder parse failed: ' + e.message); }
  if (rem) {
    try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, rem.what, new Date(Date.now() + rem.ms)]); } catch (e) { console.log('[answer] reminder save failed: ' + e.message); }
    await audit(chatId, t.slice(0, 120), 'reminder', 'created Â«' + rem.what + 'Â» in ' + Math.round(rem.ms / 60000) + ' min (unified)').catch(() => {});
    console.log('[answer] reminder created chat=' + chatId + ' in ' + Math.round(rem.ms / 60000) + 'min');
    return reminderAck(rem);
  }
  // v215: Â«ØªØ­Ø¨ Ø£Ø¯ÙØ±ØÂ» Ø¨Ø¹Ø¯ÙØ§ Â«Ø£ÙÙÙÂ» â Ø§ÙÙØ¹Ø¯ Ø¨ÙØªÙÙÙØ° ÙÙØ§Ø ÙÙ ÙÙØ³ Ø§ÙÙØ³Ø§Ø± Ø§ÙÙÙ Ø¨ÙØ±Ø¯
  try {
    const ps = await getPendingSearch(chatId);
    const n0 = norm(t);
    const w0 = n0.split(' ').filter(Boolean);
    const yesish0 = SEARCH_YES.includes(n0) || (w0.length > 1 && w0.length <= 3 && w0.every((w) => SEARCH_YES.includes(w) || YES_WORDS.includes(w)));
    const searchAsk0 = /^(?:(?:Ø§ÙÙÙ|Ø£ÙÙÙ|ØªÙØ§Ù|Ø§ÙÙØ¯|Ø£ÙÙØ¯|ÙÙØ§|Ø·Ø¨|Ø·ÙØ¨)\s+)?(?:Ø¯ÙØ±|Ø§Ø¨Ø­Ø«|Ø¨Ø­Ø«|Ø§Ø¨Ø­Ø«ÙÙ)$/.test(n0);
    if (ps && ps.question) {
      if (yesish0) {
        await clearPendingSearch(chatId);
        console.log('[offer] approved, searching: ' + String(ps.question).slice(0, 60));
        await audit(chatId, String(t).slice(0, 120), 'search_yes', 'search offer approved -> ' + String(ps.question).slice(0, 80)).catch(() => {});
        let body0 = '';
        try { body0 = await composeDraft(ps.question, true, chatId, { notify: false, approved: true }); } catch (e) { console.log('[offer] search failed: ' + e.message); }
        if (body0 && String(body0).trim()) { try { noteLive(chatId, ps.question); ctxSet(chatId, ps.question); } catch (e) {} return String(body0).slice(0, 2600); }
        return 'ÙØ¹ÙØ´Ø Ø§ÙØ¨Ø­Ø« ÙÙØ¹ Ø¯ÙÙÙØªÙ. Ø¬Ø±ÙØ¨ ØªØ³Ø£ÙÙÙ ØªØ§ÙÙ ÙØ£ÙØ§ Ø£Ø¯ÙØ±.';
      }
      if (NO_WORDS.includes(n0)) { await clearPendingSearch(chatId); console.log('[offer] declined by ' + chatId); return 'ØªÙØ§ÙØ ÙØ´ ÙØ¨Ø­Ø«.'; }
      if (searchAsk0) { await clearPendingSearch(chatId); console.log('[offer] search asked with nothing armed chat=' + chatId); return 'Ø£Ø¯ÙØ± Ø¹ÙÙ Ø¥ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·Ø Ø§ÙØªØ¨ÙÙ Ø§ÙÙÙØ¶ÙØ¹ ÙØ£ÙØ§ Ø£Ø¯ÙØ± Ø¹ÙÙÙ ÙØ£Ø¬ÙØ¨ÙÙ Ø§ÙÙØµØ§Ø¯Ø±.'; }
      await clearPendingSearch(chatId);
      console.log('[offer] pending cleared, new message from ' + chatId);
    } else if (searchAsk0) {
      console.log('[offer] search asked with nothing armed chat=' + chatId);
      return 'Ø£Ø¯ÙØ± Ø¹ÙÙ Ø¥ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·Ø Ø§ÙØªØ¨ÙÙ Ø§ÙÙÙØ¶ÙØ¹ ÙØ£ÙØ§ Ø£Ø¯ÙØ± Ø¹ÙÙÙ ÙØ£Ø¬ÙØ¨ÙÙ Ø§ÙÙØµØ§Ø¯Ø±.';
    }
  } catch (e) { console.log('[offer] check failed: ' + e.message); }
  // v217: ÙØ³Ø®Ø© ÙÙ Ø§ÙØªØ¨Ø§Ø¯Ù Ø§ÙØ³Ø§Ø¨Ù ÙØ¨Ù ÙØ§ ÙØ³Ø¬ÙÙ Ø§ÙØ³Ø¤Ø§Ù Ø§ÙØ¬Ø¯ÙØ¯ â Ø¹Ø´Ø§Ù Ø§ÙØ¯ÙØ¬ ÙÙÙØ±Ø±Ø´ Ø§ÙØ³Ø¤Ø§Ù
  let prevTurn = null;
  try { prevTurn = lastTurn(chatId); } catch (e) {}
  let q = t;
  try { noteUserQ(chatId, t); } catch (e) {}
  // v212: Ø§ÙÙØªØ§Ø¨Ø¹Ø© Ø§ÙÙØµÙØ±Ø© Ø¨ØªØªØ­Ù ÙÙ Ø¢Ø®Ø± Ø±Ø¯ ÙØ¹ÙÙØ§Ø ÙØ¨Ù ÙØ§ Ø¯ÙØ¬ Ø§ÙØªÙØ¶ÙØ­ ÙØ§Ø®Ø¯ÙØ§ ÙÙÙØ¶ÙØ¹ Ø£ÙØ¯Ù
  let followCtx = '';
  let followMerged = false;
  try {
    const lt = prevTurn;
    if (lt && lt.kind === 'failed' && isBareFollowUp(t)) { console.log('[follow] last live fetch failed, not continuing it chat=' + chatId); return FOLLOW_FAIL_LINE; }
    if (lt && isBareFollowUp(t)) {
      if (lt.kind === 'live' && lt.lq) { q = followMerge(lt.lq, t); followMerged = true; console.log('[follow] merged with last live question chat=' + chatId + ' | ' + String(q).slice(0, 60)); }
      if (lt && lt.kind === 'failed') followCtx = '';
      else followCtx = '\n\nØ¢Ø®Ø± ØªØ¨Ø§Ø¯Ù ÙÙ Ø§ÙØ´Ø§Øª Ø¯Ù: Ø³Ø¤Ø§ÙÙ ÙØ§Ù Â«' + String(lt.q || '').slice(0, 200) + 'Â» ÙØ±Ø¯ÙÙ Ø¹ÙÙÙ ÙØ§Ù Â«' + String(lt.a || '').slice(0, 400) + 'Â». Ø±Ø³Ø§ÙØªÙ Ø§ÙØ¬Ø¯ÙØ¯Ø© ÙØªØ§Ø¨Ø¹Ø© ÙØµÙØ±Ø© Ø¹ÙÙ Ø§ÙØ±Ø¯ Ø¯ÙØ ÙØ´ Ø¹ÙÙ ÙÙØ¶ÙØ¹ Ø£ÙØ¯Ù. Ø¬Ø§ÙØ¨ Ø¹ÙÙ ÙÙØ³ Ø§ÙÙÙØ¶ÙØ¹ Ø§ÙÙÙ ÙÙ Ø±Ø¯ÙÙ Ø§ÙØ£Ø®ÙØ±. ÙÙÙ ÙØ´ Ø¨Ø§ÙÙ ÙÙ Ø¨ÙØ³Ø£Ù Ø¹Ù Ø¥ÙÙ Ø¨Ø§ÙØ¸Ø¨Ø·Ø Ø§Ø³Ø£ÙÙ Ø³Ø¤Ø§Ù ÙØµÙØ± ÙØ§Ø­Ø¯ Ø¨Ø³ ÙÙ ØºÙØ± ÙØ§ ØªØ®ÙÙÙ ÙÙØ¶ÙØ¹ ØªØ§ÙÙ.';
      console.log('[follow] context attached chat=' + chatId + ' kind=' + (lt.kind || 'model'));
    }
  } catch (e) { console.log('[follow] failed: ' + e.message); }
  if (!followMerged) { try { const prev = ctxGet(chatId); if (prev && prev.subject && isClarification(q)) { q = applyClarification(prev.subject, q); console.log('[answer] clarification merged chat=' + chatId); } } catch (e) { console.log('[answer] ctx failed: ' + e.message); } }
  // Ø·ÙØ¨ ÙØªØ§Ø¨Ø© Ø£Ù Ø±Ø³Ø§ÙØ© Ø·ÙÙÙØ© ÙÙÙØ§ Ø³Ø¤Ø§Ù ÙØ¯ÙÙÙ: ÙØ´ Ø³Ø¤Ø§Ù Ø¨ÙØ§ÙØ§Øª Ø­ÙÙØ©Ø ÙÙØ´ ÙÙØ®ØªØµØ± Ø¹ÙÙ Ø£ÙÙ ÙÙÙØ©
  const nQ = norm(q);
  const writingAsk = /(Ø§ÙØªØ¨|Ø§ÙØªØ¨ÙÙ|Ø§ÙØªØ¨ ÙÙ|ØµÙØº|ØµÙØ§ØºÙ|Ø­Ø±Ø±|Ø­Ø±Ø±ÙÙ|Ø§Ø¹ÙÙ ÙÙ|Ø§Ø¹ÙÙÙÙ|Ø¬ÙØ² ÙÙ|Ø¬ÙØ²ÙÙ|Ø§ÙÙ ÙÙ)/.test(nQ);
  const longMsg = String(q).length > 160;
  // Ø§ÙØ¨ÙØ§ÙØ§Øª Ø§ÙØ­ÙÙØ© ÙØ¨Ù Ø£Ù Ø¨Ø­Ø«: Ø·ÙØ³/ØªØ§Ø±ÙØ®/ØµÙØ§Ø©/ÙØ¬Ø±Ù ÙÙ ÙØµØ¯Ø±ÙØ§ Ø§ÙÙØ¨Ø§Ø´Ø±Ø ÙØ´ ÙÙ Ø§ÙÙÙØ¯ÙÙ.
  try {
    if (writingAsk || longMsg) { console.log('[answer] live-data skipped writingAsk=' + writingAsk + ' long=' + longMsg); }
    else {
      let live = '';
      if (explicitDateIn(q)) live = (await explicitDateReply(q, chatId)) || '';
      else if (looksLikeTodayQ(q) && !priceishQ(q)) live = await todayReply(q, chatId);
      else if (looksLikePrayerQ(q)) live = await prayerReply(q, chatId);
      else if (looksLikeHijriQ(q)) live = await hijriReply(q, chatId);
      else if (looksLikeWeatherQ(q)) live = await weatherReply(q, chatId);
      if (live) {
        if (isLiveFail(live)) { try { noteFail(chatId); } catch (e) {} console.log('[answer] live-data failed upstream, not a subject chat=' + chatId); }
        else { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} }
        console.log('[answer] live-data answered chat=' + chatId); return String(live).slice(0, 2600);
      }
    }
  } catch (e) { console.log('[answer] live-data failed: ' + e.message); }
  // Ø³Ø¹Ø±/ØµØ±Ù/Ø°ÙØ¨/Ø¹ÙÙØ© Ø±ÙÙÙØ©: ÙÙØ³ ÙØ§Ø¬ÙØ© Ø§ÙØ£Ø³Ø¹Ø§Ø± Ø§ÙÙØ­Ø¸ÙØ© Ø§ÙÙÙ Ø§ÙÙØ³Ø§Ø± Ø§ÙÙØ¯ÙÙ Ø¨ÙØ³ØªØ®Ø¯ÙÙØ§Ø ÙØ¨Ù Ø£Ù Ø¨Ø­Ø«
  try {
    const cmpQ = /(ÙØ§Ø±Ù|ÙÙØ§Ø±ÙØ©|Ø§ÙÙØ±Ù Ø¨ÙÙ|Ø£ÙØ¶Ù|Ø§ÙØ¶Ù|Ø£ÙÙÙØ§|Ø§ÙÙÙØ§|\bvs\b)/.test(nQ);
    const pastQ = /(Ø§ÙØ¨Ø§Ø±Ø­|Ø§ÙØ³|Ø§ÙØ§Ø³Ø¨ÙØ¹ Ø§ÙÙÙ ÙØ§Øª|Ø§ÙØ´ÙØ± Ø§ÙÙÙ ÙØ§Øª|Ø§ÙØ³ÙÙ Ø§ÙÙÙ ÙØ§ØªØª|Ø§ÙØ¹Ø§Ù Ø§ÙÙØ§Ø¶Ù|ÙØ§Ù Ø¨ÙØ§Ù|ÙØ§ÙØª Ø¨ÙØ§Ù|ÙØ§Ù Ø¨ÙØ§Ù)/.test(nQ);
    if (!writingAsk && !cmpQ && looksLikePriceQuestion(q)) {
      if (pastQ) {
        console.log('[answer] historical price asked, no archive source chat=' + chatId);
        return 'Ø§ÙØ£Ø³Ø¹Ø§Ø± Ø§ÙÙÙ Ø¹ÙØ¯Ù ÙØ­Ø¸ÙØ©Ø ÙØ¹ÙÙ Ø³Ø¹Ø± Ø¯ÙÙÙØªÙ Ø¨Ø³. ÙØ´ Ø¹ÙØ¯Ù Ø³Ø¹Ø± Ø§ÙØ¨Ø§Ø±Ø­ ÙÙ ÙÙØ³ Ø§ÙÙØµØ¯Ø±Ø ÙÙØ´ ÙØ®ÙÙÙ Ø±ÙÙ. ÙÙ ØªØ­Ø¨ Ø£ÙÙÙÙ Ø³Ø¹Ø± Ø§ÙÙÙØ§Ø±Ø¯Ù ÙÙÙÙ.';
      }
      const mmAns = await multiMarketPrice(q, chatId);
      if (mmAns) { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} console.log('[answer] multi-market price answered chat=' + chatId); return String(mmAns).slice(0, 2600); }
      const lpAns = await livePrice(q, chatId);
      if (lpAns) { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} console.log('[answer] live price answered chat=' + chatId); return String(lpAns).slice(0, 2600); }
      console.log('[answer] live price unavailable -> search chat=' + chatId);
    }
  } catch (e) { console.log('[answer] live price failed: ' + e.message); }
  // v226: Â«ØªÙØ±ÙØ± Ø¹Ù ...Â» -> Ø¨Ø­Ø« Ø¹ÙÙÙ ÙÙÙÙ PDF ÙÙ Ø§ÙØ´Ø§Øª
  try {
    if (!writingAsk && isResearchAsk(q)) {
      const rTopic = researchTopic(q) || String(q);
      console.log('[research] report asked chat=' + chatId + ' topic=' + rTopic.slice(0, 60));
      const rr = await researchReport(rTopic, chatId);
      if (!rr) { try { ctxSet(chatId, q); } catch (e) {} return 'Ø§ÙÙÙÙ ÙÙÙ âï¸'; }
      return String(rr).slice(0, 400);
    }
  } catch (e) { console.log('[research] path failed: ' + e.message); }
  let ans = '';
  // v212: Ø³Ø¤Ø§Ù Ø£Ø®Ø¨Ø§Ø± -> ÙØ³Ø§Ø± Ø§ÙØ£Ø®Ø¨Ø§Ø± Ø§ÙÙØ®ØµØµ (Ø¨ÙØ³ØªÙÙ Ø§ÙÙØµØ§Ø¯Ø± ÙÙØ±Ø¬ÙØ¹ÙØ§ ÙØ¹Ø§ÙØ§)
  try {
    if (!writingAsk && looksLikeNewsQ(q)) {
      const nr = await newsReply(q, chatId);
      if (nr) { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} console.log('[news] answered from the news path chat=' + chatId); return String(nr).slice(0, 2600); }
      console.log('[news] no results, falling through to general search');
    }
  } catch (e) { console.log('[news] path failed: ' + e.message); }
  try { if (needsWebSearch(q)) ans = await onChatSearchAnswer(chatId, q); } catch (e) { console.log('[answer] search failed: ' + e.message); }
  if (!ans) { try { ans = await onChatReply(chatId, q, false, followCtx); } catch (e) { console.log('[answer] reply failed: ' + e.message); } }
  if (ans) { try { ans = await presendPass(chatId, q, ans, async () => ans); } catch (e) { console.log('[answer] presend failed, keeping original: ' + e.message); } }
  if (!ans) { console.log('[answer] empty, fallback chat=' + chatId); return EMPTY_FALLBACK; }
  try { ctxSet(chatId, q); } catch (e) {}
  return String(ans).slice(0, 2600);
}
async function handleMessage(p) {
  const vk = String(p.type || '');
  const mk = mediaKind(p);
  if (!p.from || !p.id || blockedChat(p.from) || extraBlocked(p.from) || p.source === 'api') return;
  const plainTextEvent = (vk === 'chat' || vk === 'text' || vk === '') && typeof p.body === 'string' && !p.hasMedia && !p.media;
  if (!plainTextEvent && !(p.fromMe === true && OWN_IDS.has(p.from))) return;
  if (!plainTextEvent && p.fromMe === true && OWN_IDS.has(p.from)) {
    const stamp=Number(p.timestamp||0); const ts=stamp>1e12?stamp:stamp*1000;
    if (!ts || Date.now()-ts>STALE_MS || ts>Date.now()+60000 || !(await seen(p.id))) return;
    let result='';
    if (mk === 'image' && (await getSettings()).feat_ocr === '1') {
      const m=await fetchMediaBuffer(p,MAX_OCR_BYTES);
      if(m) result=await readRasterText(m.buf);
      if (result) result='ÙØµ ÙÙØ±ÙØ¡ ÙÙ Ø§ÙØµÙØ±Ø© ÙØ­ÙÙÙØ§ (ÙØ´ ÙØµÙ ÙÙÙØ´ÙØ¯Ø ÙÙÙÙÙ ØªÙÙÙ ÙÙÙ Ø£Ø®Ø·Ø§Ø¡):\n'+result;
      else result='ÙÙØ¯Ø±ØªØ´ Ø£ÙØ±Ø£ ÙØµ ÙØ§Ø¶Ø­. Ø¬Ø±ÙØ¨ ÙÙØ·Ø© Ø£ÙØ¶Ø­ Ø¨ØµÙØºØ© JPG Ø£Ù PNG Ø£ÙÙ ÙÙ 4 ÙÙØ¬Ø§.';
    } else if ((mk === 'voice' || mk === 'video') && !GEMINI_KEY) {
      result='ØªÙØ±ÙØº Ø§ÙØµÙØª ÙÙÙÙ Ø§ÙÙÙØ¯ÙÙ ÙØªÙÙÙÙÙ ÙØ¤ÙØªÙØ§.';
    } else if (mk === 'voice') {
      const t=await transcribeVoice(p); if(t) result='ÙØµ Ø§ÙÙÙÙØ³:\n'+t;
    } else if (mk === 'video') {
      const m=await fetchMediaBuffer(p); const t=m ? await visionOn(m.buf,m.type,'ÙØ®ÙØµ Ø§ÙÙÙØ¯ÙÙ ÙØ§ÙØªØ¨ Ø§ÙÙÙ ÙØ§Ø¶Ø­ Ø¨Ø³.') : null;
      if(t) result='ÙÙØ®Øµ Ø§ÙÙÙØ¯ÙÙ:\n'+t;
    } else if (mk === 'sticker') {
      const m=await fetchMediaBuffer(p);
      if (m) {
        const r=await saveSticker(m.buf, m.type, { source: 'self-chat' });
        result = r.added ? 'â Ø­ÙØ¸Øª Ø§ÙØ§Ø³ØªÙÙØ± (' + (r.kind === 'animated' ? 'ÙØªØ­Ø±Ù' : 'Ø«Ø§Ø¨Øª') + '). Ø¹ÙØ¯Ù ÙÙ Ø§ÙÙÙØªØ¨Ø© ' + (await stickerCount()) + ' Ø§Ø³ØªÙÙØ±.' : 'Ø§ÙØ§Ø³ØªÙÙØ± Ø¯Ù ÙØ­ÙÙØ¸ ÙØ¨Ù ÙØ¯ÙØ ÙØ´ ÙÙØ±Ø±Ù.';
      } else result='ÙÙØ¯Ø±ØªØ´ Ø£ÙØ²ÙÙ Ø§ÙØ§Ø³ØªÙÙØ± Ø¯Ù.';
    }
    if (!result && p.body) result = 'ÙØ­ØªÙÙ Ø§ÙÙØ±ÙÙ: ' + String(p.body).slice(0, 3500);
    if(result) await send(p.from, result.slice(0,3500));
    return;
  }
  const chatId = p.from, textRaw = (p.body || '').trim(), waId = p.id, fromMe = p.fromMe === true, source = p.source;
  const text = stripCallWord(textRaw);
  if (!chatId || !waId) return;
  // v210: Ø¨ÙØ³Ø¬ÙÙ Ø§ÙÙØ§Ø±Ø¯ ÙÙ audit_log ÙØ¨Ù Ø£Ù ÙØ¹Ø§ÙØ¬Ø© â Ø¹Ø´Ø§Ù Ø£Ù Ø±Ø³Ø§ÙØ© ÙØ§ØªØ±Ø¯Ù Ø¹ÙÙÙØ§ (Ø§ÙØªØ·Ø¨ÙÙ ÙÙÙ) ØªØªÙÙØ· Ø£ÙÙ ÙØ§ ÙØ±Ø¬Ø¹
  if (!fromMe && text && !String(chatId).endsWith('@g.us')) await audit(chatId, String(text).slice(0, 3000), 'inbound', 'inbound received').catch(() => {});
  if (!fromMe && blockedChat(chatId)) { console.log('[blocked] inbound from blocklisted number ignored: ' + chatId); return; }
  if (!(await seen(waId))) return;
  if (chatId.endsWith('@g.us')) { await handleGroupMessage(p, chatId, text, fromMe).catch((e) => console.error('[group]', e.message)); return; }
  if (!fromMe && !OWN_IDS.has(chatId)) {
    const CS = await getSettings();
    if (CS.call_only === '1') {
      const nT = norm(text);
      const words = String(CS.call_words || '').split(/[,\s]+/).filter((w) => w.length > 2).map((w) => norm(w));
      const called = words.some((w) => nT.includes(w)) || /ÙÙØ³Ø±/.test(nT);
      if (!called) { console.log('[call] silent (no call word) chat=' + chatId); return; }
      console.log('[call] called in chat=' + chatId);
    }
  }
  const pushName = p.pushName || (p._data && (p._data.pushName || p._data.notify)) || '';
  if (!fromMe && pushName && !chatId.endsWith('@broadcast') && !chatId.endsWith('@newsletter')) await learnContact(chatId, pushName).catch(() => {});
  if (!fromMe) await notePerson(chatId, pushName).catch(() => {});
  const isSelf = fromMe && OWN_IDS.has(chatId) && plainTextEvent;

  if (fromMe && !isSelf && OWN_IDS.has(chatId)) {
    if (text) await cmdSay(chatId, 'ÙØ­ØªÙÙ Ø§ÙÙØ±ÙÙ: ' + text.slice(0, 3500));
    return;
  }
  if (fromMe && !isSelf) {
    {
      const nT0 = norm(text || '');
      const CS0 = await getSettings();
      const words0 = String(CS0.call_words || '').split(/[,\s]+/).filter((w) => w.length > 2).map((w) => norm(w));
      const called0 = !!text && words0.some((w) => nT0.includes(w));
      const dsm = isDismiss(text);
      const smn = !dsm && isSummon(text);
      if (text) await audit(chatId, text, 'from_me', 'his own message in this chat').catch(() => {});
      if (dsm) {
        await setChatSwitch(chatId, false).catch(() => {});
        await sendInChat(chatId, 'ØªÙØ§ÙØ ÙÙÙØª ÙÙØ§. ÙØ§Ø¯ÙÙÙ Ø¨ÙÂ«ÙÙØ«Â» ÙÙØ§ ØªØ­ØªØ§Ø¬ÙÙ.');
        await audit(chatId, text.slice(0, 120), 'switch_off', 'dismiss word with the name').catch(() => {});
        console.log('[switch] off in ' + chatId);
      } else {
        if (smn) {
          await setChatSwitch(chatId, true).catch(() => {});
          await audit(chatId, text.slice(0, 120), 'switch_on', 'summon word').catch(() => {});
          console.log('[switch] on in ' + chatId);
        }
        const afterName = String(stripCallWord(text) || '').trim();
        if (smn && !afterName) {
          await sendInChat(chatId, 'Ø£ÙØ§ ÙØ¹Ø§Ù ÙÙØ§. Ø§Ø³Ø£Ù ÙØ£ÙØ§ Ø£Ø±Ø¯.');
        } else if (await isChatOn(chatId)) {
          try {
            let q0 = afterName;
            if (isVagueAsk(q0)) {
              await sendInChat(chatId, vagueAskReply(q0));
              await audit(chatId, q0.slice(0, 200), 'vague_ask', 'asked for the subject only').catch(() => {});
            } else {
              const rem0 = parseReminder(q0);
              if (rem0) {
                try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, rem0.what, new Date(Date.now() + rem0.ms)]); } catch (e) { console.log('[remind] save failed: ' + e.message); }
                await sendInChat(chatId, rem0.ack || 'ØªÙØ§ÙØ ÙÙÙÙØ±Ù.');
                await audit(chatId, q0.slice(0, 120), 'reminder', 'created Â«' + rem0.what + 'Â» in ' + Math.round(rem0.ms / 60000) + ' min').catch(() => {});
                console.log('[remind] created from on-chat chat=' + chatId + ' in ' + Math.round(rem0.ms / 60000) + 'min');
                return;
              }
              const cPrev = ctxGet(chatId);
              if (cPrev && cPrev.subject && isClarification(q0)) { q0 = applyClarification(cPrev.subject, q0); console.log('[ctx] clarification merged: ' + q0.slice(0, 90)); }
              let ans0 = '';
              if (isBareNudge(q0)) ans0 = NUDGE_REPLY;
              if (!ans0) ans0 = await withStartLine(chatId, async () => { let r0 = ''; if (needsWebSearch(q0)) r0 = await onChatSearchAnswer(chatId, q0); if (!r0) r0 = await onChatReply(chatId, q0, false); return r0; });
              if (ans0) { await sendInChat(chatId, String(ans0).slice(0, 2600)); ctxSet(chatId, q0); console.log('[switch] answered him in on-chat ' + chatId); } else { await sendInChat(chatId, EMPTY_FALLBACK, { guard: true }); console.log('[empty] fallback sent chat=' + chatId); }
            }
          } catch (e) { console.log('[switch] reply failed: ' + e.message); }
        }
      }
    }
    const quietGap = Date.now() - activityAt;
    const lastSentE = sentRecent.get(chatId);
    if (lastSentE && lastSentE.text === text && Date.now() - lastSentE.ts < 120000) { console.log('[skip] echo of our own send, not his activity: ' + chatId); return; }
    activityAt = Date.now();
    await markMe(chatId).catch(() => {});
    if (quietGap > WINDOW_MS && (await getSetting('mode', 'collect')) === 'collect') {
      try {
        const dg = await digest();
        if (!/^ÙÙÙØ´ Ø±Ø³Ø§ÙÙ Ø¬Ø¯ÙØ¯Ø©/.test(dg)) await send(selfChatId(), dg);
        console.log('[collect] digest sent on his return (' + Math.round(quietGap / 60000) + 'm quiet)');
      } catch (e) { console.log('[collect] digest error: ' + e.message); }
    }
    console.log('[skip] fromMe in non-self chat: ' + chatId + ' (activity noted)');
    return;
  }
  if (source === 'api') return;

  const tsRaw = Number(p.timestamp || 0);
  const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
  const ageMs = tsMs ? Date.now() - tsMs : 0;
  if (ageMs > STALE_MS) {
    if (text) await pool.query("insert into messages (chat_id, role, content) values ($1,'stale',$2)", [chatId, text]);
    console.log('[skip] stale message age=' + Math.round(ageMs / 1000) + 's chat=' + chatId + ' limit=' + Math.round(STALE_MS / 1000) + 's');
    return;
  }

  if (isSelf) {
    if (!text) return;
    activityAt = Date.now();
    const lastSent = sentRecent.get(chatId);
    if (lastSent && lastSent.text === text && Date.now() - lastSent.ts < 120000) {
      console.log('[skip] echo of our own message');
      return;
    }
    if (ACK.some((a) => text.startsWith(a))) return;
    const mw = masterWord(text);
    if (mw) {
      const st = await applyMaster(mw === 'on');
      await cmdSay(chatId, mw === 'on'
        ? 'â Ø´ØºÙØª ÙÙ Ø­Ø§Ø¬Ø©.\n\nâ¢ Ø§ÙØ±Ø¯ Ø§ÙØªÙÙØ§Ø¦Ù: Ø´ØºØ§Ù\nâ¢ Ø§ÙØºØ·Ø§ ÙÙØºØ±Ø¨Ø§Ø¡: Ø´ØºØ§Ù Ø¨Ø§ÙÙØµ Ø§ÙÙØ­ÙÙØ¸ Ø¨Ø³\nâ¢ Ø§ÙØ¥Ø´Ø¹Ø§Ø± ÙÙØ§: ÙØ¨Ù Ø£Ù Ø±Ø¯\nâ¢ Ø§ÙÙØ¬ÙÙØ¹Ø§Øª: ÙÙÙÙÙØ© ÙØ­Ø¯ ÙØ§ ØªÙØ¹ÙÙ ÙØ¬ÙÙØ¹Ø© Ø¨ÙÙØ³ÙØ§\nâ¢ Ø§ÙØ¥Ø±Ø³Ø§Ù ÙØ±ÙÙ ÙØ¹ÙÙ ÙÙ ÙÙØª ÙØ¹ÙÙ: ÙØ³Ù ÙØ­ØªØ§Ø¬ ÙÙØ§ÙÙØªÙ ÙÙ ÙØ±Ø© (Â«Ø£ÙÙÙÂ»)\n\nØªÙÙÙÙØ§ Ø¨ÙÂ«ÙÙÙÂ».'
        : 'â ÙÙÙØª ÙÙ Ø­Ø§Ø¬Ø©.\n\nØµÙØ± Ø¥Ø±Ø³Ø§Ù ÙØ£Ù Ø­Ø¯Ø ÙÙÙØ´ Ø±Ø¯ ØªÙÙØ§Ø¦ÙØ ÙÙÙÙØ´ ØºØ·Ø§. Ø´Ø§ØªÙ Ø§ÙØª Ø´ØºØ§Ù Ø¹Ø§Ø¯Ù. ØªØ±Ø¬Ø¹ÙØ§ Ø¨ÙÂ«Ø´ØºÙÂ».');
      return;
    }
    const rep0 = await returnReport(false);
    if (rep0) { await cmdSay(chatId, rep0); }

    const gcmd = parseGrantCommand(text);
    if (gcmd) {
      const gr = await grantCommand(gcmd, chatId, false);
      if (gr && gr.text) { await cmdSay(chatId, gr.text); return; }
    }
    const factsReply = await factsCommand(text);
    if (factsReply) { await cmdSay(chatId, factsReply); return; }
    const pend = await getPending(chatId);
    if (pend) {
      const n = norm(text);
      if (pend.stage === 'groupchoose' && /^[\d\s]+$/.test(text.trim())) {
        const cands = pend.candidates || [];
        const idx = Number(digitsOf(text));
        if (idx >= 1 && idx <= cands.length) {
          const g = cands[idx - 1];
          await pool.query('update wa_groups set opted_in=1, updated_at=now() where group_id=$1', [g.wa_id]);
          await clearPending(chatId);
          await cmdSay(chatId, 'ØªÙØ§ÙØ ÙØ±Ø¯ ÙÙ ÙØ¬ÙÙØ¹Ø© Â«' + g.name + 'Â».');
          console.log('[group] opted in via choose: ' + g.wa_id);
          return;
        }
        await cmdSay(chatId, 'Ø§Ø®ØªØ§Ø± Ø±ÙÙ ÙÙ 1 ÙÙ' + cands.length + '.');
        return;
      }
      if (pend.stage !== 'groupchoose' && YES_WORDS.includes(n)) { await cmdSay(chatId, await confirmSend(chatId)); return; }
      if (pend.stage !== 'groupchoose' && NO_WORDS.includes(n)) { await clearPending(chatId); await cmdSay(chatId, 'ÙØºÙØª Ø§ÙØ¥Ø±Ø³Ø§Ù.'); return; }
      if (pend.stage === 'choose' && /^[\d\s]+$/.test(text.trim())) {
        const r = await chooseCandidate(chatId, text);
        if (r) { await cmdSay(chatId, r); return; }
      }
    }
    // ÙÙØ§ÙÙØ©/Ø±ÙØ¶ Ø¹ÙÙ Ø§Ø³ØªØ¦Ø°Ø§Ù Ø§ÙØ¨Ø­Ø«
    {
      const st = await searchTurn(chatId, text, { notify: true });
      if (st.state === 'searched') { await cmdSay(chatId, st.body || CANNOT_ANSWER); return; }
      if (st.state === 'declined') { await cmdSay(chatId, st.body); return; }
    }
    if (/^(Ø´ÙÙ Ø§ÙÙÙÙ|Ø§ÙØºØ§Ø¡ Ø§ÙÙÙÙ|Ø¥ÙØºØ§Ø¡ Ø§ÙÙÙÙ|Ø´ØºÙ ØªØ§ÙÙ)$/.test(norm(text))) {
      watchdogTripped = null;
      await setSetting('watchdog', '');
      await setSetting('paused', '0');
      await cmdSay(chatId, 'Ø´ÙØª Ø§ÙÙÙÙ. Ø±Ø¬Ø¹Øª Ø´ØºØ§Ù.');
      return;
    }
    // ÙØ¶Ø¹ ÙÙØ±Ù: Ø£ÙØ§ÙØ± Ø§ÙØªÙØ¹ÙÙ/Ø§ÙØ¥ÙØºØ§Ø¡
    const nInst = norm(text).trim();
    const instOn = /^(?:Ø´ØºÙ|ÙØ¹ÙÙ|ÙØ¹Ù)\s*(?:Ø§ÙØ¢Ù|Ø§ÙØ§Ù|Ø­Ø§ÙØ§|Ø­Ø§ÙØ§Ù|Ø¨Ø³Ø±Ø¹Ø©|ÙÙØ±Ø§|ÙÙØ±Ø§Ù|Ø¯ÙÙÙØªÙ)$/.test(nInst);
    const instOff = /^(?:Ø±Ø¬Ø¹ Ø§ÙØ§ÙØªØ¸Ø§Ø±|Ø´ØºÙ Ø¹Ø§Ø¯Ù|Ø§ÙØºØ§Ø¡ Ø§ÙÙØ¶Ø¹ Ø§ÙÙÙØ±Ù|Ø¥ÙØºØ§Ø¡ Ø§ÙÙØ¶Ø¹ Ø§ÙÙÙØ±Ù|ÙÙÙ Ø§ÙÙØ¶Ø¹ Ø§ÙÙÙØ±Ù|Ø´ØºÙ Ø¨Ø§ÙØ±Ø§Ø­Ø©)$/.test(nInst);
    if (instOn || instOff) {
      const val = instOn ? '1' : '0';
      await setSetting('instant', val);
      await audit(chatId, String(text).slice(0, 80), 'instant_mode', 'instant=' + val).catch(() => {});
      await cmdSay(chatId, instOn ? 'ØªÙØ§ÙØ Ø§ÙÙØ¶Ø¹ Ø§ÙÙÙØ±Ù Ø´ØºØ§Ù: Ø£Ù Ø±Ø³Ø§ÙØ© Ø¨ØªØªÙÙØ° Ø¹ÙÙ Ø·ÙÙ ÙÙ ØºÙØ± Ø§ÙØªØ¸Ø§Ø±.' : 'Ø±Ø¬Ø¹ÙØ§ ÙÙÙØ¶Ø¹ Ø§ÙØ¹Ø§Ø¯Ù: Ø§ÙØºØ±Ø¨Ø§Ø¡ Ø¨ÙØ³ØªÙÙØ§ Ù¨ Ø¯ÙØ§ÙÙØ ÙØ±Ø³Ø§ÙÙÙ Ø¨ØªØªÙÙØ° ÙÙØ±Ø§Ù.');
      console.log('[instant] mode=' + val);
      return;
    }
    // v144: Ø£Ø³Ø¦ÙØ© Ø¹Ù Ø±Ø³Ø§ÙÙÙ ÙÙØ§Ø³Ù Ø¨ØªØªØ¬Ø§ÙØ¨ ÙÙ Ø§ÙØ³Ø¬Ù Ø§ÙÙØ­ÙÙ â ÙØ´ Ø¨Ø­Ø«
    if (isInboxQ(text)) { await cmdSay(chatId, await inboxReply()); return; }
    if ((await getSetting('mode', 'collect')) === 'collect') {
      const nd = norm(text);
      if (/^(ÙÙØ®Øµ|Ø§ÙÙÙØ®Øµ|ÙÙØ®Øµ Ø§ÙØ±Ø³Ø§ÙÙ|Ø§ÙÙ Ø§ÙÙÙ ÙØ§Øª|Ø¥ÙÙ Ø§ÙÙÙ ÙØ§Øª|ÙÙÙ ÙØªØ¨|Ø§ÙÙÙ ÙØ§Øª)$/.test(nd)) {
        await cmdSay(chatId, await digest());
        return;
      }
    }
    if ((await getSetting('group_confirm', '0')) === '1') {
      const n0 = norm(text);
      if (YES_WORDS.includes(n0)) {
        await setSetting('group_confirm', '0');
        await setSetting('group_cover_all', '1');
        const n = (await allGroups()).length;
        await cmdSay(chatId, 'ØªÙØ§ÙØ Ø´ØºÙØª Ø§ÙØ±Ø¯ ÙÙ ÙÙ Ø§ÙÙØ¬ÙÙØ¹Ø§Øª (' + n + ' ÙØ¬ÙÙØ¹Ø©). ÙÙ Ø¹Ø§ÙØ² ØªÙÙÙÙ: Â«Ø§ÙÙÙ Ø§ÙÙØ¬ÙÙØ¹Ø§ØªÂ».');
        console.log('[group] cover_all on, ' + n + ' groups');
        return;
      }
      if (NO_WORDS.includes(n0)) {
        await setSetting('group_confirm', '0');
        await cmdSay(chatId, 'ØªÙØ§ÙØ Ø³ÙØ¨ØªÙØ§ Ø²Ù ÙØ§ ÙÙ. Ø§ÙÙØ¬ÙÙØ¹Ø§Øª ÙØ´ Ø´ØºØ§ÙØ©.');
        return;
      }
    }
    const cmd = parseCommand(text);
    if (cmd) {
      const reply = await rulesCommand(cmd, chatId);
      await cmdSay(chatId, reply);
      console.log('[self] command ' + cmd.kind + ' handled');
      return;
    }
    const pd = await pendingDraft(chatId);
    if (pd) {
      const n2 = norm(text);
      if (YES_WORDS.includes(n2)) {
        const ok = await send(pd.chat_id, pd.draft_text, { approved: true });
        await pool.query("update drafts set status=$2 where id=$1", [pd.id, ok ? 'sent' : 'blocked']);
        if (ok) await pool.query('insert into cover_sent (chat_id, sent_at) values ($1, now()) on conflict (chat_id) do update set sent_at=now()', [pd.chat_id]);
        await cmdSay(chatId, ok ? 'ØªÙØ§ÙØ Ø¨Ø¹ØªÙÙ.' : 'ÙÙØ¯Ø±ØªØ´ Ø£Ø¨Ø¹ØªÙ.');
        return;
      }
      if (NO_WORDS.includes(n2)) {
        await pool.query("update drafts set status='rejected' where id=$1", [pd.id]);
        await cmdSay(chatId, 'ØªÙØ§ÙØ ÙØ´ ÙØ¨Ø¹ØªÙ.');
        return;
      }
      if (text.trim().length > 2) {
        await pool.query("update drafts set draft_text=$2 where id=$1", [pd.id, text.trim()]);
        await cmdSay(chatId, 'ÙØ¨Ø¹Øª Ø§ÙÙØµ Ø¯Ù:\nÂ«' + text.trim() + 'Â»\n\nØ£ÙÙÙØ');
        return;
      }
    }
    // v213: ÙÙØ§ÙÙØ© Ø¹ÙÙ Ø§Ø³ØªØ¦Ø°Ø§Ù Ø¨Ø­Ø« ÙØ¹ÙÙÙ â Ø¨ÙÙÙØ°ÙØ§ ÙÙØ§ ÙØ¨Ù Ø£Ù ÙØ³Ø§Ø± ØªØ§ÙÙ
    try {
      const ps0 = await getPendingSearch(chatId);
      if (ps0) {
        const n0 = norm(text);
        const w0 = n0.split(' ').filter(Boolean);
        const yes0 = SEARCH_YES.includes(n0) || (w0.length > 1 && w0.length <= 3 && w0.every((w) => SEARCH_YES.includes(w) || YES_WORDS.includes(w)));
        if (yes0) {
          const st0 = await searchTurn(chatId, text, { notify: true });
          if (st0.state === 'searched') { console.log('[search] approved early chat=' + chatId); await cmdSay(chatId, st0.body || CANNOT_ANSWER); return; }
        }
      }
    } catch (e) { console.log('[search] early approval failed: ' + e.message); }
    const cls = await classifyIntent(text);
    console.log('[self] intent=' + cls.intent + ' conf=' + cls.confidence + ' via=' + cls.via);
    if (cls.intent !== 'chat' && cls.confidence >= 0.7) {
      const map = { start: 'busy_on', stop: 'busy_off', status: 'status', group_on: 'group_on', group_off: 'group_off', group_list: 'group_list' };
      const reply = await rulesCommand({ kind: map[cls.intent] || 'status', arg: cls.arg }, chatId);
      await cmdSay(chatId, reply);
      console.log('[self] intent handled: ' + cls.intent);
      return;
    }
    if (cls.intent !== 'chat') {
      await cmdSay(chatId, 'ÙØ´ ÙØªØ£ÙØ¯ Ø¥ÙÙ ÙØµØ¯Ù Ø£Ø´ØºÙÙ Ø§ÙØ±Ø¯ Ø¹ÙÙ ÙÙØ§ ÙØ£. ÙÙ Ø£ÙÙÙ Ø§ÙØªØ¨ Â«Ø´ØºÙ Ø§ÙØ®Ø¯ÙØ©Â»Ø ÙÙÙ ÙØµØ¯Ù ØªØ¨Ø·ÙÙÙ Ø§ÙØªØ¨ Â«Ø§ÙÙÙ Ø§ÙØ®Ø¯ÙØ©Â».');
      return;
    }
    if (!SELF_CHAT_ONLY) {
      const reply = await rulesCommandLegacy(text);
      await cmdSay(chatId, reply);
      return;
    }
    // v199: Ø§ÙØªØ°ÙÙØ± ÙÙ Ø´Ø§Øª ÙÙØ³Ù â ÙØ¨Ù ÙØ¯Ù ÙØ§Ù Ø¨ÙØ±ÙØ­ ÙÙÙÙØ¯ÙÙ ÙÙÙÙØ´ ØµÙ Ø¨ÙØªØ³Ø¬Ù
    const remSelf = parseReminder(text);
    if (remSelf) {
      try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, remSelf.what, new Date(Date.now() + remSelf.ms)]); } catch (e) { console.log('[remind] save failed: ' + e.message); }
      const ackSelf = reminderAck(remSelf);
      await cmdSay(chatId, ackSelf);
      await audit(chatId, String(text).slice(0, 120), 'reminder', 'created Â«' + remSelf.what + 'Â» in ' + Math.round(remSelf.ms / 60000) + ' min (self chat)').catch(() => {});
      console.log('[remind] created from self chat ' + chatId + ' in ' + Math.round(remSelf.ms / 60000) + 'min');
      return;
    }
    // v145: ØªØµÙÙÙ Ø§ÙÙØ³Ø§Ø± ÙØ¨Ù Ø£Ù Ø±Ø¯ â Ø¨ÙØ§ÙØ§ØªÙ Ø£Ù Ø³ÙØ§Ù Ø£Ù ÙØ¹ÙÙÙØ© Ø®Ø§Ø±Ø¬ÙØ© Ø³Ø±ÙØ¹Ø© Ø£Ù Ø¨Ø­Ø« Ø¨Ø¥Ø°Ù
    const route = await routeQuestion(text);
    console.log('[route] ' + route + ' | ' + String(text).slice(0, 60));
    if (route === 'context') { await cmdSay(chatId, await contextReply(chatId, text)); return; }
    // v201: ÙÙ Ø­Ø§Ø¬Ø© ÙØ´ Ø³ÙØ§Ù Ø¨ØªÙØ´Ù ÙÙ ÙÙØ§Ù Ø§ÙÙØ±Ø§Ø± Ø§ÙÙØ§Ø­Ø¯ â Ø§ÙØ¨Ø­Ø« ÙØ§ÙØ³Ø¹Ø± ÙØ§ÙØªÙØ¶ÙØ­ ÙØ§ÙØ¬Ø§Ø±Ø¯Ø§Øª
    const ansSelf = await ownerAnswer(chatId, text);
    await cmdSay(chatId, ansSelf || EMPTY_FALLBACK, ansSelf ? undefined : { guard: true });
    return;
  }

  // Ø±Ø³Ø§ÙØ© Ø¯Ø§Ø®ÙØ© ÙÙ Ø­Ø¯ ØªØ§ÙÙ (ÙØ´ ÙÙØ ÙØ´ Ø¬Ø±ÙØ¨Ø ÙØ´ ÙÙØ§Ø©)
  if (OWN_IDS.has(chatId)) return;
  if (chatId.endsWith('@broadcast') || chatId.endsWith('@newsletter')) return;
  const kind = String(p.type || '');
  const isMedia = !text && ['image', 'video', 'ptt', 'audio', 'document', 'sticker', 'location', 'vcard'].includes(kind);
  if (!text && !isMedia) return;
  if (ALLOW_CHATS.length && !ALLOW_CHATS.includes(chatId)) { console.log('[skip] chat not in allow list: ' + chatId); return; }
  if (text) await audit(chatId, text, 'incoming', 'from ' + (pushName || 'unknown')).catch(() => {});
  if (await isChatOn(chatId)) {
    if (text) {
      try {
        let qC = String(text || '').trim();
        if (isVagueAsk(qC)) {
          await sendInChat(chatId, vagueAskReply(qC));
          await audit(chatId, qC.slice(0, 200), 'vague_ask', 'asked for the subject only').catch(() => {});
        } else {
          const remC = parseReminder(qC);
          if (remC) {
            try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, remC.what, new Date(Date.now() + remC.ms)]); } catch (e) { console.log('[remind] save failed: ' + e.message); }
            await sendInChat(chatId, remC.ack || 'ØªÙØ§ÙØ ÙÙÙÙØ±Ù.');
            await audit(chatId, qC.slice(0, 120), 'reminder', 'created Â«' + remC.what + 'Â» in ' + Math.round(remC.ms / 60000) + ' min').catch(() => {});
            console.log('[remind] created from on-chat chat=' + chatId + ' in ' + Math.round(remC.ms / 60000) + 'min');
            return;
          }
          const cPrevC = ctxGet(chatId);
          if (cPrevC && cPrevC.subject && isClarification(qC)) { qC = applyClarification(cPrevC.subject, qC); console.log('[ctx] clarification merged: ' + qC.slice(0, 90)); }
          let ansC = '';
          if (isBareNudge(qC)) ansC = NUDGE_REPLY;
          if (!ansC) ansC = await withStartLine(chatId, async () => { let rC = ''; if (needsWebSearch(qC)) rC = await onChatSearchAnswer(chatId, qC); if (!rC) rC = await onChatReply(chatId, qC, false); return rC; });
          if (ansC) { await sendInChat(chatId, String(ansC).slice(0, 2600)); ctxSet(chatId, qC); console.log('[switch] answered in on-chat ' + chatId); } else { await sendInChat(chatId, EMPTY_FALLBACK, { guard: true }); console.log('[empty] fallback sent chat=' + chatId); }
        }
        await audit(chatId, text.slice(0, 200), 'chat_on_reply', 'chat switch is on').catch(() => {});
      } catch (e) { console.log('[switch] on-chat reply failed: ' + e.message); }
    }
    return;
  }
  if ((await autoOn()) || (await coverOn()) || (await collectModeOn())) {
    if (text) await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [chatId, 'user', text]);
    if (text && !fromMe) { try { await reactTo(chatId, waId, reactEmojiFor(text)); } catch (e) { console.log('[react] skipped: ' + e.message); } }
    queueIncoming(chatId, text, kind, pushName);
    return;
  }
  console.log('[skip] busy mode off, not replying to ' + chatId);
  if (SELF_CHAT_ONLY) { console.log('[skip] self-chat-only mode, ignoring chat: ' + chatId); return; }
  await schedule(chatId, text);
}

// ÙÙØ§ØªÙØ­ Ø§ÙØ¥Ø±Ø³Ø§Ù ÙÙ Ø§ÙÙØ³Ø§Ø±Ø§Øª Ø§ÙØ¥Ø¯Ø§Ø±ÙØ©: ÙÙÙÙÙØ© Ø§ÙØªØ±Ø§Ø¶ÙÙØ§. ÙØ§Ø²Ù admin_send=1 ÙÙ Ø§ÙØ¥Ø¹Ø¯Ø§Ø¯Ø§Øª.
async function adminSendOn() { try { return (await getSetting('admin_send', '0')) === '1'; } catch (e) { return false; } }
async function wahaJson(path) {
  const r = await fetch(WAHA + path, { headers: { 'X-Api-Key': WAHA_KEY } });
  const t = await r.text();
  try { return { status: r.status, body: JSON.parse(t) }; } catch (e) { return { status: r.status, body: t.slice(0, 300) }; }
}
async function qrImage() {
  const tries = [
    WAHA + '/api/' + SESSION + '/auth/qr?format=image',
    WAHA + '/api/screenshot?session=' + SESSION,
  ];
  for (const u of tries) {
    try {
      const r = await fetch(u, { redirect:'error', signal:AbortSignal.timeout(12000), headers: { 'X-Api-Key': WAHA_KEY } });
      const ct = r.headers.get('content-type') || '';
      if (r.ok && ct.indexOf('image/') === 0) return { ct, buf: Buffer.from(await r.arrayBuffer()) };
      console.log('[qr] ' + u.split('/api/')[1] + ' -> ' + r.status + ' ' + ct);
    } catch (e) { console.log('[qr] ' + e.message); }
  }
  return null;
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function adminPage() {
  const K = ADMIN_TOKEN ? '?k=' + encodeURIComponent(ADMIN_TOKEN) : '';
  const paused = (await getSetting('paused', '0')) === '1';
  let wa = 'ÙØ´ ÙØ¹Ø±ÙÙ';
  try { const s = await wahaJson('/api/sessions/' + SESSION); wa = (s.body && (s.body.status || s.body.name)) || JSON.stringify(s.body).slice(0, 80); } catch (e) { wa = 'ÙØ´ Ø±Ø§Ø¯'; }
  const rs = await rulesList();
  const styleRows = (await pool.query('select id, chat_id, kind, value from style_rules order by id desc limit 40')).rows;
  const conv = (await pool.query('select chat_id, max(created_at) as last, count(*) as n from messages group by chat_id order by last desc limit 15')).rows;
  const recent = (await pool.query('select chat_id, role, content, created_at from messages order by id desc limit 40')).rows;
  return `<!doctype html><html dir="rtl"><meta charset="utf-8"><title>Ø§ÙÙØ³Ø§Ø¹Ø¯</title>
<body style="font-family:system-ui;max-width:900px;margin:20px auto">
<h2>Ø§ÙÙØ³Ø§Ø¹Ø¯ â ÙÙØ­Ø© Ø¨Ø³ÙØ·Ø©</h2>
<p>Ø§ÙØ­Ø§ÙØ©: <b>${paused ? 'ÙØªÙÙÙ ÙØ¤ÙØªÙØ§' : 'Ø´ØºÙØ§Ù'}</b> â ÙØ§ØªØ³Ø§Ø¨: <b>${esc(wa)}</b></p>
<p><a href="/qr${K}">ØµÙØ­Ø© Ø±Ø¨Ø· Ø§ÙØ¬ÙØ§Ø² (QR)</a></p>
<form method="post" action="/admin/pause${K}"><button type="submit">${paused ? 'Ø´ØºÙÙ Ø§ÙØ±Ø¯ÙØ¯' : 'ÙÙÙÙ Ø§ÙØ±Ø¯ÙØ¯'}</button></form>
<form method="post" action="/admin/clear-rules${K}" style="margin-top:8px"><button type="submit">Ø§ÙØ³Ø­ ÙÙ Ø§ÙÙÙØ§Ø¹Ø¯</button></form>
<h3>Ø§ÙÙÙØ§Ø¹Ø¯ (${rs.length})</h3><ul>${rs.map((r) => '<li>' + esc(r) + '</li>').join('') || '<li>ÙÙÙØ´</li>'}</ul>
<h3>ÙÙØ§Ø¹Ø¯ Ø§ÙØ£Ø³ÙÙØ¨ (${styleRows.length})</h3><ul>${styleRows.map((r) => '<li>' + esc(r.chat_id) + ' â ' + esc(r.kind) + ' = ' + esc(r.value) + ' <a href="/admin/style/del' + K + '&chat=' + encodeURIComponent(r.chat_id) + '&id=' + r.id + '">ÙØ³Ø­</a></li>').join('') || '<li>ÙÙÙØ´</li>'}</ul>
<h3>Ø¢Ø®Ø± Ø§ÙÙØ­Ø§Ø¯Ø«Ø§Øª (${conv.length})</h3><ul>${conv.map((c) => '<li>' + esc(c.chat_id) + ' â ' + c.n + ' Ø±Ø³Ø§ÙØ© â ' + esc(c.last) + '</li>').join('') || '<li>ÙÙÙØ´</li>'}</ul>
<h3>Ø¢Ø®Ø± Ø§ÙØ±Ø³Ø§Ø¦Ù</h3><table border="1" cellpadding="4" style="width:100%;border-collapse:collapse">
${recent.map((m) => '<tr><td style="white-space:nowrap">' + esc(m.created_at) + '</td><td style="white-space:nowrap">' + esc(m.chat_id) + '</td><td>' + (m.role === 'assistant' ? 'Ø§ÙÙØ³Ø§Ø¹Ø¯' : (m.role === 'stale' ? 'ÙØ¯ÙÙØ© (ÙØªØ®Ø·ÙØ©)' : 'Ø§ÙØ´Ø®Øµ')) + '</td><td>' + esc(m.content) + '</td></tr>').join('')}
</table></body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'ok', build: BUILD }));
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const locked = new Set(['/admin/session-store','/qr','/qr.png','/admin','/admin/request-code','/admin/ping','/admin/voicein','/admin/stems','/admin/ocr','/admin/link','/admin/sticker','/admin/sendfile']);
    if (url.pathname === '/' || locked.has(url.pathname)) { res.writeHead(404); return res.end('not found'); }
    const K = '';
    const supplied = String(req.headers.authorization || '');
    const want = 'Bearer ' + ADMIN_TOKEN;
    const machine = !!ADMIN_TOKEN && supplied.length === want.length && crypto.timingSafeEqual(Buffer.from(supplied.padEnd(want.length), 'utf16le'), Buffer.from(want, 'utf16le'));
    const panelWrite = req.method === 'POST' && (url.pathname === '/admin/settings' || url.pathname === '/admin/block');
    const panelOwner = panelWrite && req.headers.origin === PANEL_ORIGIN && await panelAuthed(req, url) === 'cookie';
    const ok = machine || panelOwner;
    if (req.method === 'GET' && url.pathname === '/qr.png') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const img = await qrImage();
      if (!img) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('QR not available yet'); }
      res.writeHead(200, { 'Content-Type': img.ct, 'Cache-Control': 'no-store' });
      return res.end(img.buf);
    }
    if (req.method === 'GET' && url.pathname === '/qr') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><html dir="rtl"><meta charset="utf-8"><meta http-equiv="refresh" content="5"><body style="font-family:system-ui;text-align:center"><h3>Ø§ÙØ³Ø­ Ø§ÙÙÙØ¯ ÙÙ ÙØ§ØªØ³Ø§Ø¨</h3><p>Ø§ÙØ¥Ø¹Ø¯Ø§Ø¯Ø§Øª â Ø§ÙØ£Ø¬ÙØ²Ø© Ø§ÙÙØ±ØªØ¨Ø·Ø© â Ø±Ø¨Ø· Ø¬ÙØ§Ø²</p><img src="/qr.png' + K + '&t=' + Date.now() + '" style="width:320px;height:320px"></body></html>');
    }
    if (req.method === 'GET' && url.pathname === '/status') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const s = await wahaJson('/api/sessions/' + SESSION);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ app: 'ok', build: BUILD, search_provider: SEARCH_PROVIDER, tavily_key: !!TAVILY_KEY, own_ids: [...OWN_IDS], waha_status_code: s.status, waha: s.body }));
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/admin')) {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const html = await adminPage();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }
    if (url.pathname === '/admin/master') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const state = String(url.searchParams.get('state') || '');
      const dry = url.searchParams.get('dry') === '1';
      const now = await masterState();
      if (state !== 'on' && state !== 'off') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ state: now.master === '1' ? 'on' : 'off', now, instant: await getSetting('instant', '0') }));
      }
      if (dry) {
        const would = state === 'on'
          ? { master: '1', cover: '1', autoreply: '1', mode: 'canned', kill: '0' }
          : { master: '0', cover: '0', autoreply: '0', mode: 'collect', kill: '1', pending_cleared: pendingChats.size };
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ dry: true, requested: state, now, would }));
      }
      const after = await applyMaster(state === 'on');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ applied: state, now: after }));
    }
    if (url.pathname === '/admin/report') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const dry = url.searchParams.get('dry') === '1';
      if (url.searchParams.get('demo') === '1') {
        const now = Date.now();
        const demoRows = [
          { chat_id: '201012345678@c.us', chat_name: 'Ø£Ø­ÙØ¯', incoming: 'ÙÙÙÙ ÙØªÙØ§Ø¨Ù Ø¨ÙØ±Ø© Ø§ÙØ³Ø§Ø¹Ø© 6Ø', at: new Date(now - 8 * 60000).toISOString() },
          { chat_id: '201012345678@c.us', chat_name: 'Ø£Ø­ÙØ¯', incoming: 'ÙÙØ§Ø¶Ù ÙØ¹Ø§ÙØ§ 2000 Ø¬ÙÙÙ ÙÙ Ø§ÙØ­Ø³Ø§Ø¨', at: new Date(now - 5 * 60000).toISOString() },
          { chat_id: '201098765432@c.us', chat_name: '', incoming: 'Ø§ÙØª ÙÙÙ ÙØ§ ÙØ­ÙØ¯', at: new Date(now - 2 * 60000).toISOString() },
        ];
        const demoBody = await reportBody(demoRows, '');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ demo: true, body: demoBody }));
      }
      const body = await returnReport(dry);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ dry: dry, empty: !body, body: body }));
    }
    if (url.pathname === '/admin/urgent') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, urgent: isUrgentText(q), word: urgentWord(q), window_s: Math.round(WINDOW_MS / 1000) }));
    }
    if (url.pathname === '/admin/grant') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const dry = url.searchParams.get('dry') === '1';
      const cmd = parseGrantCommand(q);
      const r = cmd ? await grantCommand(cmd, selfChatId(), dry) : null;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, dry: dry, parsed: cmd, result: r }));
    }
    if (url.pathname === '/admin/money') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, pay: moneyPayWord(q), info: moneyInfoWord(q), guard: moneyGuard(q) }));
    }
    if (url.pathname === '/admin/disclosure') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || '');
      const q = String(url.searchParams.get('q') || '');
      const d = await disclosureBody(chat, q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: chat, q: q, would_send: d.body, blocked_money: d.blocked_money, grants: (d.grants || []).map((g) => ({ id: g.id, person: g.person, kind: g.kind })) }));
    }
    if (url.pathname === '/admin/route') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const route = await routeQuestion(q);
      let reply = null;
      if (route === 'own') reply = await inboxReply();
      else if (route === 'context') reply = await contextReply(selfChatId(), q);
      else if (route === 'quick') reply = await composeDraft(q, true, selfChatId(), { notify: false, approved: true, fast: true });
      else if (route === 'research') reply = await composeDraft(q, true, selfChatId(), { notify: false });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, route: route, reply: reply }));
    }
    if (url.pathname === '/admin/inbox') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const hit = isInboxQ(q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, is_inbox_question: hit, reply: hit ? await inboxReply() : null }));
    }
    if (url.pathname === '/admin/people') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      await ensurePeopleTable();
      if (url.searchParams.get('demo') === '1') {
        await notePerson('201012345678@c.us', 'Ø£Ø­ÙØ¯ ÙÙ Ø§ÙØ´ØºÙ');
        await notePerson('201098765432@c.us', 'ÙÙØ±');
        await notePerson('201012345678@c.us', 'Ø£Ø­ÙØ¯ Ø´Ø±ÙÙ');
        const demoRows = (await pool.query("select wa_id, push_name, first_seen, last_seen, msg_count, name_log from people where wa_id in ('201012345678@c.us','201098765432@c.us') order by wa_id")).rows;
        const lines = [];
        for (const r of demoRows) lines.push((await personLine(r.wa_id, '')).line + ' | Ø³Ø¬Ù Ø§ÙØ§Ø³Ù: ' + String(r.name_log || ''));
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ demo: true, rows: demoRows, lines: lines }));
      }
      const rows = (await pool.query('select wa_id, push_name, first_seen, last_seen, msg_count, name_log from people order by last_seen desc limit 50')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rows: rows }));
    }
    if (url.pathname === '/admin/grants') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ list: await activeGrants(String(url.searchParams.get('chat') || '')) }));
    }
    if ((req.method === 'POST' || req.method === 'GET') && url.pathname === '/admin/cover') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const force = url.searchParams.get('force') === '1';
      const info = { cover: await coverOn(), pending: pendingChats.size, quiet_s: Math.round((Date.now() - activityAt) / 1000), window_s: Math.round(WINDOW_MS / 1000) };
      if (force && req.method === 'POST') {
        for (const [cid, job] of [...pendingChats.entries()]) {
          pendingChats.delete(cid);
          await handlePending(cid, job).catch((e) => console.error('[cover]', e.message));
        }
        info.forced = true;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(info));
    }
    if (url.pathname === '/admin/watchdog') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        if (url.searchParams.get('clear') === '1') { watchdogTripped = null; noticeDelivered = true; await setSetting('watchdog', ''); await setSetting('paused', '0'); }
        if (url.searchParams.get('test') === '1') await trip('Ø§Ø®ØªØ¨Ø§Ø± ÙÙÙ Ø£ÙØ§Ù (ØªØ¬Ø±Ø¨Ø© ÙÙØµÙØ¯Ø©)');
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ tripped: watchdogTripped, paused: await getSetting('paused', '0'), stored: await getSetting('watchdog', '') }));
    }
    if (url.pathname === '/admin/mode') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        const v = url.searchParams.get('mode');
        if (['collect', 'draft', 'smart', 'canned'].includes(v)) await setSetting('mode', v);
      }
      const collected = (await pool.query('select count(*)::int as n, count(*) filter (where not digested)::int as und from collected')).rows[0];
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ mode: await getSetting('mode', 'collect'), collected_total: collected.n, undigested: collected.und }));
    }
    if (url.pathname === '/admin/collected') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const rows = (await pool.query('select id, chat_id, chat_name, incoming, at, digested from collected order by id desc limit 50')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rows }));
    }
    if (url.pathname === '/admin/drafts') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        const v = url.searchParams.get('draft_mode');
        if (v !== null) await setSetting('draft_mode', v === '1' ? '1' : '0');
      }
      const rows = (await pool.query('select id, chat_id, chat_name, incoming, draft_text, status, created_at from drafts order by id desc limit 50')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ draft_mode: await getSetting('draft_mode', '0'), count: rows.length, rows }));
    }
    if (req.method === 'POST' && url.pathname === '/admin/sticker/import') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 2 * 1024 * 1024) break; }
      let spec = {};
      try { spec = JSON.parse(raw || '{}'); } catch (e) { spec = {}; }
      let buf = null;
      const label = String(spec.label || '').slice(0, 60);
      const pack = String(spec.pack || '').slice(0, 60);
      try {
        if (spec.url) {
          const u = new URL(String(spec.url));
          if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('bad url scheme');
          const r = await fetch(u.href, { signal: AbortSignal.timeout(20000) });
          if (!r.ok) throw new Error('http ' + r.status);
          const len = Number(r.headers.get('content-length') || 0);
          if (len > 512 * 1024) throw new Error('too large');
          buf = Buffer.from(await r.arrayBuffer());
        } else if (spec.data) {
          buf = Buffer.from(String(spec.data), 'base64');
        } else throw new Error('url or data required');
      } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: e.message })); }
      if (!buf || buf.length < 100) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'empty file' })); }
      if (buf.length > 512 * 1024) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'too large' })); }
      const isWebp = buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
      if (!isWebp) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'webp only' })); }
      const saved = await saveSticker(buf, 'image/webp', { source: 'pack', pack: pack, label: label });
      await audit('admin', (pack || 'pack') + ' ' + label, 'sticker_import', saved.added ? 'added #' + saved.id : 'duplicate').catch(() => {});
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, added: saved.added, id: saved.id, kind: saved.kind, size: buf.length, count: await stickerCount() }));
    }
    if (url.pathname === '/admin/style') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || '');
      const rows = chat ? (await pool.query('select id, chat_id, kind, value, created_at from style_rules where chat_id=$1 order by id', [chat])).rows : (await pool.query('select id, chat_id, kind, value, created_at from style_rules order by id desc limit 300')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rules: rows }));
    }
    if (url.pathname === '/admin/style/add') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId() || '');
      const kind = String(url.searchParams.get('kind') || '');
      const value = String(url.searchParams.get('value') || '');
      const bad = styleGuard(kind, value);
      if (bad) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: bad })); }
      const id = await addStyleRule(chat, kind, value);
      await audit(chat, 'admin style rule', 'style_rule', kind + '=' + value).catch(() => {});
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, id: id, chat: chat, kind: kind, value: value }));
    }
    if (url.pathname === '/admin/style/del') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId() || '');
      const id = Number(url.searchParams.get('id') || 0);
      const done = await delStyleRule(chat, id);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: done, id: id, chat: chat }));
    }
    if (url.pathname === '/admin/stickers') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const items = await stickerList(url.searchParams.get('limit'));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: await stickerCount(), items: items }));
    }
    if (url.pathname === '/admin/sticker/send') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId() || '');
      const id = String(url.searchParams.get('id') || '');
      if (!chat || !id) { res.writeHead(400); return res.end('{"error":"chat and id required"}'); }
      const out = await sendStickerById(chat, id);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: chat, id: id, sent: out.ok, status: out.status, body: out.body }));
    }
    if (url.pathname === '/admin/emoji') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const g = emojiGloss(q);
      return res.end(JSON.stringify({ loaded: !!CLDR, size: CLDR ? CLDR.size : 0, query: q, gloss: g }));
    }
    if (url.pathname === '/admin/canned') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        let spec = {};
        try { spec = JSON.parse(raw || '{}'); } catch (e) {}
        if (spec.delete) await pool.query('delete from canned_replies where id=$1', [Number(spec.delete)]);
        if (spec.label && spec.text) {
          await pool.query("insert into canned_replies (label, text) values ($1,$2) on conflict (label) do update set text=excluded.text", [spec.label, spec.text]);
        }
        if (spec.make_default) {
          await pool.query('update canned_replies set is_default=false');
          await pool.query('update canned_replies set is_default=true where label=$1', [spec.make_default]);
        }
      }
      const rows = (await pool.query('select id, label, text, is_default from canned_replies order by id')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, default_label: (rows.find((r) => r.is_default) || {}).label || null, rows }));
    }
    if (url.pathname === '/admin/scheduled') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const rows = (await pool.query('select id, chat_id, text, send_at, status, created_at from scheduled_sends order by id desc limit 50')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rows }));
    }
    if (url.pathname === '/admin/audit') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const rows = (await pool.query('select id, created_at, chat_id, kind, reason, text, build from audit_log order by id desc limit 150')).rows;
      const total = (await pool.query('select count(*)::int as n from audit_log')).rows[0].n;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ total, count: rows.length, rows }));
    }
    if (url.pathname === '/admin/outbox') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        const v = url.searchParams.get('simulate');
        if (v !== null) await setSetting('simulate', v === '1' ? '1' : '0');
      }
      const rows = (await pool.query('select id, chat_id, text, blocked, reason, created_at from outbox_sim order by id desc limit 100')).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ simulate: await getSetting('simulate', '0'), paused: await getSetting('paused', '0'), count: rows.length, rows }));
    }
    if (url.pathname === '/admin/groups') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const n = await refreshGroups();
      const gs = await allGroups();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ refreshed: n, known: gs.length, cover_all: (await getSetting('group_cover_all', '0')) === '1', groups: gs }));
    }
    if (url.pathname === '/admin/session-store') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      // ØªØ´ØºÙÙ ÙØ®Ø²Ù Ø§ÙØ¬ÙØ³Ø©: Ø¨ÙØ­ÙØ¸ Ø§ÙØ´Ø§ØªØ§Øª ÙØ¬ÙØ§Øª Ø§ÙØ§ØªØµØ§Ù. Ø¥Ø¹Ø§Ø¯Ø© ØªØ´ØºÙÙ Ø¨Ø³Ø Ø§ÙØ¯Ø®ÙÙ ÙÙ Postgres.
      if (req.method === 'POST') {
        const body = JSON.stringify({ name: SESSION, config: { noweb: { store: { enabled: true, fullSync: true } } } });
        const put = await fetch(WAHA + '/api/sessions/' + SESSION, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body });
        const putBody = (await put.text()).slice(0, 300);
        console.log('[store] PUT session ' + put.status + ' ' + putBody.replace(/\n/g, ' '));
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ put: put.status, putBody }));
      }
      const st = await wahaJson('/api/sessions/' + SESSION);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ session: st.status, body: st.body }));
    }
    if (url.pathname === '/admin/autoreply') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method === 'POST') {
        const v = url.searchParams.get('on');
        if (v !== null) await setSetting('autoreply', v === '1' ? '1' : '0');
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ autoreply: await getSetting('autoreply', '0'), cover: await getSetting('cover', '0'), mode: await getSetting('mode', 'collect'), quiet_s: Math.round((Date.now() - activityAt) / 1000), window_s: Math.round(WINDOW_MS / 1000) }));
    }
    if (url.pathname === '/admin/switch') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const c = String(url.searchParams.get('chat') || '');
      const o = url.searchParams.get('on');
      if ((o === '1' || o === '0') && c) await setChatSwitch(c, o === '1');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: c, on: c ? await isChatOn(c) : null }));
    }
    if (url.pathname === '/admin/phrase') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, summon: isSummon(q), dismiss: isDismiss(q), squash: squashAr(q) }));
    }
    if (url.pathname === '/admin/models') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const list = ['gemini-3.5-pro', 'gemini-3-pro', 'gemini-2.5-pro', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-2.5-flash'];
      const out = [];
      for (const m of list) {
        try {
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'ÙÙÙ ØªÙØ§Ù' }] }], generationConfig: { maxOutputTokens: 5 } }), signal: AbortSignal.timeout(9000) });
          const t = await r.text();
          out.push({ model: m, status: r.status, ok: r.ok, note: r.ok ? 'ok' : t.slice(0, 140) });
        } catch (e) { out.push({ model: m, status: 0, ok: false, note: e.message }); }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ current: MODEL, chat: MODEL_CHAT, results: out }));
    }
    if (url.pathname === '/admin/say') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (!(await adminSendOn())) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'admin sending is off; set admin_send=1 in settings' })); }
      const chat = String(url.searchParams.get('chat') || '').trim();
      let text = String(url.searchParams.get('text') || '');
      const why = String(url.searchParams.get('why') || 'manual override').slice(0, 120);
      const dry = String(url.searchParams.get('dry') || '') === '1';
      if (!chat || !text.trim()) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'chat and text are required' })); }
      if (text.length > 3000) text = text.slice(0, 3000);
      if (dry) { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: true, dry: true, chat: chat, chars: text.length })); }
      let st = 0, wb = '';
      try {
        const r = await fetch(WAHA + '/api/sendText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify({ session: SESSION, chatId: chat, text: text }) });
        st = r.status; wb = (await r.text()).slice(0, 200);
      } catch (e) { wb = String(e.message).slice(0, 200); }
      const good = st >= 200 && st < 300;
      await audit(chat, text, good ? 'manual_override' : 'manual_override_failed', 'MANUAL OVERRIDE via /admin/say (owner bearer, bypasses chat switch) â ' + why + (good ? '' : ' â sendText ' + st + ' ' + wb)).catch(() => {});
      console.log('[override] ' + (good ? 'sent' : 'failed ' + st) + ' to ' + chat + ' | ' + text.slice(0, 60).replace(/\n/g, ' | '));
      res.writeHead(good ? 200 : 502, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: good, chat: chat, status: st, chars: text.length, wa: wb.slice(0, 160) }));
    }
    if (url.pathname === '/admin/decide') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const chat = String(url.searchParams.get('chat') || selfChatId());
      const c = ctxGet(chat);
      const vague = isVagueAsk(q);
      const clar = !vague && !!c && isClarification(q);
      const merged = clar ? applyClarification(c.subject, q) : q;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, vague: vague, vague_reply: vague ? vagueAskReply(q) : null, ctx: c ? { subject: c.subject, model: c.model, market: c.market, age_s: Math.round((Date.now() - c.at) / 1000) } : null, clarification: clar, merged: merged, search: !vague && needsWebSearch(merged) }));
    }
    if (url.pathname === '/admin/ctxset') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId());
      const q = String(url.searchParams.get('q') || '');
      ctxSet(chat, q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: chat, ctx: ctxGet(chat) }));
    }
    if (url.pathname === '/admin/onchatsearch') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const chat = String(url.searchParams.get('chat') || selfChatId());
      const hit = needsWebSearch(q);
      const t0 = Date.now();
      let ans = '';
      if (hit) { try { ans = await onChatSearchAnswer(chat, q); } catch (e) { ans = 'ERR ' + e.message; } }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, search: hit, ms: Date.now() - t0, answer: ans }));
    }
    if (url.pathname === '/admin/onchat') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const oc = String(url.searchParams.get('chat') || 'admin-onchat');
      const oq = String(url.searchParams.get('q') || '');
      const t0 = Date.now();
      const ans = await askGemini(oc, oq, 'auto', 'Ø¥ÙØª ÙÙØ«Ø ÙØ³Ø§Ø¹Ø¯ ÙØ­ÙØ¯ Ø§ÙØ¢ÙÙØ ÙÙ Ø´Ø§Øª Ø¨ÙÙ ÙØ­ÙØ¯ ÙØµØ§Ø­Ø¨Ù. Ø±Ø¯ ÙØµÙØ± Ø¬Ø¯ÙØ§ Ø¨Ø§ÙÙØµØ±Ù. ÙÙÙÙØ¹ Ø£Ù Ø¨ÙØ§ÙØ§Øª Ø´Ø®ØµÙØ©.');
      const ms = Date.now() - t0;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: oc, q: oq, ms: ms, answer: ans }));
    }
    if (url.pathname === '/admin/presend') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      const inc = String(url.searchParams.get('incoming') || '');
      if (inc) {
        const passed = await presendPass('admin-presend', inc, q, async () => q);
        const fixedQ = presendFix(q, inc);
        const fullQ = url.searchParams.get('full') === '1' ? await presendPass('admin-presend', inc, q, null) : null;
        return res.end(JSON.stringify({ q: q, incoming: inc, issues: presendIssues(q, inc), issues_after: presendIssues(fixedQ, inc), rewritten: fixedQ !== q, fixed: fixedQ, full: fullQ, passed: passed }));
      }
      return res.end(JSON.stringify({ q: q, issues: presendIssues(q), fixed: presendFix(q) }));
    }
    if (url.pathname === '/admin/groq') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const doTest = String(url.searchParams.get('test') || '') === '1';
      let sample = null;
      if (doTest && GROQ_KEY) { try { sample = await askGroq('ÙÙÙ ØªÙØ§Ù', 'Ø±Ø¯ Ø¨ÙÙÙØ© ÙØ§Ø­Ø¯Ø©'); } catch (e) { sample = 'ERR ' + e.message; } }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ configured: !!GROQ_KEY, model: GROQ_MODEL, sample: sample }));
    }
    if (url.pathname === '/admin/nudge') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const qn = String(url.searchParams.get('q') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: qn, nudge: isBareNudge(qn), search: needsWebSearch(qn), reply: NUDGE_REPLY }));
    }
    if (url.pathname === '/admin/wahachats') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const r = await wahaJson('/api/' + SESSION + '/chats?limit=2000');
      const arr = Array.isArray(r.body) ? r.body : [];
      const hits = arr.filter((c) => /meta\s*ai|metai|ÙÙØªØ§/i.test(String((c && (c.name || c.id)) || ''))).map((c) => ({ id: c.id, name: c.name || '' }));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ status: r.status, total: arr.length, meta: hits }));
    }
    if (url.pathname === '/admin/remparse') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const rem = parseReminder(q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q, stripped: stripCallWord(q), reminder: rem, when: (rem && rem.ms > 0) ? new Date(Date.now() + rem.ms).toISOString() : null }));
    }
    if (url.pathname === '/admin/reply') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q0 = String(url.searchParams.get('q') || '');
      const chat = String(url.searchParams.get('chat') || selfChatId());
      // ÙÙØ³ ÙØ±Ø§Ø± /admin/decide Ø¨Ø§ÙØ­Ø±Ù: ØªÙØ¶ÙØ­ Ø£Ù Ø³Ø¤Ø§Ù ÙØ¨ÙÙ Ø¨ÙØªØ­Ø³Ø¨ ÙØ¨Ù Ø£Ù Ø±Ø¯
      const cPrev = ctxGet(chat);
      const vague = isVagueAsk(q0);
      let q = q0;
      let clar = false;
      if (vague) {
        const vr = vagueAskReply(q0);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ q: q0, chat: chat, route: 'vague', vague: true, clarification: false, merged: q0, raw: vr, raw_issues: [], presend: vr, final: vr }));
      }
      const remInfo = parseReminder(q0);
      if (remInfo) {
        const remAck = reminderAck(remInfo);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ q: q0, chat: chat, route: 'reminder', vague: false, clarification: false, merged: q0, reminder: remInfo, raw: remAck, raw_issues: [], presend: remAck, final: remAck }));
      }
      if (cPrev && cPrev.subject && isClarification(q0)) { q = applyClarification(cPrev.subject, q0); clar = true; }
      const route = await routeQuestion(q);
      let raw = '';
      if (route === 'context') raw = await contextReply(chat, q);
      else if (route === 'quick') raw = await composeDraft(q, true, chat, { notify: false, approved: true, fast: true });
      else if (route === 'research') raw = await composeDraft(q, true, chat, { notify: false });
      else raw = await askGemini(chat, q, 'auto');
      const pre = await presendPass(chat, q, raw, null);
      const final0 = await emojiFix(chat, pre);
      const final = String(final0 || '').trim() || EMPTY_FALLBACK;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q: q0, chat: chat, vague: false, clarification: clar, merged: q, route: route, raw: raw, raw_issues: presendIssues(raw), presend: pre, final: final }));
    }
    if (url.pathname === '/admin/inject') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || '').trim();
      const text = String(url.searchParams.get('text') || '').trim();
      if (!OWN_IDS.has(chat)) { res.writeHead(403); return res.end(JSON.stringify({ error: 'only your own chats: 201030703861@c.us or 262921271693459@lid' })); }
      if (!text) { res.writeHead(400); return res.end(JSON.stringify({ error: 'text required' })); }
      const asMe = url.searchParams.get('fromme') !== '0';
      await audit(chat, text.slice(0, 150), 'inject', 'simulated inbound from admin bearer (fromMe=' + asMe + ')').catch(() => {});
      const id = 'inject-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      console.log('[inject] simulating inbound chat=' + chat + ' fromMe=' + asMe + ' text=' + text.slice(0, 80));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ injected: true, chat: chat, fromMe: asMe, text: text, id: id }));
      handleMessage({ from: chat, id: id, type: 'chat', body: text, fromMe: asMe, source: 'inject', timestamp: Math.floor(Date.now() / 1000) }).catch((e) => console.error('[inject]', e.message));
      return;
    }
    if (url.pathname === '/admin/compose') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      // Ø§Ø®ØªØ¨Ø§Ø± Ø§ÙØªØ£ÙÙÙ ÙÙ Ø§ÙØ­ÙØ§Ø¦Ù Ø¨Ø³. ÙÙÙØ´ Ø£Ù Ø¥Ø±Ø³Ø§Ù ÙÙØ§.
      const text = String(url.searchParams.get('text') || '');
      const draft = await composeDraft(text, true, 'admin-compose');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, draft, facts: await factsList(), status: factStatusLine(await factsList()) }));
    }
    if (url.pathname === '/admin/ask') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || '');
      const approve = url.searchParams.get('approve') === '1';
      const chat = selfChatId();
      if (approve) {
        const st = await searchTurn(chat, text, { notify: true, forceYes: true });
        const body = st.body || CANNOT_ANSWER;
        const okSend = await send(chat, body);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ incoming: text, approved: true, state: st.state, question: st.question || '', sent_to: chat, final: body, has_sources: String(body).indexOf('Ø§ÙÙØµØ§Ø¯Ø±:') >= 0, sent: okSend }));
      }
      const body = await composeDraft(text, true, chat, { notify: false });
      const okSend = await send(chat, body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, approved: false, final: body, is_ask: body === SEARCH_ASK, has_sources: String(body).indexOf('Ø§ÙÙØµØ§Ø¯Ø±:') >= 0, sent_to: chat, sent: okSend }));
    }
    if (url.pathname === '/admin/prodprice') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const out = await productPriceReply(q, 'admin-prodprice');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ query: q, reply: out }));
    }
    if (url.pathname === '/admin/gate') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      // Ø§Ø®ØªØ¨Ø§Ø± Ø¨ÙØ§Ø¨Ø© Ø§ÙØ¨Ø­Ø« Ø¹ÙÙ Ø´Ø§Øª ÙÙÙÙ: ÙÙØ³ ÙØ³Ø§Ø± Ø§ÙØ±Ø¯ Ø¹ÙÙ Ø§ÙÙØ§Ø³Ø ÙÙ ØºÙØ± Ø£Ù Ø¥Ø±Ø³Ø§Ù
      const chat = String(url.searchParams.get('chat') || 'gate-test@c.us');
      const text = String(url.searchParams.get('text') || '');
      const approve = url.searchParams.get('approve') === '1';
      const replyMode = url.searchParams.get('mode') === 'reply';
      const nolive = url.searchParams.get('nolive') === '1';
      const inject = String(url.searchParams.get('inject') || '');
      if (inject === 'model' || inject === 'finalize' || inject === 'compose') { INJECT[inject] = Date.now() + 20000; console.log('[inject] ' + inject + ' for 20s (test only)'); }
      let out;
      if (replyMode) {
        const st = await searchTurn(chat, text, { notify: false, nolive: nolive });
        out = { state: st.state, question: st.question || '', final: st.body || '' };
      } else if (approve) {
        const st = await searchTurn(chat, text, { notify: false, forceYes: true, nolive: nolive });
        out = { state: st.state, question: st.question || '', final: st.body || CANNOT_ANSWER };
      } else {
        let body;
        try { body = await composeDraft(text, true, chat, { notify: false, nolive: nolive }); }
        catch (e) { console.log('[gate] compose threw: ' + e.message); body = MODEL_DOWN; }
        out = { state: 'compose', final: body || MODEL_DOWN, is_ask: body === SEARCH_ASK, price_fallback: String(body).indexOf('ÙÙÙØ´ Ø³Ø¹Ø± ÙØ­Ø¸Ù') >= 0 };
      }
      out.chat = chat; out.incoming = text; out.approved = approve;
      out.has_sources = String(out.final).indexOf('Ø§ÙÙØµØ§Ø¯Ø±:') >= 0;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/tilawa') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'Ø´ØºÙ ÙÙ ØªÙØ§ÙØ© Ø³ÙØ±Ø© ÙØ³ Ø¨ØµÙØª Ø§ÙÙÙØ´Ø§ÙÙ');
      const sendTo = url.searchParams.get('send') === '1' ? selfChatId() : null;
      const out = await tilawaReply(text, sendTo);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, reply: out }));
    }
    if (url.pathname === '/admin/adhkar') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'Ø£Ø°ÙØ§Ø± Ø§ÙØµØ¨Ø§Ø­');
      const out = await adhkarReply(text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, reply: out }));
    }
    if (url.pathname === '/admin/book') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'ÙØªØ§Ø¨ Ø§ÙØ£ÙØ§Ù ÙØ·Ù Ø­Ø³ÙÙ');
      const out = await bookReply(text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, reply: out }));
    }


    if (req.method === 'GET' && url.pathname === '/panel/auth/google') {
      if (!googleReady()) { res.writeHead(503); return res.end('Google login is not configured yet.'); }
      const flow = newGoogleFlow();
      if (!flow) { res.writeHead(429); return res.end('Try again later.'); }
      const query = new URLSearchParams({client_id: GOOGLE_ID, redirect_uri: GOOGLE_CALLBACK,
        response_type: 'code', scope: 'openid email', state: flow.state, prompt: 'select_account',
        code_challenge: flow.challenge, code_challenge_method: 'S256'});
      res.writeHead(302, {Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + query,
        'Set-Cookie': '__Secure-maysara_oauth=' + flow.state + OAUTH_COOKIE + '; Max-Age=300', 'Cache-Control': 'no-store'});
      return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/panel/auth/google/callback') {
      res.setHeader('Set-Cookie', '__Secure-maysara_oauth=' + OAUTH_COOKIE + '; Max-Age=0');
      res.setHeader('Cache-Control', 'no-store');
      if (!googleReady()) { res.writeHead(503); return res.end('not configured'); }
      const code = url.searchParams.get('code');
      const flow = takeGoogleFlow(url.searchParams.get('state'), cookiesOf(req)['__Secure-maysara_oauth']);
      if (!code || !flow) { res.writeHead(400); return res.end('Invalid or expired login.'); }
      try {
        const form = new URLSearchParams({code, client_id: GOOGLE_ID, client_secret: GOOGLE_SECRET,
          redirect_uri: GOOGLE_CALLBACK, grant_type: 'authorization_code', code_verifier: flow.verifier});
        const r = await fetch('https://oauth2.googleapis.com/token', {method:'POST', redirect:'error',
          headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:form, signal:AbortSignal.timeout(10000)});
        if (!r.ok) { res.writeHead(401); return res.end('Google sign-in failed.'); }
        const token = await r.json();
        if (typeof token.access_token !== 'string' || !token.access_token) { res.writeHead(401); return res.end('Google sign-in failed.'); }
        const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {redirect:'error',
          headers:{Authorization:'Bearer ' + token.access_token}, signal:AbortSignal.timeout(10000)});
        if (!info.ok) { res.writeHead(401); return res.end('Google sign-in failed.'); }
        if (!isPanelOwner(await info.json())) {
          res.writeHead(403, {'Content-Type':'text/plain; charset=utf-8'}); return res.end('Ø§ÙØ­Ø³Ø§Ø¨ Ø¯Ù ÙØ´ ÙØ³ÙÙØ­.');
        }
        const tok = crypto.randomBytes(32).toString('hex');
        await setSetting('panel_token', tok);
        res.setHeader('Set-Cookie', [res.getHeader('Set-Cookie'), 'pkey=' + tok + '; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax']);
        res.writeHead(302, {Location:'/panel'});
        return res.end();
      } catch (e) { console.log('[oauth] exchange failed'); res.writeHead(502); return res.end('Google sign-in failed.'); }
    }
    if (url.pathname === '/panel/auth/google/status') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ configured: googleReady() }));
    }
    if (url.pathname === '/panel' || url.pathname === '/panel/setup' || url.pathname === '/panel/login') {
      const ph = await getSetting('panel_hash', '');
      if (!googleReady() && !ph && !(await panelAuthed(req, url))) { res.writeHead(503); return res.end('Owner sign-in is temporarily unavailable.'); }
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      const now2 = Date.now();
      const rec = LOGIN_TRIES.get(ip) || { n: 0, until: 0 };
      if (url.pathname === '/panel/login' && rec.until > now2) {
        res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'locked', seconds: Math.ceil((rec.until - now2) / 1000) }));
      }
      if (url.pathname === '/panel/setup') {
        if (await panelAuthed(req, url) !== 'cookie') { res.writeHead(403); return res.end('Sign in first.'); }
        if (req.method === 'GET') {
          if (ph) { res.writeHead(302, {Location:'/panel'}); return res.end(); }
          res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'});
          return res.end(authPage('setup', ''));
        }
      }
      if (url.pathname === '/panel/setup' || url.pathname === '/panel/login') {
        if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
        if (req.headers.origin && req.headers.origin !== PANEL_ORIGIN) { res.writeHead(403); return res.end(); }
        let body = '';
        req.on('data', (c) => { body += c; });
        req.on('end', async () => {
          let pw = '';
          try { pw = String(JSON.parse(body || '{}').password || ''); } catch (e) {}
          if (pw.length < 6) { res.writeHead(400); return res.end('{"error":"short"}'); }
          if (url.pathname === '/panel/setup') {
            const cur = await getSetting('panel_hash', '');
            if (cur) { res.writeHead(409); return res.end('{"error":"already set"}'); }
            await setSetting('panel_hash', sha256(pw));
            const tok = crypto.randomBytes(18).toString('hex');
            await setSetting('panel_token', tok);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': 'pkey=' + tok + '; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax' });
            return res.end('{"ok":true}');
          }
          if (sha256(pw) !== ph) {
            rec.n += 1;
            if (rec.n >= 5) { rec.until = Date.now() + 15 * 60000; rec.n = 0; console.log('[panel] login locked ip=' + ip); }
            LOGIN_TRIES.set(ip, rec);
            res.writeHead(401); return res.end('{"error":"bad"}');
          }
          LOGIN_TRIES.set(ip, { n: 0, until: 0 });
          const tok = crypto.randomBytes(18).toString('hex');
          await setSetting('panel_token', tok);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': 'pkey=' + tok + '; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax' });
          return res.end('{"ok":true}');
        });
        return;
      }
      const who = await panelAuthed(req, url);
      if (!who) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(authPage('login', ''));
      }
      const ok = true;
      const st = await getSettings();
      const nums = await numbersList();
      let logs = [];
      try { const r = await pool.query('select created_at, kind, text from audit_log order by id desc limit 15'); logs = r.rows; } catch (e) {}
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(panelHtml(st, nums, logs));
    }
    if (url.pathname === '/admin/deepreport') {
      const topic = String(url.searchParams.get('topic') || '').trim();
      if (!topic) { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('topic required'); return; }
      const dry = url.searchParams.get('dry') !== '0';
      console.log('[admin] report dry=' + dry + ' topic=' + topic.slice(0, 60));
      const out = await researchReport(topic, String(url.searchParams.get('chat') || selfChatId()), { dry: dry });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: !out, note: out || '', bytes: LAST_PDF.buf ? LAST_PDF.buf.length : 0, name: LAST_PDF.name }));
      return;
    }
    if (url.pathname === '/admin/lastpdf') {
      if (!LAST_PDF.buf) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('no pdf yet'); return; }
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="report.pdf"', 'Content-Length': String(LAST_PDF.buf.length) });
      res.end(LAST_PDF.buf);
      console.log('[pdf] served last pdf ' + LAST_PDF.buf.length + ' bytes');
      return;
    }
    if (url.pathname === '/admin/settings' && req.method === 'POST') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 100000) req.destroy(); });
      req.on('end', async () => {
        let patch = {};
        try { patch = JSON.parse(body || '{}'); } catch (e) { res.writeHead(400); return res.end('{"error":"bad json"}'); }
        const n = await saveSettings(patch);
        await refreshExtraBlock();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ saved: n }));
      });
      return;
    }
    if (url.pathname === '/admin/block' && req.method === 'POST') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', async () => {
        let chat = '';
        try { chat = String((JSON.parse(body || '{}').chat) || ''); } catch (e) {}
        const st = await getSettings();
        const cur = new Set(String(st.extra_block || '').split(/[,\s]+/).filter(Boolean));
        if (cur.has(chat)) cur.delete(chat); else cur.add(chat);
        await setSetting('extra_block', [...cur].join(','));
        await refreshExtraBlock();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ chat, blocked: cur.has(chat), list: [...cur] }));
      });
      return;
    }
    if (url.pathname === '/admin/numbers') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: (await numbersList()).length, rows: await numbersList() }));
    }
    if (url.pathname === '/admin/pdf') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const j = await readReqJson(req);
      if (!j) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end('{"ok":false,"error":"bad json"}'); }
      const spec = j.spec || j;
      if (spec && spec.image) { res.writeHead(503); return res.end('PDF images temporarily unavailable.'); }
      const chat = String(j.chat_id || selfChatId());
      if (!OWN_IDS.has(chat)) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end('{"ok":false,"error":"own chats only"}'); }
      const r = await makePdfAndSend(req, spec, chat, j.caption || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(r));
    }
    if (url.pathname === '/admin/settings') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(await getSettings()));
    }









    if (url.pathname === '/admin/fx') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const t = await fxReply();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ text: t }));
    }

    if (url.pathname === '/admin/imagine') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(503, {'Content-Type':'application/json; charset=utf-8'});
      return res.end(JSON.stringify({ok:false, text:'ØªÙÙÙØ¯ Ø§ÙØµÙØ± ÙØªÙÙÙ ÙØ¤ÙØªÙØ§.'}));
    }
    if (url.pathname === '/admin/remind') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (!(await adminSendOn())) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'admin sending is off; set admin_send=1 in settings' })); }
      const t = String(url.searchParams.get('text') || 'ÙÙØ±ÙÙ Ø¨Ø¹Ø¯ 5 Ø¯ÙØ§ÙÙ Ø£Ø´Ø±Ø¨ ÙÙÙ');
      const p2 = parseReminder(t);
      let saved = false;
      if (p2) { await ensureReminders(); const due = new Date(Date.now() + p2.ms); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [selfChatId(), p2.what, due]); saved = true; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ text: t, parsed: p2, saved }));
    }
    if (url.pathname === '/admin/reminders') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const r = await pool.query('select id, chat_id, text, due_at, sent from reminders order by id desc limit 20').catch(() => ({ rows: [] }));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ rows: r.rows }));
    }
    if (url.pathname === '/admin/remdelete') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const rid = Number(url.searchParams.get('id') || 0);
      if (!rid) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'id required' })); }
      const before = await pool.query('select id, chat_id, text, due_at, sent from reminders where id=$1', [rid]).catch(() => ({ rows: [] }));
      const row = before.rows[0];
      if (!row) { res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ deleted: false, error: 'not found' })); }
      if (!OWN_IDS.has(String(row.chat_id))) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ deleted: false, error: 'chat not allowed', chat_id: row.chat_id })); }
      const del = await pool.query('delete from reminders where id=$1', [rid]);
      await audit(String(row.chat_id), 'reminder#' + rid, 'rem_delete', 'deleted reminder Â«' + String(row.text || '').slice(0, 80) + 'Â» due ' + row.due_at).catch(() => {});
      console.log('[remdelete] deleted reminder id=' + rid + ' chat=' + row.chat_id);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ deleted: del.rowCount === 1, row: row }));
    }


    if (url.pathname === '/admin/prayer') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const s = await getSettings();
      const city = String(url.searchParams.get('city') || s.prayer_city);
      const method = String(url.searchParams.get('method') || s.prayer_method);
      const pt = await prayerTimes(city, method);
      const test = String(url.searchParams.get('test') || '');
      let sent = false;
      if (test && pt) { const line = prayerLine(s.prayer_phrases, 'ÙØ­ÙØ¯', test) + ' â ' + (pt.timings.Asr || '').slice(0, 5) + ' ÙÙ ' + city; sent = await send(selfChatId(), line).catch(() => false); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ city, method, timings: pt ? pt.timings : null, sample: prayerLine(s.prayer_phrases, 'ÙØ­ÙØ¯', 'Ø§ÙØ¹ØµØ±'), sent }));
    }
    if (url.pathname === '/admin/sendtext') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId());
      if (!OWN_IDS.has(chat)) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'own chats only for this test endpoint' })); }
      const t = String(url.searchParams.get('text') || 'Ø§Ø®ØªØ¨Ø§Ø±');
      const sent = await send(chat, t).catch((e) => 'ERR ' + e.message);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat, sent }));
    }
    if (url.pathname === '/admin/reacttest') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId());
      const emoji = String(url.searchParams.get('emoji') || 'ð');
      const out = { chat: chat, emoji: emoji, attempts: [] };
      let msgId = '';
      try {
        const lr = await fetch(WAHA + '/api/' + SESSION + '/chats/' + encodeURIComponent(chat) + '/messages?limit=1&downloadMedia=false', { headers: { 'X-Api-Key': WAHA_KEY } });
        const lj = await lr.json().catch(() => null);
        const first = Array.isArray(lj) ? lj[0] : (lj && lj.messages ? lj.messages[0] : null);
        out.lastStatus = lr.status;
        out.lastSample = JSON.stringify(first || lj).slice(0, 500);
        const idObj = first && (first.id || (first._data && first._data.id));
        msgId = typeof idObj === 'string' ? idObj : (idObj && (idObj._serialized || idObj.id)) || first && first.messageId || '';
      } catch (e) { out.lastError = e.message; }
      out.messageId = String(msgId || '');
      const cands = [
        { u: '/api/reaction', m: 'PUT', b: { session: SESSION, messageId: out.messageId, reaction: emoji } },
        { u: '/api/' + SESSION + '/reaction', b: { session: SESSION, messageId: out.messageId, reaction: emoji } },
        { u: '/api/sendReaction', b: { session: SESSION, messageId: out.messageId, reaction: emoji } },
        { u: '/api/' + SESSION + '/messages/' + encodeURIComponent(out.messageId) + '/reaction', b: { session: SESSION, reaction: emoji } },
        { u: '/api/reaction', b: { session: SESSION, chatId: chat, messageId: out.messageId, reaction: emoji } }
      ];
      for (const c of cands) {
        try {
          const r = await fetch(WAHA + c.u, { method: c.m || 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify(c.b) });
          const t = (await r.text()).slice(0, 260);
          out.attempts.push({ u: c.u, status: r.status, body: t });
          if (r.ok) { out.ok = c.u; break; }
        } catch (e) { out.attempts.push({ u: c.u, error: e.message }); }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/waha') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const path = String(url.searchParams.get('path') || '/api/server/version');
      if (!path.startsWith('/api/')) { res.writeHead(400); return res.end('path must start with /api/'); }
      if (!WAHA_ADMIN_ALLOW.test(path)) { res.writeHead(403); return res.end('{"error":"path not allowed (sessions/server info only)"}'); }
      try {
        const r = await fetch(WAHA + path, { headers: { 'X-Api-Key': WAHA_KEY } });
        const t = await r.text();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ path, status: r.status, body: t.slice(0, 3000) }));
      } catch (e) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ path, error: e.message }));
      }
    }
    if (url.pathname === '/admin/logs') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const n = Number(url.searchParams.get('lines') || 120);
      const q = String(url.searchParams.get('q') || '');
      let rows = LOGBUF.filter((x) => !q || x.includes(q)).slice(-n);
      try {
        const dbL = await pool.query("select to_char(created_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') || ' ' || line as l from app_logs where created_at > now() - interval '1 day' order by id desc limit 1200");
        const allL = dbL.rows.map((r) => r.l).reverse().filter((x) => !q || x.includes(q));
        if (allL.length) rows = allL.slice(-n);
      } catch (e) { console.log('[logs] db read failed: ' + e.message); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ build: BUILD, count: rows.length, rows }));
    }

    if (url.pathname === '/admin/voice') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'Ø£ÙÙØ§Ù Ø¨ÙÙØ Ø£ÙØ§ ÙÙØ« ÙØ³Ø§Ø¹Ø¯ ÙØ­ÙØ¯ Ø§ÙØ´Ø®ØµÙ.');
      const sendTo = url.searchParams.get('send') === '1' ? selfChatId() : null;
      let sent = false;
      if (sendTo) sent = await voiceNote(sendTo, text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ text, chat: sendTo, sent, script: voiceScript(text) }));
    }
    if (url.pathname === '/admin/tts') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'Ø£ÙÙØ§Ù Ø¨ÙÙØ Ø£ÙØ§ ÙÙØ« ÙØ³Ø§Ø¹Ø¯ ÙØ­ÙØ¯ Ø§ÙØ´Ø®ØµÙ.');
      const mp3 = await ttsMp3(text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ script: voiceScript(text), bytes: mp3 ? mp3.length : 0, b64: mp3 ? mp3.toString('base64') : null }));
    }
    if (url.pathname === '/admin/stt') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'Ø£ÙØ§ Ø¹Ø§ÙØ² Ø£Ø¹Ø±Ù Ø£Ø³Ø¹Ø§Ø± Ø§ÙØ°ÙØ¨ Ø§ÙÙÙØ§Ø±Ø¯Ø©');
      const mp3 = await ttsMp3(text);
      if (!mp3) { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'tts failed' })); }
      const tr = await transcribeBuffer(mp3, 'audio/mpeg');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ spoken: text, bytes: mp3.length, transcript: tr }));
    }
    if (url.pathname === '/admin/gemini') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (!GEMINI_KEY) { res.writeHead(503, {'Content-Type':'application/json'}); return res.end(JSON.stringify({status:'disabled'})); }
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'ÙÙÙ ØªÙØ§Ù' }] }], generationConfig: { maxOutputTokens: 10 } }) });
      const t = await r.text();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ model: MODEL, status: r.status, body: t.slice(0, 700) }));
    }
    if (url.pathname === '/admin/search') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const g = await gatherSources(q, 3);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ query: q, count: g.sources.length, sources: g.sources.map((x) => ({ via: x.via, title: x.title, url: x.url, chars: x.text.length })), debug: lastSearchDebug }));
    }
    if (url.pathname === '/admin/inventory') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const c = await wahaJson('/api/' + SESSION + '/contacts/all?limit=5000');
      const ch = await wahaJson('/api/' + SESSION + '/chats?limit=5000');
      const cs = Array.isArray(c.body) ? c.body : [];
      const hs = Array.isArray(ch.body) ? ch.body : [];
      const named = cs.filter((x) => x && (x.name || x.shortName || x.pushname)).length;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({
        contacts_status: c.status, contacts_count: cs.length, contacts_named: named,
        chats_status: ch.status, chats_count: hs.length,
        contacts_sample: cs.slice(0, 5).map((x) => ({ id: x.id, name: x.name || x.shortName || x.pushname || '' })),
        chats_sample: hs.slice(0, 5).map((x) => ({ id: x.id, name: x.name || '' })),
      }));
    }
    if (req.method === 'POST' && url.pathname === '/admin/waha') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let spec = {};
      try { spec = JSON.parse(raw || '{}'); } catch (e) {}
      const path = String(spec.path || '');
      if (!path.startsWith('/api/')) { res.writeHead(400); return res.end('{"error":"path must start with /api/"}'); }
      if (!WAHA_ADMIN_ALLOW.test(path)) { res.writeHead(403); return res.end('{"error":"path not allowed"}'); }
      const method = String(spec.method || 'GET').toUpperCase();
      if (method !== 'GET' || /send|start|stop|logout|delete|post|put/i.test(path)) {
        console.log('[waha-proxy] refused ' + method + ' ' + path);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end('{"error":"proxy is read-only; sending is only through the gated send()"}');
      }
      const r = await fetch(WAHA + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY },
        body: method === 'GET' ? undefined : JSON.stringify(spec.body || {}),
      });
      const body = await r.text();
      console.log('[waha-proxy] ' + method + ' ' + path + ' -> ' + r.status);
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      return res.end(body || '{}');
    }
    if (req.method === 'POST' && url.pathname === '/admin/request-code') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let phone = '';
      try { phone = String((JSON.parse(raw || '{}').phoneNumber) || ''); } catch (e) {}
      phone = phone.replace(/\D/g, '');
      const r = await fetch(WAHA + '/api/' + SESSION + '/auth/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY },
        body: JSON.stringify({ phoneNumber: phone }),
      });
      const body = await r.text();
      console.log('[request-code] phone=' + phone.slice(0, 4) + '*** status=' + r.status);
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      return res.end(body);
    }
    if (req.method === 'POST' && url.pathname === '/admin/pause') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const paused = (await getSetting('paused', '0')) === '1';
      await setSetting('paused', paused ? '0' : '1');
      res.writeHead(303, { Location: '/admin' + K });
      return res.end();
    }
    if (req.method === 'POST' && url.pathname === '/admin/clear-rules') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      await pool.query('delete from rules');
      res.writeHead(303, { Location: '/admin' + K });
      return res.end();
    }
    if (req.method === 'POST' && url.pathname === '/webhook/waha') {
      const signature = req.headers['x-webhook-hmac'];
      if (!HOOK_KEY || typeof signature !== 'string' || !/^[0-9a-f]{128}$/i.test(signature)) { res.writeHead(401); return res.end(); }
      const chunks = []; let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) { res.writeHead(413); return res.end(); }
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks);
      if (!validHookSignature(raw, signature)) { res.writeHead(401); return res.end(); }
      let body;
      try { body = JSON.parse(raw.toString('utf8')); } catch (e) { res.writeHead(400); return res.end(); }
      if (!body || body.session !== SESSION) { res.writeHead(403); return res.end(); }
      res.writeHead(200, { 'Content-Type':'application/json' });
      res.end('{"ok":true}');
      const p = body.payload || {};
      console.log('[hook] event=' + (body.event || '?') + ' from=' + (p.from || '?') + ' fromMe=' + (p.fromMe === true) + ' source=' + (p.source || '-') + ' type=' + (p.type || '-'));
      // Ø¥Ø´Ø§Ø±Ø§Øª ÙØ¬ÙØ¯ Ø­ÙÙÙÙØ©: ÙØ±Ø§Ø¡Ø© Ø±Ø³Ø§ÙØ© Ø£Ù presence/typing ÙÙÙ = ÙÙ ÙÙØ¬ÙØ¯ Ø¯ÙÙÙØªÙ
      if (String(body.event || '') === 'message.ack') {
        const ack = Number(p.ack || 0);
        if (ack >= 3) { activityAt = Date.now(); console.log('[presence] read receipt ack=' + ack + ' chat=' + (p.from || p.to || '?') + ' -> he is present'); }
        return;
      }
      if (String(body.event || '').indexOf('presence') >= 0) {
        const pr = p.presence || p.presences || {};
        const vals = Object.values(pr || {}).map((x) => (x && (x.lastKnownPresence || x.last_known_presence)) || '');
        if (vals.some((v) => v === 'available' || v === 'composing' || v === 'online')) {
          activityAt = Date.now();
          console.log('[presence] presence signal ' + vals.join(',') + ' -> he is present');
        }
        return;
      }
      if ((body.event !== 'message' && body.event !== 'message.any') || !p.from || !p.id) return;
      {
        const kD = String(p.id || '');
        const nD = Date.now();
        for (const [k, ts] of HOOK_SEEN) { if (nD - ts > 120000) HOOK_SEEN.delete(k); }
        if (HOOK_SEEN.has(kD)) { console.log('[dedupe] same message delivered twice, skipped: ' + kD); return; }
        HOOK_SEEN.set(kD, nD);
      }
      handleMessage(p).catch((e) => console.error('[webhook]', e.message));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  } catch (e) {
    console.error('[http]', e.message);
    try { res.writeHead(500); res.end('error'); } catch (e2) {}
  }
});

// v210: Ø£Ù Ø±Ø³Ø§ÙØ© Ø¯Ø®ÙØª ÙØ¨Ù ÙØ§ Ø§ÙØ®Ø¯ÙØ© ØªÙØ¹ ÙÙØ­Ø¯Ø´ Ø±Ø¯Ù Ø¹ÙÙÙØ§Ø Ø¨ÙØ±Ø¯ Ø¹ÙÙÙØ§ ÙØ±Ø© ÙØ§Ø­Ø¯Ø© ÙÙØ§ ØªØ±Ø¬Ø¹
let BOOT_SWEEP_DONE = false;
async function bootSweep() {
  if (BOOT_SWEEP_DONE) return;
  BOOT_SWEEP_DONE = true;
  try {
    const r = await pool.query("select a.id, a.chat_id, a.text from audit_log a where a.kind='inbound' and a.created_at > now() - interval '30 minutes' and a.created_at < now() - interval '90 seconds' and not exists (select 1 from audit_log b where b.chat_id=a.chat_id and b.id > a.id and b.kind in ('sent','sim','blocked','failed','boot_sweep')) order by a.id asc limit 5");
    const rows = r.rows || [];
    if (!rows.length) { console.log('[boot] sweep: nothing unanswered'); return; }
    console.log('[boot] sweep: ' + rows.length + ' unanswered inbound -> answering once');
    for (const row of rows) {
      const chat = String(row.chat_id);
      await audit(chat, String(row.text).slice(0, 120), 'boot_sweep', 'answering a message that arrived before the restart').catch(() => {});
      try {
        const own = OWN_IDS.has(chat);
        if (!own && !(await isChatOn(chat))) { console.log('[boot] sweep skip (switch off) chat=' + chat); continue; }
        await handleMessage({ from: chat, id: 'sweep-' + row.id + '-' + Date.now(), type: 'chat', body: String(row.text), fromMe: false, source: 'sweep', timestamp: Math.floor(Date.now() / 1000) });
        const after = await pool.query("select 1 from audit_log where chat_id=$1 and id>$2 and kind in ('sent','sim') limit 1", [chat, row.id]);
        if (!after.rows.length && (own || (await isChatOn(chat)))) {
          await sendInChat(chat, 'ÙØ¹ÙØ´Ø Ø±Ø³Ø§ÙØªÙ Ø¯Ù ÙØµÙØª ÙÙØª ÙØ§ ÙÙØª ÙØ§ÙÙ. Ø§Ø¨Ø¹ØªÙÙ ØªØ§ÙÙ ÙÙ ÙØ³Ù ÙØ­ØªØ§Ø¬ÙØ§.').catch(() => {});
          console.log('[boot] sweep: short line sent chat=' + chat);
        } else { console.log('[boot] sweep: answered chat=' + chat); }
      } catch (e) { console.log('[boot] sweep reply failed chat=' + chat + ': ' + e.message); }
    }
  } catch (e) { console.log('[boot] sweep failed: ' + e.message); }
}

init()
  .then(() => server.listen(PORT, '0.0.0.0', () => {
    refreshExtraBlock().catch(() => {});
    console.log('[app] listening on ' + PORT);
    console.log('[app] mode: ' + (SELF_CHAT_ONLY ? 'SELF_CHAT_ONLY (self-chat only)' : 'normal'));
    console.log('[app] allow list: ' + (ALLOW_CHATS.length ? ALLOW_CHATS.join(',') : 'ALL chats'));
    console.log('[app] retention: ' + RETENTION_DAYS + ' days');
    getSetting('cover', '0').then((b) => console.log('[app] cover mode: ' + b + ' | activity window ' + Math.round(WINDOW_MS / 1000) + 's')).catch(() => {});
    setInterval(() => { coverTick(); }, 30000);
    setInterval(() => { prayerTick().catch((e) => console.error('[prayer]', e.message)); }, 60000);
    setInterval(() => { reminderTick().catch((e) => console.error('[remind]', e.message)); }, 30000);
    ensureReminders().catch(() => {});
    setInterval(() => { scheduledTick().catch((e) => console.error('[sched]', e.message)); }, 30000);
    setInterval(() => { watchdogCheck().catch((e) => console.error('[watchdog]', e.message)); }, 30000);
    getSetting('watchdog', '').then((w) => { if (w) { watchdogTripped = w; console.log('[watchdog] still tripped from before: ' + w); } }).catch(() => {});
    getSetting('watchdog_notice_at', '').then((v) => { if (v) { noticeDelivered = true; console.log('[watchdog] notice already delivered at ' + v + ', will not resend'); } }).catch(() => {});
    // Render Ø¨ÙÙÙÙ Ø§ÙØ®Ø¯ÙØ© Ø¨Ø¹Ø¯ 15 Ø¯ÙÙÙØ© ÙÙ ØºÙØ± ØªØ±Ø§ÙÙÙ Ø¯Ø§Ø®ÙØ ÙÙØ±ÙÙ GitHub ÙØ´ ÙØ¶ÙÙÙ.
    // Ø¨ÙØ¶Ø±Ø¨ healthz Ø¨ÙÙØ³ÙØ§ ÙÙ 10 Ø¯ÙØ§ÙÙ Ø¹Ø´Ø§Ù Ø§ÙØ®Ø¯ÙØ© ØªÙØ¶Ù ØµØ§Ø­ÙØ© (750 Ø³Ø§Ø¹Ø© ÙÙ Ø§ÙØ´ÙØ± = Ø®Ø¯ÙØ© ÙØ§Ø­Ø¯Ø© Ø´ØºØ§ÙØ©).
    const SELF_URL = process.env.SELF_URL || 'https://raqeem-wa.onrender.com/healthz';
    setInterval(async () => {
      try {
        const r = await fetch(SELF_URL);
        console.log('[keepalive] self-ping ' + r.status);
      } catch (e) {
        console.log('[keepalive] self-ping failed: ' + e.message);
      }
    }, 10 * 60 * 1000);
    console.log('[app] build: ' + BUILD);
    setTimeout(() => { bootSweep(); }, 4000);
    getSetting('own_lid', '').then((v) => { if (v && !OWN_IDS.has(v)) { OWN_IDS.add(v); console.log('[app] own id restored from db: ' + v); } }).catch(() => {});
    loadOwnIds().then(() => refreshGroups()).catch(() => {});
    setInterval(() => { refreshGroups().catch(() => {}); }, 60 * 60 * 1000).unref();
    setInterval(() => { loadOwnIds().catch(() => {}); }, 10 * 60 * 1000);
  }))
  .catch((e) => { console.error('[app] startup failed', (e && (e.stack || e.message)) || String(e)); process.exit(1); });

// Minimal Arabic-capable PDF writer: TrueType embedding + Identity-H + presentation-form shaping.

function u16(b, o) { return (b[o] << 8) | b[o + 1]; }
function u32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
function s16(b, o) { const v = u16(b, o); return v & 0x8000 ? v - 0x10000 : v; }

function parseTTF(buf) {
  const n = u16(buf, 4);
  const tabs = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + 16 * i;
    const tag = buf.toString('latin1', o, o + 4);
    tabs[tag] = { off: u32(buf, o + 8), len: u32(buf, o + 12) };
  }
  const head = tabs.head.off;
  const unitsPerEm = u16(buf, head + 18);
  const bbox = [s16(buf, head + 36), s16(buf, head + 38), s16(buf, head + 40), s16(buf, head + 42)];
  const hhea = tabs.hhea.off;
  const ascender = s16(buf, hhea + 4), descender = s16(buf, hhea + 6);
  const numHMetrics = u16(buf, hhea + 34);
  const numGlyphs = u16(buf, tabs.maxp.off + 4);
  const hm = tabs.hmtx.off;
  const adv = [];
  for (let i = 0; i < numHMetrics; i++) adv.push(u16(buf, hm + 4 * i));
  const advOf = (gid) => (gid < numHMetrics ? adv[gid] : (adv[numHMetrics - 1] || 0));
  const cm = tabs.cmap.off;
  const nSub = u16(buf, cm + 2);
  let best = null;
  for (let i = 0; i < nSub; i++) {
    const pid = u16(buf, cm + 4 + 8 * i);
    const off = u32(buf, cm + 8 + 8 * i);
    const fmt = u16(buf, cm + off);
    if (fmt === 4 && (pid === 3 || pid === 0)) best = cm + off;
  }
  if (!best) throw new Error('no cmap format 4');
  const segX2 = u16(buf, best + 6);
  const seg = segX2 / 2;
  const endO = best + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
  const gidOf = (cp) => {
    for (let i = 0; i < seg; i++) {
      const end = u16(buf, endO + 2 * i);
      if (cp > end) continue;
      const start = u16(buf, startO + 2 * i);
      if (cp < start) return 0;
      const delta = s16(buf, deltaO + 2 * i);
      const ro = u16(buf, rangeO + 2 * i);
      if (ro === 0) return (cp + delta) & 0xffff;
      const gi = rangeO + 2 * i + ro + 2 * (cp - start);
      const g = u16(buf, gi);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
  return { buf, unitsPerEm, bbox, ascender, descender, numGlyphs, advOf, gidOf };
}

const AR = {
  '\u0621': [0xFE80, 0xFE80, 0, 0],
  '\u0622': [0xFE81, 0xFE82, 0, 0],
  '\u0623': [0xFE83, 0xFE84, 0, 0],
  '\u0624': [0xFE85, 0xFE86, 0, 0],
  '\u0625': [0xFE87, 0xFE88, 0, 0],
  '\u0626': [0xFE89, 0xFE8A, 0xFE8B, 0xFE8C],
  '\u0627': [0xFE8D, 0xFE8E, 0, 0],
  '\u0628': [0xFE8F, 0xFE90, 0xFE91, 0xFE92],
  '\u0629': [0xFE93, 0xFE94, 0, 0],
  '\u062A': [0xFE95, 0xFE96, 0xFE97, 0xFE98],
  '\u062B': [0xFE99, 0xFE9A, 0xFE9B, 0xFE9C],
  '\u062C': [0xFE9D, 0xFE9E, 0xFE9F, 0xFEA0],
  '\u062D': [0xFEA1, 0xFEA2, 0xFEA3, 0xFEA4],
  '\u062E': [0xFEA5, 0xFEA6, 0xFEA7, 0xFEA8],
  '\u062F': [0xFEA9, 0xFEAA, 0, 0],
  '\u0630': [0xFEAB, 0xFEAC, 0, 0],
  '\u0631': [0xFEAD, 0xFEAE, 0, 0],
  '\u0632': [0xFEAF, 0xFEB0, 0, 0],
  '\u0633': [0xFEB1, 0xFEB2, 0xFEB3, 0xFEB4],
  '\u0634': [0xFEB5, 0xFEB6, 0xFEB7, 0xFEB8],
  '\u0635': [0xFEB9, 0xFEBA, 0xFEBB, 0xFEBC],
  '\u0636': [0xFEBD, 0xFEBE, 0xFEBF, 0xFEC0],
  '\u0637': [0xFEC1, 0xFEC2, 0xFEC3, 0xFEC4],
  '\u0638': [0xFEC5, 0xFEC6, 0xFEC7, 0xFEC8],
  '\u0639': [0xFEC9, 0xFECA, 0xFECB, 0xFECC],
  '\u063A': [0xFECD, 0xFECE, 0xFECF, 0xFED0],
  '\u0640': [0x0640, 0x0640, 0x0640, 0x0640],
  '\u0641': [0xFED1, 0xFED2, 0xFED3, 0xFED4],
  '\u0642': [0xFED5, 0xFED6, 0xFED7, 0xFED8],
  '\u0643': [0xFED9, 0xFEDA, 0xFEDB, 0xFEDC],
  '\u0644': [0xFEDD, 0xFEDE, 0xFEDF, 0xFEE0],
  '\u0645': [0xFEE1, 0xFEE2, 0xFEE3, 0xFEE4],
  '\u0646': [0xFEE5, 0xFEE6, 0xFEE7, 0xFEE8],
  '\u0647': [0xFEE9, 0xFEEA, 0xFEEB, 0xFEEC],
  '\u0648': [0xFEED, 0xFEEE, 0, 0],
  '\u0649': [0xFEEF, 0xFEF0, 0, 0],
  '\u064A': [0xFEF1, 0xFEF2, 0xFEF3, 0xFEF4],
};
const LAM_ALEF = { '\u0622': [0xFEF5, 0xFEF6], '\u0623': [0xFEF7, 0xFEF8], '\u0625': [0xFEF9, 0xFEFA], '\u0627': [0xFEFB, 0xFEFC] };
const HARAKAT = /[\u064B-\u0652\u0670]/;
const isArabic = (ch) => /[\u0600-\u06FF]/.test(ch);

function shapeArabic(text) {
  const src = Array.from(String(text || ''));
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (!isArabic(ch)) { out.push(ch); continue; }
    if (HARAKAT.test(ch)) { out.push(ch); continue; }
    if (ch === '\u0644' && i + 1 < src.length && LAM_ALEF[src[i + 1]]) {
      const next = src[i + 1];
      let after = null;
      for (let k = i + 2; k < src.length; k++) { if (HARAKAT.test(src[k])) continue; after = src[k]; break; }
      const joinsAfter = after && AR[after] && (AR[after][2] || AR[after][3]);
      const forms = LAM_ALEF[next];
      out.push(String.fromCharCode(joinsAfter ? forms[1] : forms[0]));
      i++;
      continue;
    }
    const forms = AR[ch];
    if (!forms) { out.push(ch); continue; }
    let prev = null, next = null;
    for (let k = i - 1; k >= 0; k--) { if (HARAKAT.test(src[k])) continue; prev = src[k]; break; }
    for (let k = i + 1; k < src.length; k++) { if (HARAKAT.test(src[k])) continue; next = src[k]; break; }
    const prevJoins = prev && AR[prev] && (AR[prev][2] || AR[prev][3]);
    const nextJoins = next && AR[next] && (AR[next][2] || AR[next][3]);
    let code = forms[0];
    if (prevJoins && forms[3] && nextJoins) code = forms[3];
    else if (prevJoins && forms[1]) code = forms[1];
    else if (nextJoins && forms[2]) code = forms[2];
    out.push(String.fromCharCode(code));
  }
  return out.join('');
}

function tokensOf(line) {
  const parts = [];
  let cur = '', curAr = null;
  for (const ch of Array.from(line)) {
    const isAr = isArabic(ch);
    if (curAr === null) { curAr = isAr; cur = ch; continue; }
    if (isAr === curAr) cur += ch;
    else { parts.push({ ar: curAr, s: cur }); cur = ch; curAr = isAr; }
  }
  if (cur) parts.push({ ar: curAr, s: cur });
  const toks = [];
  for (const p of parts) {
    for (const seg of p.s.split(/(\s+)/)) { if (seg.length) toks.push({ ar: p.ar, s: seg }); }
  }
  return toks;
}

function reverseRuns(line) {
  const toks = tokensOf(line);
  const out = [];
  for (let i = toks.length - 1; i >= 0; i--) out.push(toks[i].s);
  return out.join('');
}

function visual(line) {
  const parts = [];
  let cur = '', curAr = null;
  for (const ch of Array.from(String(line))) {
    const isAr = isArabic(ch);
    if (curAr === null) { curAr = isAr; cur = ch; continue; }
    if (isAr === curAr) cur += ch;
    else { parts.push({ ar: curAr, s: cur }); cur = ch; curAr = isAr; }
  }
  if (cur) parts.push({ ar: curAr, s: cur });
  const out = [];
  for (const p of parts) {
    if (p.ar) out.push(Array.from(shapeArabic(p.s)).reverse().join(''));
    else out.push(p.s);
  }
  return out.reverse().join('');
}

function buildPDF(opts) {
  const font = parseTTF(opts.fontBytes);
  const PAGE_W = 595, PAGE_H = 842, M = 48;
  const pages = [];
  let cur = null;
  let y = 0;
  const used = new Set();
  const gidFor = (cp) => { let g = font.gidOf(cp); if (!g) g = font.gidOf(0x20) || 1; return g; };
  const enc = (str) => {
    let hex = '';
    for (const ch of Array.from(str)) { const g = gidFor(ch.codePointAt(0)); used.add(g); hex += g.toString(16).padStart(4, '0'); }
    return hex;
  };
  const widthOf = (str, size) => {
    let w = 0;
    for (const ch of Array.from(str)) w += font.advOf(gidFor(ch.codePointAt(0)));
    return (w / font.unitsPerEm) * size;
  };
  const newPage = () => { cur = { ops: [] }; pages.push(cur); y = PAGE_H - M; };
  newPage();
  const drawAt = (vis, size, x, gray) => {
    cur.ops.push('BT /F1 ' + size + ' Tf ' + (gray == null ? 0 : gray) + ' g ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td <' + enc(vis) + '> Tj ET');
  };
  const wrap = (text, size, maxW) => {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const w of words) {
      const cand = line ? line + ' ' + w : w;
      if (widthOf(visual(cand), size) <= maxW) line = cand;
      else { if (line) lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    return lines;
  };
  const para = (text, size, o) => {
    const opts2 = o || {};
    const lh = Math.round(size * 1.65);
    for (const ln of wrap(text, size, PAGE_W - 2 * M)) {
      if (y < M + lh) newPage();
      const vis = visual(ln);
      const w = widthOf(vis, size);
      const x = opts2.align === 'right' ? PAGE_W - M - w : M;
      drawAt(vis, size, x, opts2.gray);
      y -= lh;
    }
  };
  for (const block of opts.doc) {
    if (block.type === 'title') { y -= 8; para(block.text, 21, { align: 'right' }); y -= 8; }
    else if (block.type === 'h2') { y -= 10; para(block.text, 14.5, { align: 'right' }); y -= 2; }
    else if (block.type === 'p') { para(block.text, 11, { align: 'right' }); y -= 5; }
    else if (block.type === 'li') { para('- ' + block.text, 11, { align: 'right' }); }
    else if (block.type === 'src') { para(block.text, 9, { align: 'right', gray: 0.25 }); }
    else if (block.type === 'space') { y -= 8; }
    else if (block.type === 'pagebreak') { newPage(); }
  }
  // page numbers (drawn into each page's own stream)
  for (let i = 0; i < pages.length; i++) {
    const label = 'ØµÙØ­Ø© ' + (i + 1) + ' ÙÙ ' + pages.length;
    const vis = visual(label);
    const w = widthOf(vis, 8.5);
    const x = (PAGE_W - w) / 2;
    pages[i].ops.push('BT /F1 8.5 Tf 0.45 g ' + x.toFixed(2) + ' 26.00 Td <' + enc(vis) + '> Tj ET');
  }
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const fontFileId = add('PENDING');
  const descriptorId = add('PENDING');
  const cidFontId = add('PENDING');
  const type0Id = add('PENDING');
  const pagesId = add('PENDING');
  const contentIds = pages.map((p) => {
    const stream = p.ops.join('\n');
    return add('<< /Length ' + Buffer.byteLength(stream, 'latin1') + ' >>\nstream\n' + stream + '\nendstream');
  });
  const pageIds = pages.map((p, i) => add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] /Resources << /Font << /F1 ' + type0Id + ' 0 R >> >> /Contents ' + contentIds[i] + ' 0 R >>'));
  objs[pagesId - 1] = '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') + '] >>';
  objs[fontFileId - 1] = '<< /Length ' + font.buf.length + ' /Length1 ' + font.buf.length + ' >>\nstream\n' + font.buf.toString('latin1') + '\nendstream';
  objs[descriptorId - 1] = '<< /Type /FontDescriptor /FontName /Amiri /Flags 4 /FontBBox [' + font.bbox.join(' ') + '] /ItalicAngle 0 /Ascent ' + font.ascender + ' /Descent ' + font.descender + ' /CapHeight 700 /StemV 80 /FontFile2 ' + fontFileId + ' 0 R >>';
  const widths = [...used].sort((a, b) => a - b).map((g) => g + ' [' + font.advOf(g) + ']').join(' ');
  objs[cidFontId - 1] = '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Amiri /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + descriptorId + ' 0 R /DW 1000 /W [' + widths + '] /CIDToGIDMap /Identity >>';
  objs[type0Id - 1] = '<< /Type /Font /Subtype /Type0 /BaseFont /Amiri /Encoding /Identity-H /DescendantFonts [' + cidFontId + ' 0 R] >>';
  const catalogId = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += (i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n';
  }
  const xref = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  for (const o of offsets) out += String(o).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalogId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}

// ===== v226: ØªÙØ±ÙØ± Ø¨Ø­Ø« Ø¹ÙÙÙ -> PDF Ø¹Ø±Ø¨Ù =====
// Ø§ÙÙØ­Ø±Ù ÙÙÙ Ø¯Ù Ø¨ÙØ¨ÙÙ ÙÙÙ PDF Ø¹Ø±Ø¨Ù (Ø­Ø±ÙÙ ÙÙØµÙÙØ©Ø ÙÙ Ø§ÙÙÙÙÙØ Ø®Ø· ÙØ¶ÙÙÙ).
const LAST_PDF = { name: '', buf: null, at: 0 };
const PDF_FONT_URL = 'https://fonts.gstatic.com/s/amiri/v30/J7aRnpd8CGxBHqUp.ttf';
let PDF_FONT_BUF = null;
async function pdfFontBuffer() {
  if (PDF_FONT_BUF) return PDF_FONT_BUF;
  const r = await fetch(PDF_FONT_URL);
  if (!r.ok) throw new Error('font http ' + r.status);
  PDF_FONT_BUF = Buffer.from(await r.arrayBuffer());
  console.log('[pdf] font cached ' + PDF_FONT_BUF.length + ' bytes');
  return PDF_FONT_BUF;
}

const RESEARCH_TRIGGER = /(?:^|\s)(?:ØªÙØ±ÙØ±|Ø¨Ø­Ø«\s+Ø¹ÙÙÙ|Ø§Ø¨Ø­Ø«\s+Ø¨Ø¹ÙÙ|Ø¯Ø±Ø§Ø³Ù|Ø¯Ø±Ø§Ø³Ø©)(?:\s|$)/;
function isResearchAsk(t) {
  const n = norm(String(t || ''));
  if (!n) return false;
  if (/(?:ØªÙØ±ÙØ±|Ø¨Ø­Ø« Ø¹ÙÙÙ|Ø§Ø¨Ø­Ø« Ø¨Ø¹ÙÙ|Ø¯Ø±Ø§Ø³Ù|Ø¯Ø±Ø§Ø³Ø©)\s*(?:Ø¹Ù|Ø­ÙÙ|ÙÙ|Ø¹ÙÙ)/.test(n)) return true;
  return /pdf/.test(n) && /(?:ØªÙØ±ÙØ±|Ø¨Ø­Ø«|Ø¯Ø±Ø§Ø³Ù|Ø¯Ø±Ø§Ø³Ø©)/.test(n);
}
function researchTopic(t) {
  return String(t || '')
    .replace(/^(?:ÙØ§\s+)?(?:ÙÙØ«\s*)?/i, '')
    .replace(/^(?:Ø§Ø¹ÙÙ|Ø§Ø¹ÙÙÙÙ|Ø§Ø¹ÙÙ\s+ÙÙ|Ø§Ø¨ÙÙ|Ø§Ø¨ÙÙÙÙ|Ø¬ÙØ²|Ø¬ÙØ²ÙÙ|Ø§ÙØªØ¨|Ø§ÙØªØ¨ÙÙ|Ø¹Ø§ÙØ²|ÙØ­ØªØ§Ø¬|ÙÙÙÙ)\s*/i, '')
    .replace(/^(?:ØªÙØ±ÙØ±|Ø¨Ø­Ø«\s+Ø¹ÙÙÙ|Ø¨Ø­Ø«|Ø¯Ø±Ø§Ø³Ù|Ø¯Ø±Ø§Ø³Ø©)\s*/i, '')
    .replace(/^(?:Ø¹Ù|Ø­ÙÙ|ÙÙ|Ø¹ÙÙ)\s*/, '')
    .replace(/\s*(?:ÙØ§Ø¨Ø¹ØªÙÙÙÙ|ÙØ§Ø¨Ø¹ØªÙ|ÙÙ\s+pdf|pdf|ÙÙÙÙ|Ø¹ÙÙ\s+Ø§ÙÙØ§ØªØ³)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const TIER_OF_HOST = (host) => {
  try { return tierOf(host); } catch (e) { return 1; }
};
function credRank(u) {
  const h = (() => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
  let s = 0;
  if (/(^|\.)(gov|gov\.eg|gov\.uk)$/.test(h)) s += 5;
  if (/(^|\.)(edu|ac\.[a-z]{2})$/.test(h)) s += 4;
  if (/(imf|worldbank|world-bank|bis\.org|oecd|unctad|capmas|cbÐµ|centralbank|elstat)/i.test(h)) s += 4;
  if (/(reuters|ft\.com|bloomberg|economist|wsj|apnews)/i.test(h)) s += 3;
  if (/(ahram|masrawy|enterprise|dailynewsegypt|zawya|asharq|alarabiya)/i.test(h)) s += 2;
  if (/(medium\.com|blogspot|wordpress\.com|quora|reddit|facebook|tiktok|youtube)/i.test(h)) s -= 3;
  if (/\/(category|tag|section|topics?|archive)\//i.test(u)) s -= 2;
  return s;
}

function uniqSources(list) {
  const seen = new Set(), out = [];
  for (const s of list) {
    const u = String((s && s.url) || '').split('#')[0];
    if (!u || seen.has(u)) continue;
    seen.add(u);
    out.push(Object.assign({}, s, { url: u, cred: credRank(u) }));
  }
  return out.sort((a, b) => (b.cred - a.cred));
}

function splitSentences(text) {
  return String(text || '').split(/(?<=[.!?Ø])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
}

// ÙÙ Ø±ÙÙ ÙÙ Ø§ÙØªÙØ±ÙØ± ÙØ§Ø²Ù ÙÙÙÙ ÙÙ ÙØµ ÙØµØ¯Ø± ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ Ø¬ÙØ¨Ù
function figureCheck(text, sources) {
  const nums = (String(text).match(/\d[\d.,]*/g) || []).map((x) => x.replace(/[.,]$/, ''));
  if (!nums.length) return { ok: true, missing: [] };
  const hay = sources.map((s) => String(s.text || '') + ' ' + String(s.title || '')).join(' ');
  const missing = [];
  for (const n of nums) {
    const plain = n.replace(/,/g, '');
    const variants = [n, plain, n.replace('.', ','), plain.replace(/(\d)(?=(\d{3})+$)/g, '$1,')];
    const hit = variants.some((v) => v && hay.includes(v));
    if (!hit) missing.push(n);
  }
  return { ok: missing.length === 0, missing };
}

async function researchQueries(topic) {
  const sys = 'Ø¥ÙØª Ø¨Ø§Ø­Ø«. ÙØ§Øª Ø£Ø³Ø¦ÙØ© ÙØ±Ø¹ÙØ© ÙØ§Ø³ØªØ¹ÙØ§ÙØ§Øª Ø¨Ø­Ø«. Ø±Ø¯ Ø¨Ù JSON Ø¨Ø³ Ø¨Ø§ÙØ´ÙÙ: {"sub":["..."],"queries":["..."]} ÙÙ ØºÙØ± Ø£Ù ÙÙØ§Ù ØªØ§ÙÙ.';
  const ask = 'Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\nØ§ÙØªØ¨ 6 Ø£Ø³Ø¦ÙØ© ÙØ±Ø¹ÙØ© Ù24 Ø§Ø³ØªØ¹ÙØ§Ù Ø¨Ø­Ø« ÙØªÙÙØ¹ ÙØºØ·ÙØ§ Ø§ÙÙÙØ¶ÙØ¹ ÙÙ Ø²ÙØ§ÙØ§ ÙØ®ØªÙÙØ©. ÙØ§Ø²Ù ÙÙÙÙ ÙÙÙÙ: (1) Ø§Ø³ØªØ¹ÙØ§ÙØ§Øª Ø¹Ø±Ø¨Ù Ø¹Ù Ø£Ø±ÙØ§Ù Ø±Ø³ÙÙØ©Ø (2) Ø§Ø³ØªØ¹ÙØ§ÙØ§Øª Ø¥ÙØ¬ÙÙØ²Ù ÙÙÙØ³ Ø§ÙÙÙØ¶ÙØ¹Ø (3) Ø§Ø³ØªØ¹ÙØ§ÙØ§Øª ÙÙÙØ§ site:capmas.gov.eg Ø£Ù site:cbe.org.eg Ø£Ù site:gov.egØ (4) site:imf.org Ù site:worldbank.org Ù site:reuters.comØ (5) Ø§Ø³ØªØ¹ÙØ§ÙØ§Øª Ø¹Ù Ø§ÙÙØ·Ø§Ø¹Ø§Øª ÙØ§ÙØ£Ø«Ø± Ø¹ÙÙ Ø§ÙØªØ´ØºÙÙ ÙØ§ÙØ£Ø³Ø¹Ø§Ø±Ø (6) Ø§Ø³ØªØ¹ÙØ§ÙØ§Øª Ø¹Ù Ø£Ø±ÙØ§Ù 2024 Ù2025 Ù2026.\nØ±Ø¯ Ø¨Ù JSON Ø¨Ø³: {"sub":["..."],"queries":["..."]}';
  let out = '';
  try { out = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[research] plan failed: ' + e.message); }
  let plan = null;
  try {
    const m = String(out || '').match(/\{[\s\S]*\}/);
    if (m) plan = JSON.parse(m[0]);
  } catch (e) { console.log('[research] plan parse failed'); }
  const queries = (plan && Array.isArray(plan.queries) ? plan.queries : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 26);
  const sub = (plan && Array.isArray(plan.sub) ? plan.sub : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 6);
  if (queries.length >= 4) return { queries: queries, sub: sub };
  const y = new Date().getFullYear();
  const fallback = [topic + ' ' + y, topic + ' ØªÙØ±ÙØ±', topic + ' Ø£Ø±ÙØ§Ù Ø±Ø³ÙÙØ©', topic + ' ' + (y - 1), topic + ' impact study', topic + ' statistics', topic + ' analysis'];
  return { queries: fallback, sub: sub };
}

async function gatherMany(queries) {
  const all = [];
  const batch = 4;
  for (let i = 0; i < queries.length; i += batch) {
    const slice = queries.slice(i, i + batch);
    const res = await Promise.all(slice.map((q) => gatherSources(q, 8).catch((e) => { console.log('[research] gather failed: ' + e.message); return null; })));
    for (const r of res) for (const s of ((r && r.sources) || [])) all.push(s);
    console.log('[research] gathered ' + all.length + ' so far (' + (i + slice.length) + '/' + queries.length + ' queries)');
  }
  const uniq = uniqSources(all);
  const perHost = new Map();
  const out = [];
  for (const s of uniq) {
    let h = '';
    try { h = new URL(s.url).hostname.replace(/^www\./, ''); } catch (e) { h = s.url; }
    const n = perHost.get(h) || 0;
    if (n >= 3) continue;
    perHost.set(h, n + 1);
    out.push(s);
    if (out.length >= 40) break;
  }
  console.log('[research] kept ' + out.length + ' after per-domain cap');
  return out;
}

async function writeReport(topic, sub, sources) {
  const lines = sources.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' â ' + s.url + '\n' + String(s.text || '').slice(0, 1400)).join('\n\n');
  const sys = [
    'Ø¥ÙØª Ø¨Ø§Ø­Ø« ÙØµØ±Ù Ø¨ÙÙØªØ¨ ØªÙØ±ÙØ± Ø¹Ø±Ø¨Ù ÙÙØ¸Ù ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ØªØ­Øª Ø¨Ø³.',
    'ÙÙÙÙØ¹ Ø£Ù Ø±ÙÙ ÙØ´ ÙÙØ¬ÙØ¯ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±. ÙÙ Ø±ÙÙ Ø¬ÙØ¨Ù Ø±ÙÙ ÙØµØ¯Ø±Ù Ø¨Ø§ÙØ´ÙÙ [3]. ÙÙÙÙØ¹ ØªØ³ØªØ´ÙØ¯ Ø¨ÙÙÙÙØ¨ÙØ¯ÙØ§.',
    'ÙÙ Ø­Ø§Ø¬Ø© ÙØ´ ÙØªØ£ÙØ¯ ÙÙÙØ§Ø Ø§ÙØªØ¨ Ø¥ÙÙØ§ ØªÙØ¯ÙØ± ÙØ³ÙØ¨ÙØ§ ÙÙ ØºÙØ± Ø±ÙÙ Ø£Ù Ø´ÙÙÙØ§.',
    'ÙÙÙÙØ¹ ØªÙØªØ¨ Â«Ø§ÙÙØµØ¯Ø±Â» Ø¬ÙÙ Ø§ÙÙØµØ ÙÙÙÙÙØ¹ Ø¬Ø¯Ø§ÙÙ ÙØ§Ø±ÙØ¯Ø§ÙÙØ ÙÙÙÙÙØ¹ **.',
    'Ø±Ø¯ Ø¨Ù JSON Ø¨Ø³ Ø¨Ø§ÙØ´ÙÙ: {"title":"...","summary":["Ø¬ÙÙØ©","Ø¬ÙÙØ©"],"sections":[{"h":"Ø¹ÙÙØ§Ù","p":["ÙÙØ±Ø©","ÙÙØ±Ø©"],"b":["ÙÙØ·Ø©","ÙÙØ·Ø©"]}],"sources_used":[1,2,3]}',
  ].join(' ');
  const ask = 'Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\n' + (sub && sub.length ? 'Ø§ÙØ£Ø³Ø¦ÙØ© Ø§ÙÙØ±Ø¹ÙØ©: ' + sub.join(' | ') + '\n' : '') +
    'Ø§ÙØªØ¨: Ø¹ÙÙØ§ÙØ ÙÙØ®Øµ ØªÙÙÙØ°Ù ÙÙ 5 Ø¬ÙÙØ Ù7 Ø¥ÙÙ 9 Ø£ÙØ³Ø§Ù (ÙÙ ÙØ³Ù Ø¹ÙÙØ§Ù + 3 Ø¥ÙÙ 5 ÙÙØ±Ø§Øª + ÙÙØ§Ø· ÙÙ ÙÙÙØ¯)Ø Ø¨Ø¥Ø¬ÙØ§ÙÙ ÙØ´ Ø£ÙÙ ÙÙ 1200 ÙÙÙØ©. ØºØ·ÙÙ: Ø§ÙØ£Ø±ÙØ§Ù Ø§ÙØ±Ø³ÙÙØ©Ø Ø§ÙØ£Ø«Ø± Ø¹ÙÙ Ø§ÙØªÙÙÙÙ ÙØ§ÙØªØ´ØºÙÙ ÙØ§ÙØ£Ø³Ø¹Ø§Ø±Ø Ø§ÙÙØ·Ø§Ø¹Ø§Øª Ø§ÙØ£ÙØ«Ø± ØªØ£Ø«Ø±ÙØ§Ø Ø§ÙÙÙØ§Ø±ÙØ© Ø§ÙØ¯ÙÙÙØ©Ø Ø§ÙØªÙÙØ¹Ø§ØªØ ÙÙØ§ ÙÙÙØµ ÙÙ Ø§ÙØ¨ÙØ§ÙØ§Øª.\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + lines;
  let out = '';
  try { out = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[research] write failed: ' + e.message); }
  let doc = null;
  try {
    const m = String(out || '').match(/\{[\s\S]*\}/);
    if (m) doc = JSON.parse(m[0]);
  } catch (e) { console.log('[research] write parse failed'); }
  if (!doc && GROQ_KEY) {
    try {
      const g = await askGroq(ask, sys);
      const m2 = String(g || '').match(/\{[\s\S]*\}/);
      if (m2) doc = JSON.parse(m2[0]);
      if (doc) console.log('[research] written by groq');
    } catch (e) { console.log('[research] groq write failed: ' + e.message); }
  }
  return doc;
}

// v227: ÙÙ Ø§ÙÙÙØ¯ÙÙ Ø±Ø¬ÙØ¹ JSON ÙÙØ³ÙØ±Ø Ø¨ÙØ·ÙØ¨ Ø§ÙØªÙØ±ÙØ± ÙØµ Ø¹Ø§Ø¯Ù Ø¨Ø£ÙØ³Ø§Ù Â«## Â» ÙØ¨ÙÙØ³ÙÙÙ
async function writeReportPlain(topic, sub, sources) {
  const lines = sources.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' â ' + s.url + '\n' + String(s.text || '').slice(0, 1200)).join('\n\n');
  const sys = 'Ø¥ÙØª Ø¨Ø§Ø­Ø« ÙØµØ±Ù. Ø§ÙØªØ¨ ØªÙØ±ÙØ± Ø¹Ø±Ø¨Ù ÙÙØ¸Ù ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ØªØ­Øª Ø¨Ø³. ÙÙÙÙØ¹ Ø£Ù Ø±ÙÙ ÙØ´ ÙÙØ¬ÙØ¯ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±Ø ÙÙÙ Ø±ÙÙ Ø¬ÙØ¨Ù [Ø±ÙÙ Ø§ÙÙØµØ¯Ø±]. ÙÙÙÙØ¹ ** ÙÙÙÙÙØ¹ Ø¬Ø¯Ø§ÙÙ ÙØ§Ø±ÙØ¯Ø§ÙÙ.';
  const ask = 'Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\n' + (sub && sub.length ? 'Ø§ÙØ£Ø³Ø¦ÙØ© Ø§ÙÙØ±Ø¹ÙØ©: ' + sub.join(' | ') + '\n' : '') +
    'Ø§ÙØªØ¨ Ø§ÙØªÙØ±ÙØ± ÙØ¯Ù Ø¨Ø§ÙØ¸Ø¨Ø·:\nØ§ÙØ³Ø·Ø± Ø§ÙØ£ÙÙ: Ø§ÙØ¹ÙÙØ§Ù\nØ«Ù Â«## Ø§ÙÙÙØ®Øµ Ø§ÙØªÙÙÙØ°ÙÂ» Ø«Ù 5 Ø¬ÙÙ ÙÙ ÙØ§Ø­Ø¯Ø© ÙÙ Ø³Ø·Ø±.\nØ«Ù 7 Ø¥ÙÙ 9 Ø£ÙØ³Ø§ÙØ ÙÙ ÙØ³Ù ÙØ¨Ø¯Ø£ Ø¨Ø³Ø·Ø± Â«## Ø¹ÙÙØ§Ù Ø§ÙÙØ³ÙÂ» ÙØ¨Ø¹Ø¯Ù 3 Ø¥ÙÙ 5 ÙÙØ±Ø§ØªØ ÙÙÙ ÙÙØ±Ø© Ø³Ø·Ø± ÙÙÙØµÙØ ÙØ§ÙØ¥Ø¬ÙØ§ÙÙ ÙØ´ Ø£ÙÙ ÙÙ 1200 ÙÙÙØ©. ØºØ·ÙÙ Ø§ÙØ£Ø±ÙØ§Ù Ø§ÙØ±Ø³ÙÙØ©Ø Ø§ÙØ£Ø«Ø± Ø¹ÙÙ Ø§ÙØªÙÙÙÙ ÙØ§ÙØªØ´ØºÙÙØ Ø§ÙÙØ·Ø§Ø¹Ø§ØªØ Ø§ÙÙÙØ§Ø±ÙØ© Ø§ÙØ¯ÙÙÙØ©Ø ÙØ§ÙØªÙÙØ¹Ø§Øª.\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + lines;
  let txt = '';
  try { txt = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[research] plain write failed: ' + e.message); }
  if (!txt && GROQ_KEY) { try { txt = await askGroq(ask, sys); } catch (e) { console.log('[research] plain groq failed: ' + e.message); } }
  txt = String(txt || '').replace(/\*\*/g, '').trim();
  if (!txt) return null;
  const out = { title: '', summary: [], sections: [] };
  let cur = null, first = true;
  for (const raw of txt.split('\n')) {
    const ln = raw.trim();
    if (!ln) continue;
    if (ln.startsWith('##')) {
      const h = ln.replace(/^#+\s*/, '').trim();
      if (/Ø§ÙÙÙØ®Øµ/.test(h)) { cur = { h: 'Ø§ÙÙÙØ®Øµ Ø§ÙØªÙÙÙØ°Ù', p: [], b: [] }; out.sections.push(cur); }
      else { cur = { h: h, p: [], b: [] }; out.sections.push(cur); }
      continue;
    }
    if (first && !cur) { out.title = ln; first = false; continue; }
    first = false;
    if (!cur) { cur = { h: 'ÙØ¸Ø±Ø© Ø¹Ø§ÙØ©', p: [], b: [] }; out.sections.push(cur); }
    if (/^[-â¢*]\s+/.test(ln)) cur.b.push(ln.replace(/^[-â¢*]\s+/, ''));
    else cur.p.push(ln);
  }
  if (!out.title) out.title = topic;
  if (!out.sections.length) return null;
  return out;
}

async function researchReport(topic, cid, opts) {
  const dry = !!(opts && opts.dry);
  if (!dry) try { await send(cid, 'ØªÙØ§ÙØ Ø¨Ø¬ÙØ² ØªÙØ±ÙØ± Ø¹Ù Â«' + String(topic).slice(0, 80) + 'Â» â Ø¨Ø¬ÙØ¹ Ø§ÙÙØµØ§Ø¯Ø± ÙØ£ÙØªØ¨ÙØ ÙØ³ØªØºØ±Ù Ø´ÙÙØ© ÙÙØªÙØ§ÙÙ Ø§ÙÙÙÙ ÙÙØ§.', { fast: true }); }
  catch (e) { console.log('[research] ack failed: ' + e.message); try { await new Promise((r) => setTimeout(r, 1500)); await send(cid, 'ØªÙØ§ÙØ Ø¨Ø¬ÙØ² Ø§ÙØªÙØ±ÙØ± â ÙØ³ØªØºØ±Ù Ø´ÙÙØ© ÙØ§ÙÙÙÙ ÙÙÙØµÙÙ ÙÙØ§.', { fast: true }); } catch (e2) { console.log('[research] ack retry failed: ' + e2.message); } }
  const plan = await researchQueries(topic);
  console.log('[research] topic Â«' + topic.slice(0, 60) + 'Â» queries=' + plan.queries.length);
  let sources = await gatherDeep(topic);
  sources = await fetchPages(sources);
  console.log('[research] usable sources=' + sources.length);
  if (sources.length < 4) return 'ÙØ´ ÙØ§ÙÙ ÙØµØ§Ø¯Ø± ÙÙØ§ÙØ© ÙÙÙÙØ¶ÙØ¹ Ø¯Ù Ø¯ÙÙÙØªÙ. Ø¬Ø±ÙØ¨ ØªØµÙØºÙ Ø£ÙØ³Ø¹ Ø´ÙÙØ© ÙØ£ÙØ§ Ø£Ø¹ÙØ¯.';
  const top = sources.slice(0, 40);
  let doc = await writeReport(topic, plan.sub, top);
  if (!doc || !doc.sections || !doc.sections.length) { console.log('[research] json writer failed, plain fallback'); doc = await writeReportPlain(topic, plan.sub, top); }
  if (!doc || !doc.sections || !doc.sections.length) return 'Ø¬ÙØ¹Øª Ø§ÙÙØµØ§Ø¯Ø± Ø¨Ø³ ÙØ´ ÙØ§Ø¯Ø± Ø£ÙØªØ¨ Ø§ÙØªÙØ±ÙØ± Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.';
  // ØªØ­ÙÙ: ÙÙ Ø±ÙÙ ÙØ§Ø²Ù ÙÙÙÙ ÙÙ ÙØµØ¯Ø± ÙØ°ÙÙØ±
  const dropped = [];
  const check = (txt) => {
    const f = figureCheck(txt, top);
    if (f.ok) return txt;
    const kept = splitSentences(txt).filter((sn) => figureCheck(sn, top).ok);
    dropped.push(f.missing.join(','));
    return kept.join(' ');
  };
  const blocks = [];
  const seenBlock = new Set();
  const pushOnce = (type, text) => {
    const key = type + '|' + String(text).replace(/\s+/g, ' ').trim().slice(0, 120);
    if (seenBlock.has(key)) { console.log('[research] dropped a repeated block: ' + String(text).slice(0, 40)); return; }
    seenBlock.add(key);
    blocks.push({ type: type, text: String(text) });
  };
  blocks.push({ type: 'title', text: String(doc.title || topic) });
  blocks.push({ type: 'h2', text: 'Ø§ÙÙÙØ®Øµ Ø§ÙØªÙÙÙØ°Ù' });
  for (const s of (doc.summary || [])) { const t = check(s); if (t) pushOnce('p', t); }
  for (const sec of (doc.sections || [])) {
    pushOnce('h2', String(sec.h || ''));
    for (const p of (sec.p || [])) { const t = check(p); if (t) pushOnce('p', t); }
    for (const b of (sec.b || [])) { const t = check(b); if (t) pushOnce('li', t); }
  }
  blocks.push({ type: 'h2', text: 'Ø§ÙÙØµØ§Ø¯Ø±' });
  top.forEach((s, i) => {
    let shown = String(s.url); try { shown = decodeURIComponent(shown); } catch (e) {}
    blocks.push({ type: 'src', text: '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' â ' + shown });
  });
  if (dropped.length) console.log('[research] dropped figures with no source: ' + dropped.slice(0, 6).join(' | '));
  const words = blocks.filter((b) => b.type === 'p' || b.type === 'li').reduce((n, b) => n + String(b.text).split(/\s+/).length, 0);
  const uniqSent = new Set();
  let totalSent = 0;
  for (const b of blocks) {
    if (b.type !== 'p' && b.type !== 'li') continue;
    for (const sn of splitSentences(b.text)) { totalSent++; uniqSent.add(sn.replace(/\s+/g, ' ').trim().slice(0, 70)); }
  }
  const dupRatio = totalSent ? 1 - (uniqSent.size / totalSent) : 0;
  console.log('[research] gate words=' + words + ' sources=' + top.length + ' dup=' + Math.round(dupRatio * 100) + '%');
  const hostCounts = new Map();
  for (const s of top) { const h = hostOfUrl(s.url); hostCounts.set(h, (hostCounts.get(h) || 0) + 1); }
  const biggest = Math.max(0, ...hostCounts.values());
  const share = top.length ? biggest / top.length : 1;
  console.log('[research] hosts=' + hostCounts.size + ' biggest share=' + Math.round(share * 100) + '%');
  if (words < 700 || top.length < 10 || dupRatio > 0.15 || share > 0.34) {
    console.log('[research] gate failed, nothing sent');
    return 'Ø¬ÙØ¹Øª ' + top.length + ' ÙØµØ¯Ø± ÙÙØªØ¨Øª ' + words + ' ÙÙÙØ©Ø ÙØ¯Ù ÙØ´ ÙÙØ§ÙØ© ÙØªÙØ±ÙØ± ÙØ­ØªØ±ÙØ ÙÙØ´ ÙØ¨Ø¹Øª ÙÙÙ ÙØ§ÙØµ. ÙØ¬Ø±Ø¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.';
  }
  let pdf = null;
  const fontBuf = await pdfFontBuffer();
  try { pdf = await pdfTokensEngine()(fontBuf, blocks); console.log('[pdf] token engine ok'); }
  catch (e) {
    console.log('[research] pdfkit failed, falling back to the built-in engine: ' + e.message);
    try { pdf = buildPDF({ fontBytes: fontBuf, doc: blocks }); } catch (e2) { console.log('[research] fallback engine failed: ' + e2.message); }
  }
  if (!pdf) return 'ÙØ´ ÙØ§Ø¯Ø± Ø£Ø·ÙØ¹ Ø§ÙÙÙÙ Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ Ø¨Ø¹Ø¯ Ø´ÙÙØ©.';
  const fname = 'ØªÙØ±ÙØ±-' + String(topic).replace(/[^\u0600-\u06FFa-zA-Z0-9 ]+/g, '').trim().slice(0, 30).replace(/\s+/g, '-') + '.pdf';
  const cap = String(doc.title || topic).slice(0, 120) + '\n' + top.length + ' ÙØµØ¯Ø± â ' + new Date().toLocaleDateString('ar-EG');
  try { LAST_PDF.name = fname; LAST_PDF.buf = pdf; LAST_PDF.at = Date.now(); if (!dry) await sendFileBytes(cid, pdf, fname, 'application/pdf', cap); }
  catch (e) { console.log('[research] send failed: ' + e.message); return 'Ø¬ÙØ²Øª Ø§ÙÙÙÙ Ø¨Ø³ ÙØ´ ÙØ§Ø¯Ø± Ø£Ø¨Ø¹ØªÙ Ø¯ÙÙÙØªÙØ Ø¬Ø±ÙØ¨ ØªØ§ÙÙ.'; }
  await audit(cid, String(topic).slice(0, 150), 'research_pdf', 'sources=' + top.length + ' pages=~' + Math.max(1, Math.round(pdf.length / 40000)));
  console.log('[research] pdf sent ' + pdf.length + ' bytes sources=' + top.length);
  return '';
}

// ===== v233: Ø·Ø¨Ø§Ø¹Ø© PDF Ø¹Ø±Ø¨Ù Ø¨Ùpdfkit + bidi-js (ØªØ´ÙÙÙ fontkitØ ØªØ±ØªÙØ¨ bidi-js) =====
function pdfkitEngine() {
  const PDFDocument = require('pdfkit');
  const bidi = require('bidi-js')();
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M;
  return async function build(fontBuffer, blocks) {
    const doc = new PDFDocument({ size: 'A4', margin: M, autoFirstPage: true, bufferPages: true });
    doc.registerFont('ar', fontBuffer);
    let y = M;
    const bottom = PAGE_H - M - 18;
    const ensure = (h) => { if (y + h > bottom) { doc.addPage(); y = M; } };
    const runsOf = (line) => {
      const levels = bidi.getEmbeddingLevels(line, 'rtl');
      const lv = levels.levels;
      const chars = Array.from(line);
      const out = [];
      let cur = '', curLvl = null;
      for (let i = 0; i < chars.length; i++) {
        let l = lv[i];
        const ch = chars[i];
        if (/\s/.test(ch) && curLvl !== null) l = curLvl;
        if (curLvl === null) { curLvl = l; cur = ch; continue; }
        if (l === curLvl) cur += ch;
        else { out.push({ s: cur, lvl: curLvl }); cur = ch; curLvl = l; }
      }
      if (cur) out.push({ s: cur, lvl: curLvl });
      return out;
    };
    const prep = (line) => {
      const parts = runsOf(line).map((r) => {
        const raw = r.s;
        const lead = /^\s/.test(raw) ? ' ' : '';
        const tail = /\s$/.test(raw) ? ' ' : '';
        const core = raw.trim();
        const body = (r.lvl % 2 === 1) ? core.split(/\s+/).reverse().join(' ') : core;
        return lead + body + tail;
      });
      for (let i = 1; i < parts.length; i++) { if (!/\s$/.test(parts[i - 1]) && !/^\s/.test(parts[i])) parts[i] = ' ' + parts[i]; }
      return parts.reverse();
    };
    const drawLine = (line, size) => {
      doc.font('ar').fontSize(size);
      const parts = prep(line);
      const widths = parts.map((p) => doc.widthOfString(p));
      const total = widths.reduce((a, b) => a + b, 0);
      let x = M + CW - total;
      for (let i = 0; i < parts.length; i++) { doc.text(parts[i], x, y, { lineBreak: false }); x += widths[i]; }
      y += size * 1.72;
    };
    const wrap = (text, size) => {
      doc.font('ar').fontSize(size);
      const words = String(text).split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      for (const w of words) {
        const cand = cur ? cur + ' ' + w : w;
        if (doc.widthOfString(cand) <= CW) cur = cand;
        else { if (cur) lines.push(cur); cur = w; }
      }
      if (cur) lines.push(cur);
      return lines;
    };
    const para = (text, size, gap) => {
      const lh = size * 1.72;
      for (const ln of wrap(text, size)) { ensure(lh); drawLine(ln, size); }
      y += gap == null ? 4 : gap;
    };
    for (const b of blocks) {
      if (b.type === 'title') { y += 6; ensure(40); para(b.text, 20, 10); }
      else if (b.type === 'h2') { y += 6; ensure(30); para(b.text, 14, 4); }
      else if (b.type === 'p') para(b.text, 11.5, 4);
      else if (b.type === 'li') para('- ' + b.text, 11.5, 2);
      else if (b.type === 'src') para(b.text, 8.5, 1);
      else if (b.type === 'space') y += (b.h || 6);
      else if (b.type === 'pagebreak') { doc.addPage(); y = M; }
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font('ar').fontSize(8).fillColor('#666');
      const label = 'ØµÙØ­Ø© ' + (i + 1) + ' ÙÙ ' + range.count;
      const w = doc.widthOfString(label);
      doc.text(label, M + (CW - w) / 2, PAGE_H - M - 8, { lineBreak: false });
      doc.fillColor('#000');
    }
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
    doc.end();
    return done;
  };
}

// ===== v235: Ø·Ø¨Ø§Ø¹Ø© PDF Ø¹Ø±Ø¨Ù â ÙÙÙØ© ÙÙÙØ© Ø¨ØªØ±ØªÙØ¨ Ø¨ØµØ±ÙØ ÙØ§ÙØªØ´ÙÙÙ ÙÙ fontkit =====
function pdfTokensEngine() {
  const PDFDocument = require('pdfkit');
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M, SPACE = 3.2;
  return async function build(fontBuffer, blocks) {
    const doc = new PDFDocument({ size: 'A4', margin: M, autoFirstPage: true, bufferPages: true });
    doc.registerFont('ar', fontBuffer);
    let y = M;
    const bottom = PAGE_H - M - 18;
    const ensure = (h) => { if (y + h > bottom) { doc.addPage(); y = M; } };
    const tokensOf = (line) => {
      const raw = String(line).trim().split(/\s+/).filter(Boolean);
      const out = [];
      for (const w of raw) {
        if (out.length && /^[Ø.:ØØ!]$/.test(w)) { out[out.length - 1] += w; continue; }
        out.push(w);
      }
      return out;
    };
    const widthOfLine = (toks, size) => {
      doc.font('ar').fontSize(size);
      let w = 0;
      for (const t of toks) w += doc.widthOfString(t);
      return w + SPACE * Math.max(0, toks.length - 1);
    };
    const wrap = (text, size) => {
      const toks = tokensOf(text);
      const lines = [];
      let cur = [];
      for (const t of toks) {
        const cand = cur.concat([t]);
        if (!cur.length || widthOfLine(cand, size) <= CW) cur = cand;
        else { lines.push(cur); cur = [t]; }
      }
      if (cur.length) lines.push(cur);
      return lines;
    };
    const drawLine = (toks, size) => {
      doc.font('ar').fontSize(size);
      const ordered = toks.slice().reverse();
      const widths = ordered.map((t) => doc.widthOfString(t));
      const total = widths.reduce((a, b) => a + b, 0) + SPACE * Math.max(0, ordered.length - 1);
      let x = M + CW - total;
      for (let i = 0; i < ordered.length; i++) {
        doc.text(ordered[i], x, y, { lineBreak: false });
        x += widths[i] + SPACE;
      }
      y += size * 1.72;
    };
    const para = (text, size, gap) => {
      for (const ln of wrap(text, size)) { ensure(size * 1.72); drawLine(ln, size); }
      y += gap == null ? 4 : gap;
    };
    for (const b of blocks) {
      if (b.type === 'title') { y += 6; ensure(40); para(b.text, 19, 10); }
      else if (b.type === 'h2') { y += 8; ensure(30); para(b.text, 13.5, 4); }
      else if (b.type === 'p') para(b.text, 11.5, 5);
      else if (b.type === 'li') para('- ' + b.text, 11.5, 2);
      else if (b.type === 'src') para(b.text, 8.5, 1);
      else if (b.type === 'space') y += (b.h || 6);
      else if (b.type === 'pagebreak') { doc.addPage(); y = M; }
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font('ar').fontSize(8).fillColor('#666');
      const label = 'ØµÙØ­Ø© ' + (i + 1) + ' ÙÙ ' + range.count;
      const w = doc.widthOfString(label);
      doc.text(label, M + (CW - w) / 2, PAGE_H - M - 8, { lineBreak: false });
      doc.fillColor('#000');
    }
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
    doc.end();
    return done;
  };
}

// ===== v236: Ø¨Ø­Ø« Ø¹ÙÙ ÙÙØ§ÙØ¹ ÙØ­Ø¯Ø¯Ø© + ÙØªØ­ Ø§ÙØµÙØ­Ø§Øª + ØªØ±ØªÙØ¨ Ø¨Ø§ÙÙØµØ¯Ø§ÙÙØ© =====
const RESEARCH_TARGETS = [
  { tier: 5, domains: ['cbe.org.eg', 'capmas.gov.eg', 'gov.eg', 'mof.gov.eg'] },
  { tier: 4, domains: ['imf.org', 'worldbank.org', 'oecd.org', 'bis.org', 'unctad.org'] },
  { tier: 3, domains: ['reuters.com', 'ft.com', 'bloomberg.com', 'enterprise.press', 'ahramonline.com', 'dailynewsegypt.com', 'zawya.com', 'asharqbusiness.com'] },
];
const isWikiUrl = (u) => /wikipedia\.org/i.test(String(u || ''));
function hostOfUrl(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return String(u || ''); } }
const isGnewsUrl = (u) => /news\.google\.com/i.test(String(u || ''));

async function gatherDeep(topic) {
  const y = new Date().getFullYear();
  const jobs = [];
  for (const g of RESEARCH_TARGETS) {
    jobs.push({ q: topic + ' ' + y, d: g.domains, tier: g.tier });
    jobs.push({ q: topic + ' ØªÙØ±ÙØ± Ø£Ø±ÙØ§Ù Ø¥Ø­ØµØ§Ø¡', d: g.domains, tier: g.tier });
    jobs.push({ q: topic + ' report statistics analysis', d: g.domains, tier: g.tier });
  }
  jobs.push({ q: topic + ' ' + y, d: null, tier: 2 });
  jobs.push({ q: topic + ' ' + (y - 1), d: null, tier: 2 });
  jobs.push({ q: topic + ' Egypt economy analysis', d: null, tier: 2 });
  const all = [];
  for (let i = 0; i < jobs.length; i += 3) {
    const batch = jobs.slice(i, i + 3);
    const res = await Promise.all(batch.map((x) => tavilySearch(x.q, 6, x.d).catch((e) => { console.log('[research] search failed: ' + e.message); return []; })));
    for (let k = 0; k < res.length; k++) for (const s of (res[k] || [])) all.push(Object.assign({}, s, { tier: batch[k].tier }));
    console.log('[research] wave ' + Math.min(i + 3, jobs.length) + '/' + jobs.length + ' raw=' + all.length);
  }
  if (!all.length) {
    console.log('[research] paid search returned nothing, switching to free discovery');
    const free = await freeDiscover(topic);
    for (const s of free) all.push(s);
    for (const seed of OFFICIAL_SEEDS) all.push({ url: seed.url, title: 'official page', text: '', tier: seed.tier, via: 'seed' });
  }
  const seen = new Set();
  const list = [];
  for (const s of all) {
    const u = String(s.url || '').split('#')[0];
    if (!u || seen.has(u) || isWikiUrl(u)) continue;
    seen.add(u);
    list.push(Object.assign({}, s, { url: u }));
  }
  list.sort((a, b) => (b.tier - a.tier) || (String(b.text || '').length - String(a.text || '').length));
  const cap = Math.max(3, Math.ceil(list.length / 3));
  const perHost = new Map();
  const out = [];
  for (const s of list) {
    const h = hostOfUrl(s.url);
    const n = perHost.get(h) || 0;
    if (n >= cap) continue;
    perHost.set(h, n + 1);
    out.push(s);
    if (out.length >= 26) break;
  }
  console.log('[research] candidates=' + out.length + ' hosts=' + perHost.size + ' cap=' + cap);
  return out;
}

async function fetchPages(list) {
  const out = [];
  for (let i = 0; i < list.length; i += 4) {
    const batch = list.slice(i, i + 4);
    const res = await Promise.all(batch.map(async (s) => {
      if (String(s.text || '').length > 1800) return s;
      let txt = '';
      const html = await fetchHtml(s.url, 9000).catch(() => null);
      if (html) { try { txt = htmlToText(html); } catch (e) { txt = ''; } }
      if (!txt || txt.length < 400) {
        const viaReader = await readerText(s.url);
        if (viaReader) { txt = viaReader; console.log('[research] read via reader: ' + hostOfUrl(s.url)); }
      }
      if (!txt || txt.length < 250) return null;
      return Object.assign({}, s, { text: String(txt).slice(0, 7000), fetched: true });
    }));
    for (const r of res) if (r) out.push(r);
    console.log('[research] fetched ' + out.length + '/' + list.length);
  }
  return out;
}

// ===== v237: Ø¨Ø­Ø« ÙØ¬Ø§ÙÙ Ø¨Ø¯ÙÙ ÙÙØ§ Tavily ÙÙÙÙ (Google News RSS + GDELT) =====
async function gnewsSearch(q) {
  try {
    const xml = await fetchText('https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ar&gl=EG&ceid=EG:ar', 12000);
    if (!xml) return [];
    const items = xml.split('<item>').slice(1, 11);
    return items.map((it) => {
      const g = (re) => { const m = it.match(re); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
      return { url: g(/<link>([\s\S]*?)<\/link>/), title: g(/<title>([\s\S]*?)<\/title>/), text: '', when: g(/<pubDate>([\s\S]*?)<\/pubDate>/), via: 'gnews' };
    }).filter((x) => x.url && x.title);
  } catch (e) { console.log('[research] gnews failed: ' + e.message); return []; }
}

async function gdeltSearch(q) {
  try {
    const url = 'https://api.gdeltproject.org/api/v2/doc/doc?query=' + encodeURIComponent(q) + '&mode=artlist&maxrecords=15&format=json&sort=datedesc';
    const txt = await fetchText(url, 12000);
    if (!txt || txt.trim().charAt(0) !== '{') { console.log('[research] gdelt no json'); return []; }
    const j = JSON.parse(txt);
    const arts = Array.isArray(j.articles) ? j.articles : [];
    return arts.map((a) => ({ url: String(a.url || ''), title: String(a.title || ''), text: '', when: String(a.seendate || ''), via: 'gdelt' })).filter((x) => x.url);
  } catch (e) { console.log('[research] gdelt failed: ' + e.message); return []; }
}

async function freeDiscover(topic) {
  const y = new Date().getFullYear();
  const qs = [topic + ' ' + y, topic + ' ØªÙØ±ÙØ±', topic + ' Egypt economy', topic + ' Ø£Ø±ÙØ§Ù Ø±Ø³ÙÙØ©'];
  const out = [];
  for (const q of qs) {
    const got = await gnewsSearch(q);
    for (const s of got) out.push(Object.assign({}, s, { tier: 3 }));
    await new Promise((r) => setTimeout(r, 800));
  }
  console.log('[research] gnews items=' + out.length);
  const g1 = await gdeltSearch(topic);
  await new Promise((r) => setTimeout(r, 5200));
  const g2 = await gdeltSearch(topic + ' ' + y);
  for (const s of g1.concat(g2)) out.push(Object.assign({}, s, { tier: 3 }));
  console.log('[research] free discovery total=' + out.length);
  return out;
}

// ===== v238: ÙØ±Ø§Ø¡Ø© Ø§ÙØµÙØ­Ø§Øª Ø¹Ø¨Ø± r.jina.ai (ÙØ¬Ø§ÙÙØ Ø¨ÙØ­ÙÙÙ Ø£Ù ØµÙØ­Ø© ÙÙØµ) + ØµÙØ­Ø§Øª Ø±Ø³ÙÙØ© Ø«Ø§Ø¨ØªØ© =====
async function readerText(url) {
  try {
    const txt = await fetchText('https://r.jina.ai/' + url, 20000);
    if (!txt) return '';
    const clean = String(txt).replace(/^Title:.*$/gm, '').replace(/^URL Source:.*$/gm, '').trim();
    return clean.length > 300 ? clean.slice(0, 7000) : '';
  } catch (e) { console.log('[research] reader failed: ' + e.message); return ''; }
}

const OFFICIAL_SEEDS = [
  { url: 'https://www.cbe.org.eg/en/monetary-policy/inflation', tier: 5 },
  { url: 'https://www.cbe.org.eg/ar/monetary-policy/inflation', tier: 5 },
  { url: 'https://www.capmas.gov.eg/', tier: 5 },
  { url: 'https://www.imf.org/en/Countries/EGY', tier: 4 },
  { url: 'https://www.worldbank.org/en/country/egypt', tier: 4 },
];

// ===== v239: Ø¨Ø­Ø« ÙØ¬Ø§ÙÙ Ø­ÙÙÙÙ â Bing News RSS Ø¨ÙØµØ§Ø¯Ø± ÙØ¨Ø§Ø´Ø±Ø© + Ø®ÙØ§ØµØ§Øª ØµØ­Ø§ÙØ© =====
console.log('[app] build: v239-freesearch');
const V239_FEEDS = [
  { url: 'https://enterpriseam.com/feed/', tier: 4 },
  { url: 'https://www.alborsaanews.com/rss', tier: 3 },
  { url: 'https://www.dailynewsegypt.com/feed/', tier: 3 },
  { url: 'https://egyptindependent.com/feed/', tier: 3 },
  { url: 'https://www.youm7.com/rss/SectionRss?SectionID=297', tier: 2 }
];
const V239_STOP = ['ÙÙ','ÙÙ','Ø¹ÙÙ','Ø¹Ù','Ø¥ÙÙ','Ø§ÙÙ','ÙØ¹','ÙÙ','ÙÙ','ÙØ§','ÙØ§','Ø£Ù','Ø§Ù','Ø¥Ù','Ø§Ù','Ø£Ù','Ø«Ù','Ø¨Ø¹Ø¯','ÙØ¨Ù','Ø¨ÙÙ','Ø­ØªÙ','ÙÙ','Ø¨Ø¹Ø¶','Ø£Ø«Ø±','Ø§Ø«Ø±','Ø±ÙØ¹','Ø®ÙØ¶','2024','2025','2026','2027'];
function v239Dec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
function v239Keys(topic) {
  const out = [];
  for (const w of String(topic || '').toLowerCase().split(/[^\u0600-\u06FFa-zA-Z0-9]+/)) {
    if (!w || w.length < 4 || V239_STOP.indexOf(w) >= 0) continue;
    if (out.indexOf(w) < 0) out.push(w);
  }
  return out.slice(0, 10);
}
function v239Items(xml, limit) {
  const out = [];
  const items = String(xml || '').split('<item>').slice(1, (limit || 20) + 1);
  for (const it of items) {
    const g = (re) => { const m = it.match(re); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''; };
    let link = g(/<link>([\s\S]*?)<\/link>/).replace(/&amp;/g, '&');
    const m = link.match(/[?&]url=([^&]+)/);
    if (m) link = v239Dec(m[1]);
    const title = g(/<title>([\s\S]*?)<\/title>/);
    const desc = g(/<description>([\s\S]*?)<\/description>/).slice(0, 400);
    if (!/^https?:/i.test(link) || !title) continue;
    if (/news\.google\.com|wikipedia\.org|bing\.com\/news|msn\.com/i.test(link)) continue;
    out.push({ url: link.split('#')[0], title: title, text: '', desc: desc });
  }
  return out;
}
async function v239Bing(q, mkt) {
  try {
    const xml = await fetchText('https://www.bing.com/news/search?q=' + encodeURIComponent(q) + '&format=RSS&count=30&mkt=' + mkt, 12000);
    if (!xml) { console.log('[v239] bing empty'); return []; }
    const items = v239Items(xml, 20);
    console.log('[v239] bing Â«' + String(q).slice(0, 40) + 'Â» items=' + items.length);
    return items;
  } catch (e) { console.log('[v239] bing failed: ' + e.message); return []; }
}
async function v239Feed(f, keys) {
  try {
    const xml = await fetchText(f.url, 12000);
    if (!xml) return [];
    const items = v239Items(xml, 20);
    const hit = [];
    for (const s of items) {
      const blob = (s.title + ' ' + s.desc).toLowerCase();
      let n = 0;
      for (const k of keys) if (blob.indexOf(k) >= 0) n++;
      if (keys.length >= 3 && n < 2) continue;
      if (keys.length < 3 && keys.length && n < 1) continue;
      hit.push(s);
    }
    if (hit.length) console.log('[v239] feed ' + hostOfUrl(f.url) + ' matched=' + hit.length);
    return hit;
  } catch (e) { return []; }
}
freeDiscover = async function (topic) {
  const y = new Date().getFullYear();
  const t = String(topic || '').replace(/\s+/g, ' ').trim();
  const seen = new Set();
  const out = [];
  const push = (s, tier) => {
    const u = String(s.url || '').split('#')[0];
    if (!u || seen.has(u) || isWikiUrl(u)) return;
    seen.add(u);
    out.push(Object.assign({}, s, { url: u, tier: tier }));
  };
  const qs = [t, t + ' ' + y, t + ' ' + (y - 1), t + ' ØªÙØ±ÙØ±', t + ' ØªØ­ÙÙÙ', t + ' Ø£Ø±ÙØ§Ù Ø±Ø³ÙÙØ©'];
  for (const q of qs) {
    for (const s of await v239Bing(q, 'ar-EG')) push(s, 3);
    await new Promise((r) => setTimeout(r, 700));
  }
  console.log('[v239] bing total=' + out.length);
  for (const s of await v239Bing(t + ' Egypt', 'en-US')) push(s, 3);
  const keys = v239Keys(t);
  const feeds = await Promise.all(V239_FEEDS.map((f) => v239Feed(f, keys).catch(() => [])));
  for (let i = 0; i < feeds.length; i++) for (const s of feeds[i]) push(s, V239_FEEDS[i].tier);
  console.log('[v239] free discovery total=' + out.length + ' keys=' + keys.slice(0, 4).join(','));
  if (out.length < 10) {
    for (const s of await gnewsSearch(t)) push(s, 2);
    console.log('[v239] gnews fallback total=' + out.length);
  }
  return out;
};
fetchPages = async function (list) {
  const out = [];
  let readerBudget = 6;
  for (let i = 0; i < list.length; i += 6) {
    const batch = list.slice(i, i + 6);
    const res = await Promise.all(batch.map(async (s) => {
      if (String(s.text || '').length > 1800) return s;
      let txt = '';
      const html = await fetchHtml(s.url, 9000).catch(() => null);
      if (html) { try { txt = htmlToText(html); } catch (e) { txt = ''; } }
      if ((!txt || txt.length < 500) && readerBudget > 0) {
        readerBudget--;
        const viaReader = await readerText(s.url);
        if (viaReader && viaReader.length > String(txt || '').length) { txt = viaReader; console.log('[v239] read via reader: ' + hostOfUrl(s.url)); }
      }
      if (!txt || txt.length < 500) return null;
      return Object.assign({}, s, { text: String(txt).slice(0, 7000), fetched: true });
    }));
    for (const r of res) if (r) out.push(r);
    console.log('[v239] fetched ' + out.length + '/' + Math.min(list.length, i + 6));
  }
  return out;
};

// ===== v240: ÙØªØ§Ø¨Ø© Ø§ÙØªÙØ±ÙØ± Ø¹ÙÙ Ø£ÙØ³Ø§Ù â ÙØ®Ø·Ø· ØµØºÙØ±Ø ÙÙ ÙØ³Ù Ø¨ÙØµØ§Ø¯Ø±ÙØ ÙØ§ÙÙÙØ®Øµ ÙÙ Ø§ÙØ£ÙØ³Ø§Ù =====
console.log('[app] build: v240-sections');
const V240_PLAN_DEFAULT = ['Ø§ÙØ¥Ø·Ø§Ø± Ø§ÙØ¹Ø§Ù ÙØ§ÙØ³ÙØ§Ù', 'Ø§ÙØ£Ø±ÙØ§Ù Ø§ÙØ±Ø³ÙÙØ© ÙØ§ÙÙØ¤Ø´Ø±Ø§Øª', 'Ø§ÙØ£Ø«Ø± Ø¹ÙÙ Ø§ÙØªÙÙÙÙ ÙØ§ÙØªØ´ØºÙÙ', 'Ø§ÙÙØ·Ø§Ø¹Ø§Øª ÙØ§ÙÙØ¦Ø§Øª Ø§ÙØ£ÙØ«Ø± ØªØ£Ø«Ø±Ø§Ù', 'Ø§ÙÙÙØ§Ø±ÙØ© Ø§ÙØ¥ÙÙÙÙÙØ© ÙØ§ÙØ¯ÙÙÙØ©', 'Ø§ÙØªÙÙØ¹Ø§Øª ÙØ§ÙÙØ®Ø§Ø·Ø±'];
function v240Keys(t) {
  const out = [];
  for (const w of String(t || '').toLowerCase().split(/[^\u0600-\u06FFa-zA-Z0-9]+/)) {
    if (!w || w.length < 4 || V239_STOP.indexOf(w) >= 0) continue;
    if (out.indexOf(w) < 0) out.push(w);
  }
  return out;
}
function v240Score(s, keys) {
  const blob = (String(s.title || '') + ' ' + String(s.text || '').slice(0, 2500)).toLowerCase();
  let n = 0;
  for (const k of keys) if (blob.indexOf(k) >= 0) n++;
  return n;
}
function v240Pick(sources, keys, n) {
  const scored = sources.map((s, i) => ({ s: s, i: i, k: v240Score(s, keys) }));
  scored.sort((a, b) => (b.k - a.k) || (a.i - b.i));
  const out = [];
  for (const x of scored) { if (out.length >= n) break; out.push(x.s); }
  return out;
}
function v240Prompt(topic, head, picks, minWords) {
  const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' â ' + s.url + '\n' + String(s.text || '').slice(0, 700)).join('\n\n');
  return 'Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\nØ§ÙÙØ³Ù Ø§ÙÙØ·ÙÙØ¨: ' + head + '\n' +
    'Ø§ÙØªØ¨ ' + minWords + ' ÙÙÙØ© Ø¹ÙÙ Ø§ÙØ£ÙÙ ÙÙ 3 Ø¥ÙÙ 5 ÙÙØ±Ø§ØªØ ÙÙ ÙÙØ±Ø© Ø³Ø·Ø± ÙÙÙØµÙØ ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ØªØ­Øª Ø¨Ø³. ÙÙ Ø±ÙÙ Ø¬ÙØ¨Ù [Ø±ÙÙ Ø§ÙÙØµØ¯Ø±]. ÙÙÙÙØ¹ ** ÙÙÙÙÙØ¹ Ø¹ÙØ§ÙÙÙ ÙØ±Ø¹ÙØ© ÙÙÙÙÙØ¹ Ø¬Ø¯Ø§ÙÙ. Ø§ÙÙÙ ÙØ´ ÙØ¯Ø¹ÙÙ Ø¨ÙØµØ¯Ø± ÙØªÙØªØ¨ÙÙØ´Ø ÙÙÙ Ø§ÙÙØµØ§Ø¯Ø± ÙØ´ ÙÙØ§ÙØ© Ø§ÙØªØ¨ Ø£ÙØµØ±.\n\nØ§ÙÙØµØ§Ø¯Ø±:\n' + lines;
}
async function v240Ask(prompt, sys) {
  let t = '';
  try { t = await askGemini('research', prompt, 'auto', sys); } catch (e) { console.log('[v240] gemini failed: ' + String(e.message).slice(0, 70)); }
  if (!t || t.length < 80) { try { t = await askGroq(prompt, sys); } catch (e) { console.log('[v240] groq failed: ' + String(e.message).slice(0, 70)); } }
  if (!t || t.length < 80) {
    await new Promise((r) => setTimeout(r, 4000));
    try { t = await askGroq(prompt, sys); } catch (e) { console.log('[v240] groq retry failed: ' + String(e.message).slice(0, 70)); }
  }
  return String(t || '').replace(/\*\*/g, '').trim();
}
writeReport = async function (topic, sub, sources) {
  const sys = 'Ø¥ÙØª Ø¨Ø§Ø­Ø« ÙØµØ±Ù. Ø¨ØªÙØªØ¨ ÙÙ Ø§ÙÙØµØ§Ø¯Ø± Ø§ÙÙÙ ØªØ­Øª Ø¨Ø³. ÙÙÙÙØ¹ Ø£Ù Ø±ÙÙ ÙØ´ ÙÙØ¬ÙØ¯ ÙÙ Ø§ÙÙØµØ§Ø¯Ø±Ø ÙÙÙ Ø±ÙÙ Ø¬ÙØ¨Ù [Ø±ÙÙ Ø§ÙÙØµØ¯Ø±]. ÙÙÙÙØ¹ ** ÙÙÙÙÙØ¹ Ø¬Ø¯Ø§ÙÙ ÙØ§Ø±ÙØ¯Ø§ÙÙ ÙÙÙÙÙØ¹ Ø£Ù ÙÙØ§Ù Ø¹Ù ÙÙØ³Ù.';
  const tkeys = v240Keys(topic);
  let heads = V240_PLAN_DEFAULT.slice(0, 6);
  try {
    const planTxt = await v240Ask('Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\nØ§ÙØªØ¨ 5 Ø¹ÙØ§ÙÙÙ Ø£ÙØ³Ø§Ù Ø¹Ø±Ø¨ÙØ© ÙØµÙØ±Ø© (Ù£-Ù¦ ÙÙÙØ§Øª) ÙØªÙØ±ÙØ± Ø¹Ù Ø§ÙÙÙØ¶ÙØ¹ Ø¯ÙØ ÙÙ Ø¹ÙÙØ§Ù ÙÙ Ø³Ø·Ø±Ø ÙÙ ØºÙØ± ØªØ±ÙÙÙ ÙÙÙ ØºÙØ± Ø£Ù ÙÙØ§Ù ØªØ§ÙÙ.', 'Ø¥ÙØª ÙØ­Ø±Ø± ØªÙØ§Ø±ÙØ± Ø¹Ø±Ø¨Ù. Ø±Ø¯Ù Ø¹ÙØ§ÙÙÙ Ø¨Ø³Ø Ø³Ø·Ø± ÙÙÙ Ø¹ÙÙØ§Ù.');
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-â¢*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 4) { heads = lines.slice(0, 6); console.log('[v240] plan sections=' + heads.length); }
  } catch (e) { console.log('[v240] plan failed: ' + String(e.message).slice(0, 60)); }
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 12);
    let picks = v240Pick(sources, keys, 3).filter(Boolean);
    if (!picks.length) picks = sources.slice(idx % Math.max(1, sources.length), (idx % Math.max(1, sources.length)) + 3);
    let txt = await v240Ask(v240Prompt(topic, head, picks, 200), sys);
    if (!txt || txt.length < 220) {
      console.log('[v240] retry section with 2 sources: ' + String(head).slice(0, 28));
      txt = await v240Ask(v240Prompt(topic, head, picks.slice(0, 2), 130), sys);
    }
    const paras = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/^[-â¢*]\s+/, '').trim()).filter((x) => x.length > 60 && !/^\[?\d+\]?\s*$/.test(x));
    return { h: head, p: paras.slice(0, 6), b: [] };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch((e) => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v240] sections with text=' + out.filter((x) => x.p.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.p.length) };
  if (!doc.sections.length) { console.log('[v240] nothing written'); return null; }
  const joined = doc.sections.map((s) => s.h + ': ' + s.p.join(' ').slice(0, 300)).join('\n');
  const sumTxt = await v240Ask('Ø§ÙÙÙØ¶ÙØ¹: ' + topic + '\nØ§ÙØªØ¨ Ø®ÙØ³ Ø¬ÙÙ ÙÙÙØ®Øµ ØªÙÙÙØ°ÙØ ÙÙ Ø¬ÙÙØ© ÙÙ Ø³Ø·Ø±Ø ÙÙ ØºÙØ± Ø£Ù Ø±ÙÙ Ø¬Ø¯ÙØ¯. Ø§Ø³ØªØ®Ø¯Ù Ø§ÙØ£Ø±ÙØ§Ù Ø§ÙÙÙ ÙÙ Ø§ÙÙØµ Ø¯Ù Ø¨Ø³ ÙÙÙ Ø±ÙÙ Ø¬ÙØ¨Ù [Ø±ÙÙ Ø§ÙÙØµØ¯Ø±] Ø²Ù ÙØ§ ÙÙ:\n' + joined, sys);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-â¢*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40).slice(0, 5);
  if (!sum.length) sum = doc.sections[0].p.slice(0, 2);
  doc.summary = sum;
  console.log('[v240] doc sections=' + doc.sections.length + ' summary=' + doc.summary.length);
  return doc;
};

// ===== v241: كاتب الأقسام بيستخدم groq بنبرة محرر (مش بيرسونا الشات القصيرة) + حشو أمين من المصادر لو القسم طلع قصير =====
console.log('[app] build: v241-writer');
const V241_SYS = 'إنت محرر تقارير اقتصادية عربي. بتكتب نص طويل مفصّل من المصادر اللي تحت بس، بنبرة محرر جاد. ممنوع الاختصار وممنوع جملة أو اتنين: كل قسم لازم يطلع ٣-٥ فقرات كاملة. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه [رقم المصدر]. ممنوع ** وممنوع جداول وممنوع عناوين فرعية.';
async function v241Ask(prompt) {
  let t = '';
  for (let i = 0; i < 2; i++) {
    try { t = await askGroq(prompt, V241_SYS); } catch (e) { console.log('[v241] groq failed: ' + String(e.message).slice(0, 70)); }
    if (t && t.length > 500) return String(t).replace(/\*\*/g, '').trim();
    await new Promise((r) => setTimeout(r, 4500));
  }
  try { t = await askGemini('research', prompt, 'auto', V241_SYS); } catch (e) { console.log('[v241] gemini failed: ' + String(e.message).slice(0, 70)); }
  return String(t || '').replace(/\*\*/g, '').trim();
}
function v241Prompt(topic, head, picks, minWords) {
  const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 600)).join('\n\n');
  return 'الموضوع: ' + topic + '\nالقسم المطلوب: ' + head + '\n' +
    'اكتب ' + minWords + ' كلمة على الأقل في 3 إلى 5 فقرات، كل فقرة سطر منفصل ومفصّلة (مين، كام، ليه، وإيه الأثر). كل رقم جنبه [رقم المصدر]. اللي مش مدعوم بمصدر متكتبهوش.\n\nالمصادر:\n' + lines;
}
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  let heads = V240_PLAN_DEFAULT.slice(0, 6);
  try {
    const planTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب 5 عناوين أقسام عربية قصيرة (٣-٦ كلمات) لتقرير عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.');
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 4) { heads = lines.slice(0, 6); console.log('[v241] plan sections=' + heads.length); }
  } catch (e) { console.log('[v241] plan failed: ' + String(e.message).slice(0, 60)); }
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 12);
    let picks = v240Pick(sources, keys, 3).filter(Boolean);
    if (!picks.length) picks = sources.slice(idx % Math.max(1, sources.length), (idx % Math.max(1, sources.length)) + 3);
    let txt = await v241Ask(v241Prompt(topic, head, picks, 220));
    let paras = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/^[-•*]\s+/, '').trim()).filter((x) => x.length > 60 && !/^\[?\d+\]?\s*$/.test(x));
    let wc = paras.join(' ').split(/\s+/).filter(Boolean).length;
    if (wc < 120 && picks.length) {
      const fill = picks.slice(0, 2).map((s) => {
        const body = String(s.text || '').slice(250, 1100).trim();
        return body.length > 150 ? 'من ' + String(s.title || '').slice(0, 80) + ' — ' + body : '';
      }).filter(Boolean);
      for (const f of fill) paras.push(f);
      console.log('[v241] filled section from sources: ' + String(head).slice(0, 24) + ' was=' + wc);
    }
    return { h: head, p: paras.slice(0, 7), b: [] };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v241] sections with text=' + out.filter((x) => x.p.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.p.length) };
  if (!doc.sections.length) { console.log('[v241] nothing written'); return null; }
  const joined = doc.sections.map((s) => s.h + ': ' + s.p.join(' ').slice(0, 300)).join('\n');
  const sumTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب خمس جمل كملخص تنفيذي، كل جملة في سطر، من غير أي رقم جديد. استخدم الأرقام اللي في النص ده بس وكل رقم جنبه [رقم المصدر] زي ما هو:\n' + joined);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40).slice(0, 5);
  if (!sum.length) sum = doc.sections[0].p.slice(0, 2);
  doc.summary = sum;
  console.log('[v241] doc sections=' + doc.sections.length + ' summary=' + doc.summary.length + ' words=' + doc.sections.reduce((n, s) => n + s.p.join(' ').split(/\s+/).length, 0));
  return doc;
};
