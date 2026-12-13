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
  const newsAsk = 'إيه آخر التطورات والأرقام اللي في المصادر دي بخصوص: ' + text + '؟ لخّص التفاصيل اللي في كل مصدر واذكر تاريخ كل واحد. لو مصدر محتواه قديم مش عن الأخبار الحالية اتجاهله ومتستشهدش بيه.';
  const ans = withText.length ? await composeFromSource(newsAsk, withText, 'news') : null;
  const srcLines = await shortSources(top);
  await audit('news', text.slice(0, 200), 'news', 'news results ' + list.length + ', with content ' + withText.length);
  if (withText.length && cid) { try { const fresh = await notesFromSources(text, withText); if (fresh) await saveNotes(cid, text, fresh, top); } catch (e) { console.log('[news] notes save failed: ' + e.message); } }
  if (!ans) return 'آخر الأخبار عن «' + String(text).slice(0, 60) + '» (مرتبة من الأحدث):\n' + srcLines + '\nالمصادر: Tavily news + Google News RSS — قراءة ' + now + ' بتوقيت القاهرة.';
  return ans + '\n\nالمصادر:\n' + srcLines + '\n(قراءة ' + now + ' بتوقيت القاهرة)';
}
async function translateQuery(q, mode) {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: (mode === 'web' ? 'حوّل السؤال ده لكلمات مفتاحية إنجليزية مناسبة للبحث على النت، سطر واحد بس، من غير شرح:\n' : 'حوّل السؤال ده لكلمات مفتاحية إنجليزية للبحث الأكاديمي، سطر واحد بس، من غير شرح:\n') + q }] }], generationConfig: { maxOutputTokens: 60, temperature: 0 } }) });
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
    const authors = (w.authorships || []).slice(0, 3).map((a) => a.author && a.author.display_name).filter(Boolean).join('، ');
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
        const names = [...it.matchAll(/<name>([\s\S]*?)<\/name>/g)].slice(0, 3).map((m) => m[1].trim()).join('، ');
        const summary = g(/<summary>([\s\S]*?)<\/summary>/).slice(0, 300);
        if (title && id) out.push({ title: title, year: (pub || '').slice(0, 4), authors: names, url: id, abs: summary });
      }
    }
  }
  if (!out.length) { console.log('[research] no results'); return null; }
  const now = cairoStamp(Date.now());
  const lines = out.slice(0, 5).map((x, i) => (i + 1) + ') ' + x.title + '\n   ' + (x.year ? x.year : '') + (x.authors ? ' — ' + x.authors : '') + '\n   ' + x.url + (x.abs ? '\n   ' + x.abs.slice(0, 220) + '…' : ''));
  await audit('research', text.slice(0, 200), 'research', 'papers ' + out.length + ' q=' + q.slice(0, 60));
  return 'أبحاث عن «' + String(text).slice(0, 60) + '» (بحث بالإنجليزي: ' + q.slice(0, 60) + '):\n' + lines.join('\n') + '\nالمصادر: OpenAlex + arXiv — قراءة ' + now + ' بتوقيت القاهرة.';
}

// ===== بيانات مباشرة: صلاة / تاريخ هجري / طقس =====
const CITY_EN = { 'القاهره': 'Cairo', 'القاهرة': 'Cairo', 'المنصوره': 'Mansoura', 'المنصورة': 'Mansoura', 'الاسكندريه': 'Alexandria', 'الاسكندرية': 'Alexandria', 'طنطا': 'Tanta', 'المنيا': 'Minya', 'اسيوط': 'Asyut', 'اسوان': 'Aswan', 'الاقصر': 'Luxor', 'الجيزه': 'Giza', 'بورسعيد': 'Port Said', 'السويس': 'Suez', 'دمياط': 'Damietta', 'الزقازيق': 'Zagazig', 'بنها': 'Banha', 'شبين': 'Shebin el-Kom', 'المحله': 'Mahalla', 'كفر الشيخ': 'Kafr el-Sheikh', 'الاسماعيليه': 'Ismailia', 'العريش': 'Arish', 'مرسي مطروح': 'Marsa Matruh' };
const CITY_COORDS = { 'Mansoura': [31.0364, 31.3807], 'Cairo': [30.0444, 31.2357] };
const CITY_AR = { 'Mansoura': 'المنصورة', 'Cairo': 'القاهرة', 'Alexandria': 'الإسكندرية', 'Tanta': 'طنطا', 'Minya': 'المنيا', 'Asyut': 'أسيوط', 'Aswan': 'أسوان', 'Luxor': 'الأقصر', 'Giza': 'الجيزة', 'Port Said': 'بورسعيد', 'Suez': 'السويس', 'Damietta': 'دمياط', 'Zagazig': 'الزقازيق', 'Banha': 'بنها', 'Shebin el-Kom': 'شبين الكوم', 'Mahalla': 'المحلة', 'Kafr el-Sheikh': 'كفر الشيخ', 'Ismailia': 'الإسماعيلية', 'Arish': 'العريش', 'Marsa Matruh': 'مرسى مطروح' };
function cityAr(c) { return CITY_AR[c.en] || c.ar || c.en; }
function stripTashkeel(x) { return String(x || '').replace(/[\u064B-\u0652\u0670]/g, ''); }
function cityFrom(text) {
  const n = norm(text);
  const bare = (x) => String(x || '').replace(/^ال/, '');
  const knownEn = (cand) => {
    const cb = bare(cand);
    for (const k of Object.keys(CITY_EN)) { if (cand === k || cb === bare(k)) return CITY_EN[k]; }
    return null;
  };
  // v225: «لأ قصدي أسوان» — التصحيح بيكسب على المدينة اللي قبله
  const corr = n.match(/قصدي\s+([\u0621-\u064A]{3,})/);
  if (corr && corr[1]) {
    const c2 = corr[1].trim();
    const e2 = knownEn(c2);
    if (e2) return { ar: c2, en: e2, named: true };
    if (/^(مصر|بلدي|هنا)$/.test(c2)) return { ar: 'القاهرة', en: 'Cairo', named: false };
    return { ar: c2, en: null, named: true };
  }
  const m = n.match(/(?:في|ب|فى)\s+([\u0621-\u064A]{3,})(?:\s+([\u0621-\u064A]{3,}))?/);
  if (m && m[1]) {
    const one = m[1].trim();
    const two = m[2] ? (one + ' ' + m[2].trim()) : '';
    const e2w = two ? knownEn(two) : null;
    if (e2w) return { ar: two, en: e2w, named: true };
    const e1w = knownEn(one);
    if (e1w) return { ar: one, en: e1w, named: true };
    // v225: كلمات مش أماكن — «في مصر والتاني» مكانتش مدينة
    if (/^(مصر|بلدي|هنا|مكاني)$/.test(one)) return { ar: 'القاهرة', en: 'Cairo', named: false };
    if (/^(الطقس|الجو|الحراره|درجه|سعر|الدولار|اليوم|النهارده|بكره|بكره|بعد|الصلاة|مواعيد|التوقعات|الاسبوع)$/.test(one)) return null;
    // v208: اسم مكان اتقال ومش في القايمة — بنقولها صريح بدل ما نرد على المنصورة
    return { ar: one, en: null, named: true };
  }
  return { ar: 'المنصورة', en: 'Mansoura', named: false };
}
function looksLikePrayerQ(t) { const n = norm(t); const names = /(الفجر|الظهر|العصر|المغرب|العشاء)/.test(n); const intent = /(صلاه|مواعيد|مواقيت|وقت|امتي|امتي|اذان)/.test(n); return ((intent && names) || /(مواعيد الصلاه|مواقيت الصلاه|وقت الصلاه|الاذان)/.test(n)) && !/(صلاه.*(كم ركعه|ازاي))/.test(n); }
function looksLikeHijriQ(t) { const n = norm(t); return /(هجري|هجريه|التاريخ الهجري|رمضان|عيد الفطر|عيد الاضحي|العيد|الشهر الهجري)/.test(n); }
function looksLikeTodayQ(t) { const n = norm(t); return /(النهارده كام|كام النهارده|انهارده كام|تاريخ اليوم|يوم ايه|ايه اليوم|اليوم ايه|احنا في شهر|شهر ايه|الشهر كام|كام التاريخ|تاريخ النهارده|تاريخ بكره|تاريخ بكره|بكره كام|كام بكره|تاريخ امبارح|امبارح كام|كام امبارح|بعد بكره كام|تاريخ بعد بكره)/.test(n); }
const DATE_MONTHS = [['يناير',1],['فبراير',2],['مارس',3],['ابريل',4],['إبريل',4],['مايو',5],['يونيو',6],['يوليو',7],['اغسطس',8],['أغسطس',8],['سبتمبر',9],['اكتوبر',10],['أكتوبر',10],['نوفمبر',11],['ديسمبر',12]];
// v208: تاريخ مكتوب صريح — بنحسبه، مش بنرد بتاريخ النهارده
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
  if (dt.getUTCMonth() !== x.mo - 1 || dt.getUTCDate() !== x.d) return 'التاريخ ده مش موجود في التقويم. راجع اليوم والشهر.';
  const weekday = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', weekday: 'long' }).format(dt);
  const dmy = String(x.d).padStart(2, '0') + '-' + String(x.mo).padStart(2, '0') + '-' + x.y;
  const j = await fetchJson('https://api.aladhan.com/v1/gToH?date=' + dmy, 10000);
  const h = j && j.data && j.data.hijri;
  let out = dmy + ' يوافق ' + weekday + '.';
  if (h) out += '\nبالهجري: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' هـ.';
  await audit(cid, String(text).slice(0, 200), 'explicit-date', 'computed weekday ' + dmy).catch(() => {});
  console.log('[date] explicit date answered ' + dmy + ' ' + weekday);
  return out;
}
function priceishQ(t) {
  const n = norm(t || '');
  return /(سعر|بكام|بكم|اسعار|أسعار|دولار|يورو|ريال|جنيه|درهم|دينار|ذهب|فضه|فضة|بيتكوين|استرليني|price|cost)/.test(n);
}
async function todayReply(text, cid) {
  // تاريخ القاهرة النهارده من نفس مصدر الهجري
  // v219: «بكره» مش النهارده — بنجيب اليوم اللي اتسأل عنه
  const nQ = norm(text);
  const dayOff = /(بعد\s*بكره|بعد\s*غد)/.test(nQ) ? 2 : /(بكره|غدا)/.test(nQ) ? 1 : /(امبارح|امس)/.test(nQ) ? -1 : 0;
  const dayLabel = dayOff === 1 ? 'بكره' : dayOff === 2 ? 'بعد بكره' : dayOff === -1 ? 'امبارح' : 'النهارده';
  const cairoMs = Date.now() + 2 * 3600 * 1000 + dayOff * 86400000;
  const cdm = new Date(cairoMs);
  const dmy = String(cdm.getUTCDate()).padStart(2, '0') + '-' + String(cdm.getUTCMonth() + 1).padStart(2, '0') + '-' + cdm.getUTCFullYear();
  const j = await fetchJson('https://api.aladhan.com/v1/gToH?date=' + dmy, 10000);
  const d = j && j.data;
  const h = d && d.hijri, g = d && d.gregorian;
  const now = cairoStamp(Date.now());
  if (!h || !g) { console.log('[today] aladhan gToH failed'); try { noteFail(cid); } catch (e) {} return 'مش لاقي تاريخ موثوق دلوقتي، جرّب تاني بعد شوية.'; }
  const weekday = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', weekday: 'long' }).format(cdm);
  const gMonthAr = new Intl.DateTimeFormat('ar-EG', { timeZone: 'UTC', month: 'long' }).format(cdm);
  try { noteSourced(cid, 'today'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'today', 'aladhan gToH ' + dmy);
  return dayLabel + ' ' + weekday + ' ' + Number(g.day) + ' ' + gMonthAr + ' ' + g.year + ' (' + dmy + ').\nبالهجري: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' هـ.\nالمصدر: Aladhan (api.aladhan.com) — قراءة ' + now + ' بتوقيت القاهرة.';
}
function looksLikeWeatherQ(t) { const n = norm(t); return /(طقس|الجو|حراره|درجه الحراره|مطر|امطار|رياح|weather)/.test(n); }
async function prayerReply(text, cid) {
  const c = cityFrom(text);
  if (!c.en) { console.log('[prayer] unknown place «' + c.ar + '»'); return 'مش عندي مواعيد صلاة لـ«' + c.ar + '». عندي مدن مصر: القاهرة، الإسكندرية، المنصورة، أسوان، الجيزة وغيرها. قولي اسم مدينة مصرية وأنا أجيبها.'; }
  // v218: «بكره» مالوش مواعيد النهارده — بنجيب يومه هو من نفس المصدر
  const nQ = norm(text);
  const dayOff = /(بعد\s*بكره|بعد\s*غد)/.test(nQ) ? 2 : /(بكره|غدا)/.test(nQ) ? 1 : /(امبارح|امس)/.test(nQ) ? -1 : 0;
  const dayLabel = dayOff === 1 ? 'بكره' : dayOff === 2 ? 'بعد بكره' : dayOff === -1 ? 'امبارح' : 'النهارده';
  const cairoMs = Date.now() + 2 * 3600 * 1000 + dayOff * 86400000;
  const cd = new Date(cairoMs);
  const dmyQ = String(cd.getUTCDate()).padStart(2, '0') + '-' + String(cd.getUTCMonth() + 1).padStart(2, '0') + '-' + cd.getUTCFullYear();
  const dayPath = dayOff ? '/' + dmyQ : '';
  const j = await fetchJson('https://api.aladhan.com/v1/timingsByCity' + dayPath + '?city=' + encodeURIComponent(c.en) + '&country=Egypt&method=5', 10000);
  const t = j && j.data && j.data.timings;
  if (!t) { console.log('[prayer] aladhan failed for ' + c.en); try { noteFail(cid); } catch (e) {} return 'مش لاقي بيانات الصلاة دلوقتي، جرّب تاني بعد شوية.'; }
  const pick = (k) => String(t[k] || '').split(' ')[0];
  const h = j.data.date && j.data.date.hijri;
  const now = cairoStamp(Date.now());
  try { noteSourced(cid, 'prayer'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'prayer', 'aladhan ' + c.en);
  return 'مواعيد الصلاة ' + dayLabel + ' في ' + cityAr(c) + (dayOff ? ' (' + dmyQ + ')' : '') + ' (توقيت محلي، طريقة الحساب المصرية):\nالفجر ' + pick('Fajr') + ' — الشروق ' + pick('Sunrise') + ' — الظهر ' + pick('Dhuhr') + '\nالعصر ' + pick('Asr') + ' — المغرب ' + pick('Maghrib') + ' — العشاء ' + pick('Isha') + (h ? '\nالتاريخ الهجري: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' هـ' : '') + '\nالمصدر: Aladhan (api.aladhan.com) — قراءة ' + now + ' بتوقيت القاهرة.';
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
  if (!h) { console.log('[hijri] aladhan gToH failed'); try { noteFail(cid); } catch (e) {} return 'مش لاقي التاريخ الهجري دلوقتي، جرّب تاني بعد شوية.'; }
  const now = cairoStamp(Date.now());
  let out = 'التاريخ الهجري النهارده: ' + h.day + ' ' + stripTashkeel(h.month && h.month.ar) + ' ' + h.year + ' هـ.';
  const wantRamadan = /رمضان/.test(n);
  const wantEid = /(العيد|عيد الفطر|عيد الاضحي)/.test(n);
  const year = Number(h.year), month = Number(h.month && h.month.number);
  if (wantRamadan) {
    const y = month >= 9 ? year + 1 : year;
    const g = await fetchJson('https://api.aladhan.com/v1/hToG?date=01-09-' + y, 10000);
    const gd = g && g.data && g.data.gregorian;
    const dd = gd && hijriDaysTo(gd.date);
    if (dd !== null && dd !== undefined) out += '\nباقي ' + dd + ' يوم على ١ رمضان ' + y + ' هـ (' + gd.date + ').';
  }
  if (wantEid) {
    const adha = /(اضحي|الاضحي)/.test(n);
    const hm = adha ? '10-12-' : '01-10-';
    const y = (adha ? (month > 12 || (month === 12 && Number(h.day) > 10)) : (month > 10 || (month === 10 && Number(h.day) > 1))) ? year + 1 : year;
    const g = await fetchJson('https://api.aladhan.com/v1/hToG?date=' + hm + y, 10000);
    const gd = g && g.data && g.data.gregorian;
    const de = gd && hijriDaysTo(gd.date);
    if (de !== null && de !== undefined) out += '\nباقي ' + de + ' يوم على ' + (adha ? 'عيد الأضحى' : 'عيد الفطر') + ' (' + gd.date + ').';
  }
  try { noteSourced(cid, 'hijri'); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'hijri', 'aladhan gToH');
  return out + '\nالمصدر: Aladhan (api.aladhan.com) — قراءة ' + now + ' بتوقيت القاهرة.';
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
  // v208: مكان متسمّى ومش لاقيينه — نقولها، مش نرد بطقس المنصورة
  if (!latlon && c.named) { console.log('[weather] unknown place «' + c.ar + '»'); return 'مش لاقي طقس لـ«' + c.ar + '». جرّب اسم مدينة تانية أو اكتبها بالإنجليزي.'; }
  if (!latlon) latlon = CITY_COORDS.Mansoura;
  const wx = await weatherData(latlon);
  const cur = wx && wx.cur, day = wx && wx.day;
  if (!cur || !day) { console.log('[weather] every weather source failed'); try { noteFail(cid); } catch (e) {} return 'مش لاقي بيانات الطقس دلوقتي، جرّب تاني بعد شوية.'; }
  const now = cairoStamp(Date.now());
  const nt = norm(text);
  const threeDay = /(٣|3|تلات|ثلاث|توقعات|بكره|بكرة|الاسبوع)/.test(nt);
  // v225: اليوم اللي اتسأل عنه هو اللي بيتقال الأول، مش «دلوقتي» كل مرة
  const wantDay = /بعد بكره/.test(nt) ? 2 : (/بكره|بكره/.test(nt) ? 1 : 0);
  const dstr = (i) => { const dt = String((day.time && day.time[i]) || '').split('-'); return dt.length === 3 ? (dt[2] + '/' + dt[1]) : ''; };
  const dayLine = (i) => 'من ' + Math.round(day.temperature_2m_min[i]) + '° لـ ' + Math.round(day.temperature_2m_max[i]) + '°، مطر ' + (day.precipitation_probability_max[i] == null ? '—' : day.precipitation_probability_max[i] + '%');
  const tIdx = (wantDay > 0 && day.temperature_2m_min[wantDay] != null && day.temperature_2m_max[wantDay] != null) ? wantDay : 0;
  let out;
  if (tIdx > 0) {
    out = 'الطقس في ' + cityAr(c) + ' ' + (tIdx === 1 ? 'بكره' : 'بعد بكره') + (dstr(tIdx) ? ' (' + dstr(tIdx) + ')' : '') + ': ' + dayLine(tIdx) + '.';
    out += '\nدلوقتي: ' + Math.round(cur.temperature_2m) + '° (محسوسة ' + Math.round(cur.apparent_temperature) + '°)، والنهارده من ' + Math.round(day.temperature_2m_min[0]) + '° لـ ' + Math.round(day.temperature_2m_max[0]) + '°.';
  } else {
    out = 'الطقس في ' + cityAr(c) + ' دلوقتي: ' + Math.round(cur.temperature_2m) + '° (محسوسة ' + Math.round(cur.apparent_temperature) + '°).\nالنهارده من ' + Math.round(day.temperature_2m_min[0]) + '° لـ ' + Math.round(day.temperature_2m_max[0]) + '°، احتمال المطر ' + (day.precipitation_probability_max[0] == null ? '—' : day.precipitation_probability_max[0] + '%') + '، الرياح ' + Math.round(cur.wind_speed_10m) + ' كم/س.';
  }
  if (threeDay) {
    out += '\nالتوقعات:';
    for (let i = 1; i <= 3; i++) {
      if (i === tIdx) continue;
      // v216: المصدر البديل بيرجّع أقل من ٤ أيام — مفيش «NaN°» تطلع لمحمد
      if (day.time[i] == null || day.temperature_2m_min[i] == null || day.temperature_2m_max[i] == null) continue;
      const dt = String(day.time[i] || '').split('-');
      out += '\n' + (dt.length === 3 ? (dt[2] + '/' + dt[1]) : day.time[i]) + ': ' + Math.round(day.temperature_2m_min[i]) + '° – ' + Math.round(day.temperature_2m_max[i]) + '°، مطر ' + (day.precipitation_probability_max[i] == null ? '—' : day.precipitation_probability_max[i] + '%');
    }
  }
  try { noteLive(cid, String(text)); } catch (e) {}
  try { noteSourced(cid, 'weather', out); } catch (e) {}
  await audit(cid, String(text).slice(0, 200), 'weather', wx.label + ' ' + c.en);
  return out + '\nالمصدر: ' + wx.label + ' — قراءة ' + cairoStamp(wx.readAt) + ' بتوقيت القاهرة.' + (wx.stale ? ' (دي آخر قراءة ناجحة، المصدر مش رادّ دلوقتي)' : '');
}

// ===== أسعار منتجات من متاجر مصرية =====
// ترتيب المصادر في مكان واحد — زوّد أو شيل من هنا وبس.
const PRICE_SOURCES = [
  { label: 'متاجر مصر', domains: ['jumia.com.eg', 'amazon.eg', 'noon.com', 'yaoota.com', 'carrefour.com.eg', 'btech.com', 'elarabygroup.com', '2b.com.eg', 'rayashop.com', 'tradelineme.com'] },
  { label: 'العربيات', domains: ['contactcars.com', 'hatla2ee.com'] },
  { label: 'مستعمل', domains: ['olx.com.eg', 'dubizzle.com.eg'], used: true },
  { label: 'عالمي', domains: ['amazon.com'] },
];
const STORE_NAMES = { 'jumia.com.eg': 'جوميا', 'amazon.eg': 'أمازون مصر', 'noon.com': 'نون', 'yaoota.com': 'ياقوطة', 'carrefour.com.eg': 'كارفور', 'btech.com': 'بي تك', 'elarabygroup.com': 'العربي جروب', '2b.com.eg': '2B', 'rayashop.com': 'رايا شوب', 'tradelineme.com': 'ترايدلاين', 'contactcars.com': 'كونتاكت كارز', 'hatla2ee.com': 'هتلاقي', 'olx.com.eg': 'أوليكس', 'dubizzle.com.eg': 'دوبيزل', 'amazon.com': 'أمازون' };
const BRAND_MAP = { 'ايفون': 'iphone', 'توشيبا': 'toshiba', 'كورولا': 'corolla', 'سامسونج': 'samsung', 'شاومي': 'xiaomi', 'هواوي': 'huawei', 'غساله': 'washing', 'ثلاجه': 'refrigerator', 'تكييف': 'conditioner', 'لابتوب': 'laptop', 'بلايستيشن': 'playstation', 'تويوتا': 'toyota', 'هيونداي': 'hyundai', 'نيسان': 'nissan', 'كيا': 'kia', 'شيفروليه': 'chevrolet', 'سكودا': 'skoda', 'رينو': 'renault', 'فيات': 'fiat', 'مرسيدس': 'mercedes', 'بيجو': 'peugeot', 'ميتسوبيشي': 'mitsubishi', 'ابل': 'apple', 'ريلمي': 'realme', 'اوبو': 'oppo', 'انفينكس': 'infinix', 'فريش': 'fresh', 'شارب': 'sharp', 'بيكو': 'beko' };
const PRICE_STOP = new Set(['سعر', 'اسعار', 'بكام', 'بكم', 'كام', 'في', 'مصر', 'النهارده', 'اليوم', 'دلوقتي', 'من', 'عن', 'ايه', 'هو', 'هي', 'ده', 'دي', 'لو', 'سمحت', 'عايز', 'اعرف', 'منتج', 'جديد', 'و', 'بسعر', 'كام؟']);
function productTokens(q) {
  const n = norm(q); const out = new Set();
  for (const w of n.split(' ')) { if (w.length < 3 || PRICE_STOP.has(w)) continue; out.add(w); if (BRAND_MAP[w]) out.add(BRAND_MAP[w]); }
  for (const w of (String(q).toLowerCase().match(/[a-z]{3,}/g) || [])) out.add(w);
  return [...out];
}
function isListingUrl(u) { return /\/mlp-|\/slp\/|\/search|[?&]k=|\/s\?|\/catalog|\/category|\/collections|\/ar\/c\//.test(String(u)); }
// مواقع سوشيال ميديا وصفحات أقسام: مش مصدر سعر بيتجري عليه
const SOCIAL_RE = /(facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|twitter\.com|(^|\.)x\.com|threads\.net|pinterest\.|linkedin\.com|t\.me|snapchat\.com)/i;
function isJunkPriceUrl(u) {
  const s = String(u);
  if (SOCIAL_RE.test(s)) return true;
  if (/\/[a-z0-9-]*(?:washing-machines|home-appliances|large-home-appliances|air-conditioners|refrigerators|mobile-phones|televisions)[a-z0-9-]*\.html/i.test(s)) return true;
  if (/\/(?:category|categories|section|sections|tag|tags|brands?)\//i.test(s)) return true;
  if (/\/(?:new-cars|used-cars)\/?(?:$|[?#])/i.test(s)) return true;
  return isListingUrl(s);
}
// بيقرا السعر المكتوب في نص الصفحة (بالجنيه) ويرجّع أقل/أعلى/الوسيط
function pagePrices(text, toks) {
  const t = String(text || '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u200e\u200f]/g, ' ');
  const re1 = /(\d{1,3}(?:[,\s]\d{3})+|\d{3,7})(?:\.\d{1,2})?\s*(?:ج\.?\s?م|جنيه|جنية|EGP|LE)/i;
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
// ===== سعر من بيانات منظمة: JSON-LD schema.org / microdata / og =====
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
const ACCESSORY_RE = /(floor|\bmat\b|mats|pedal|cover|sticker|key case|bulb|filter|\boil\b|mirror|seat|wheel|mudguard|sunshade|holder|charger|cable|\bcase\b|screen protector|فرش|دواس|غطا|كفر|استيكر|لمب|فلتر|زيت|مراي|كرسي|عجل)/i;
function structuredPrice(html) {
  const out = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const txt = m[1].trim().replace(/^<!--/, '').replace(/-->$/, '');
    try { ldWalk(JSON.parse(txt), out, 0); } catch (e) { /* JSON غير صالح في بعض الصفحات */ }
  }
  if (!out.length) {
    const grab = (r2) => { const mm = html.match(r2); return mm ? Number(String(mm[1]).replace(/[^\d.]/g, '')) : 0; };
    const p1 = grab(/itemprop=["']price["'][^>]*content=["']([\d.,]+)["']/i) || grab(/content=["']([\d.,]+)["'][^>]*itemprop=["']price["']/i) || grab(/property=["'](?:og|product):price:amount["'][^>]*content=["']([\d.,]+)["']/i);
    if (p1 > 0) out.push({ name: '', price: p1, cur: 'EGP', high: 0 });
  }
  if (!out.length) {
    // أمازون مصر مش بتحط JSON-LD، بس سعرها الرسمي في عنصر a-offscreen / a-price-whole
    const off = html.match(/a-offscreen["'][^>]*>\s*(?:EGP|ج\.م|ج\.م\.)\s*([\d,]+(?:\.\d+)?)/i);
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
// بيرجّع نص الرد بأسعار المنتج، أو null لو ملقاش سعر موثوق
async function productPriceReply(text, cid) {
  const toks = productTokens(text);
  const now = cairoStamp(Date.now());
  const found = [];
  const seen = new Set();
  const tried = [];
  const wantUsed = /(مستعمل|مستعمله|استعمال|used)/.test(norm(text));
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
    if (p && ACCESSORY_RE.test(nm)) { console.log('[price] accessory skipped «' + nm.slice(0, 40) + '»'); return; }
    if (!p) { console.log('[price] no structured price: ' + s.url.slice(0, 70)); return; }
    if (p.name && toks.length && !toks.some((t) => norm(p.name).includes(t))) { console.log('[price] name mismatch «' + p.name.slice(0, 40) + '» ' + s.url.slice(0, 60)); return; }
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
      console.log('[price] english pass «' + en + '» got ' + list2.length);
      await collect(list2);
    }
  }
  if (!found.length && Date.now() - t0 < 16000) {
    const wider = await tavilySearch(text + ' سعر مصر', 8, null);
    console.log('[price] wider got ' + wider.length);
    await collect(wider);
  }
  let textOnly = [];
  if (!found.length && Date.now() - t0 < 20000) {
    const raw = await tavilySearch(text + ' سعر مصر', 8, null);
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
    const tl = textOnly.map((f) => '• ' + f.store + ': ' + fmtNum(f.p.med) + ' جنيه (من نص الصفحة، مش بيانات المتجر المنظمة)\n   ' + f.url);
    return 'السعر في مصر (قراءة ' + now + ' بتوقيت القاهرة) — المتاجر اللي فتحتها مش بتطلع سعرها في بيانات منظمة، فالأرقام دي من نص الصفحة:\n' + tl.join('\n') + '\nالأحسن تتأكد من المتجر قبل الشراء.';
  }
  if (!found.length) {
    const links = tried.slice(0, 3).map((u, i) => (i + 1) + ') ' + u).join('\n');
    return 'مش لاقي سعر مؤكد للمنتج ده في المتاجر اللي فتحتها دلوقتي، ومش هخترع رقم.' + (links ? '\nالصفحات اللي اتفتحت:\n' + links : '') + '\n(قراءة ' + now + ' بتوقيت القاهرة)';
  }
  const meds = found.map((f) => f.p.med).sort((a, b) => a - b);
  const mid = meds[Math.floor(meds.length / 2)];
  const lines = found.map((f) => '• ' + f.store + (/(olx|dubizzle)/.test(f.url) ? ' (مستعمل)' : '') + ': ' + fmtNum(f.p.med) + ' جنيه' + (f.p.name ? ' — ' + f.p.name.slice(0, 60) : '') + '\n   ' + f.url);
  let out = 'السعر في مصر (من بيانات المتجر نفسه، قراءة ' + now + ' بتوقيت القاهرة):\n' + lines.join('\n');
  if (found.length > 1) {
    const lo = Math.min(...meds), hi = Math.max(...meds);
    out += '\nأرخص اللي لقيته ' + fmtNum(lo) + ' جنيه وأغلى ' + fmtNum(hi) + ' جنيه.';
    if (hi > lo * 1.4) out += '\nالفرق كبير، فتأكد من الموديل والسعة قبل الشراء.';
  }
  return out;
}

// ===== أسعار لحظية من واجهات مجانية (قبل أي بحث) =====
const COIN_IDS = [['بيتكوين', 'bitcoin'], ['ايثيريوم', 'ethereum'], ['سولانا', 'solana'], ['دوج', 'dogecoin'], ['ريبل', 'ripple'], ['بينانس', 'binancecoin']];
const FX_NAMES = [['دولار', 'USD'], ['يورو', 'EUR'], ['ريال', 'SAR'], ['درهم', 'AED'], ['دينار كويتي', 'KWD'], ['دينار', 'KWD'], ['استرليني', 'GBP'], ['فرنك', 'CHF']];
function fmtNum(n) { const x = Number(n); if (!isFinite(x)) return String(n); return x.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function cairoStamp(d) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(d)); }
  catch (e) { return new Date(d).toISOString(); }
}
// سؤال عن سعر عملة أو ذهب أو عملة رقمية؟
function looksLikePriceQuestion(t) {
  const n = norm(t);
  const rawT = String(t || '');
  const hasAsset = /(دولار|يورو|ريال|درهم|جنيه|دينار|استرليني|فرنك|ذهب|دهب|فضه|فضة|بيتكوين|ايثيريوم|سولانا|دوج|ريبل|بينانس|كريبتو|عملات رقميه)/.test(n) || /(dollar|usd|euro|eur|gold|silver|bitcoin|btc|ethereum|eth|egp|aed|sar|gbp|crypto)/i.test(rawT);
  if (!hasAsset) return false;
  return /(سعر|بكام|بكم|كام|اسعار|صرف|يساوي|تساوي|بقى|بقت|عامل|دلوقتي|النهارده|اليوم|حاليا|الان)/.test(n) || /(price|cost|rate|how much|worth|exchange)/i.test(rawT);
}
// سعر العملة الرقمية بالدولار: CoinGecko الأول، وبعده Binance وبعده Coinbase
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

// سعر الأونصة بالدولار: ياهو الأول، وبعده Swissquote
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

const COUNT_Q = /(^|\s)كام\s+(يوم|يومين|ساعات|ساعه|ساعة|دقيقه|دقيقة|مره|مرة|سنه|سنة|سنين|شهر|شهور|اسبوع|أسبوع|كيلو|متر|جرام|كوب|فرد|شخص|عامل|موظف|طالب|سهم|نقطه|نقطة|درجه|درجة|خطوه|خطوة|صفحه|صفحة|مليون|الف|ألف|سعر)/;
function looksLikeProductPrice(t) {
  const n = norm(t);
  if (/(دولار|يورو|ريال|درهم|دينار|استرليني|فرنك|ذهب|دهب|فضه|فضة|بيتكوين|ايثيريوم|سولانا|دوج|ريبل|بينانس|كريبتو|عملات رقميه)/.test(n)) return false;
  // «كام يوم / كام ساعة / كام مرة» سؤال كمية مش سعر
  if (COUNT_Q.test(n)) return false;
  if (/(سعر|بكام|بكم|اسعار|price)/.test(n)) return true;
  return /(^|\s)كام(\s|$)/.test(n) && /(جنيه|مصري|في مصر|منين|اشتري|اجيب|من امازون|نون|جوميا)/.test(n);
}

// بيرجع نص الرد لو جاب رقم لحظي، أو null لو الواجهة وقعت (ساعتها نرجع للبحث)
async function livePrice(text, cid) {
  const n = norm(text);
  const coin = COIN_IDS.find(([ar]) => n.includes(ar));
  const metal = /(فضه|فضة|silver)/.test(n) ? 'SI=F' : (/(ذهب|دهب|gold|اونصه)/.test(n) ? 'GC=F' : null);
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
    return 'سعر ' + coin[0] + ' دلوقتي ' + fmtNum(p.usd) + ' دولار' + (egp ? ' (حوالي ' + fmtNum(Math.round(egp)) + ' جنيه)' : '') + '.\nرقم لحظي من ' + p.via + ' — وقت القراءة ' + now + ' بتوقيت القاهرة.';
  }
  if (metal) {
    const metalAr = metal === 'SI=F' ? 'الفضة' : 'الذهب';
    const mp = await metalUsdOz(metal);
    if (!mp) { console.log('[price] all metal sources failed for ' + metal); return null; }
    const usdOz = mp.usd;
    const er = await fetchJson('https://open.er-api.com/v6/latest/USD', 9000);
    const egp = er && er.rates && Number(er.rates.EGP);
    const when = cairoStamp(mp.at);
    let out = 'سعر ' + metalAr + ' دلوقتي ' + fmtNum(usdOz) + ' دولار للأونصة (سعر COMEX).';
    if (egp) {
      const g24 = usdOz / 31.1035 * egp;
      out += '\nيعني حوالي ' + fmtNum(Math.round(g24)) + ' جنيه للجرام عيار 24 و' + fmtNum(Math.round(g24 * 21 / 24)) + ' جنيه للجرام عيار 21 — تقديري من السعر العالمي، مش سعر السوق المحلي.';
    }
    out += '\nالمصادر: ' + mp.via + ' آخر سعر ' + when + '، وسعر الدولار من open.er-api.com — وقت القراءة ' + now + ' بتوقيت القاهرة.';
    await audit(cid, String(text).slice(0, 200), 'live_price', mp.via + ' ' + metal);
    return out;
  }
  const er = await fetchJson('https://open.er-api.com/v6/latest/' + base, 9000);
  const rate = er && er.rates && Number(er.rates.EGP);
  if (!rate) { console.log('[price] er-api failed for base ' + base); return null; }
  const nameAr = (FX_NAMES.find(([a, b]) => b === base) || ['دولار', 'USD'])[0];
  const src = er.time_last_update_utc ? cairoStamp(Date.parse(er.time_last_update_utc)) : 'غير معروف';
  await audit(cid, String(text).slice(0, 200), 'live_price', 'open.er-api ' + base);
  return 'سعر ' + nameAr + ' واحد دلوقتي ' + fmtNum(rate) + ' جنيه مصري (سعر صرف مرجعي).\nالمصدر: open.er-api.com — آخر تحديث من المصدر ' + src + '، ووقت القراءة ' + now + ' بتوقيت القاهرة.\nده سعر مرجعي مش سعر البنك بالظبط.';
}

// بوابة الاستئذان: مفيش بحث غير بعد موافقته
const SEARCH_YES = YES_WORDS.concat(['ابحث', 'ابحثلي', 'ابحث لي', 'بحث', 'دور', 'ابحث وارجعلي', 'ابحث ورجعلي', 'يلا ابحث', 'ابحث دلوقتي']);
const SEARCH_ASK = 'السؤال ده محتاج بحث على النت. تحب أبحث وأرجعلك بالإجابة والمصادر؟';
async function savePendingSearch(chatId, q) {
  await pool.query("insert into pending_search (chat_id, question, created_at) values ($1,$2,now()) on conflict (chat_id) do update set question=excluded.question, created_at=now()", [chatId, String(q).slice(0, 500)]);
}
async function getPendingSearch(chatId, minutes) {
  const mins = Number(minutes) > 0 ? Number(minutes) : 30;
  const r = await pool.query("select question, created_at from pending_search where chat_id=$1 and created_at > now() - ($2::int * interval '1 minute')", [chatId, mins]);
  return r.rows[0] || null;
}
async function clearPendingSearch(chatId) { await pool.query('delete from pending_search where chat_id=$1', [chatId]); }
// سؤال معلومات عامة؟ (مش أمر، مش عن محمد، مش عن قدراته)
function looksLikeSearchQuestion(t) {
  const raw = String(t || '').trim();
  if (!raw) return false;
  if (/انت|أنت|بتعرف|تعرف تعمل|تقدر|اسمك|مين انت|مين أنت|بتعمل ايه|بتعمل إيه/.test(raw)) return false;
  if (/(محمد|شريف)/.test(raw)) return false;
  if (raw.indexOf('؟') >= 0 || raw.indexOf('?') >= 0) return true;
  const n = norm(raw);
  return /^(ايه|إيه|مين|امتي|إمتي|كام|ازاي|إزاي|فين|ليه|هل|ما هي|ما هو|ايه هو|إيه هو|عاصمه|سعر|اسعار|أسعار|افضل|أفضل|معلومات عن|عايز اعرف|عايز أعرف|قولي)/.test(n);
}
// بيرجع {state:'none'|'searched'|'declined'|'new', body}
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
    return { state: 'declined', body: 'تمام، مش هبحث.' };
  }
  await clearPendingSearch(chatId);
  console.log('[search] pending cleared, new message from ' + chatId);
  return { state: 'new', body: null };
}

const START_LINE = 'ببحث وأرجعلك.';
const EMPTY_FALLBACK = 'معلش، مقدرتش أجهز رد دلوقتي. اسألني تاني أو بطريقة تانية وأنا أرجعلك.';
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
  // سرعة: الردود القصيرة تعدي على طول من غير تصنيف نبرة ولا إعادة صياغة بالموديل
  if (String(out || '').trim().length <= 160) {
    const fixed = await presendPass(cid, incoming, out, async () => await composeDraftRaw(incoming, force, chatId, Object.assign({}, opts || {}, { nostyle: true })));
    console.log('[speed] short reply presend chat=' + cid + ' len=' + String(fixed || '').length);
    return fixed;
  }
  const tc = await toneClassify(incoming).catch(() => null);
  const hint = { zeroEmoji: !!(tc && tc.zero_emoji) };
  return await finalizeReply(cid, incoming, out, async () => await composeDraftRaw(incoming, force, chatId, Object.assign({}, opts || {}, { nostyle: true })), hint);
}
// ===== v134: قواعد حتمية ضيقة قبل الموديل =====
const COLD_ONE = /^(?:ماشي|تمام|طيب|اوك|اوكي|اوكيه|حسنا|حاضر|ok|okay|fine)$/;
const MONTH_GREET = /(مبروك عليك الشهر|رمضان كريم|رمضان مبارك|الشهر الكريم|كل عام وانت بخير)/;
const SARCASM_IN = /^(?:شغل عظيم|شغل جامد والله|برافو عليك|تسلم علي المجهود|شكرا علي الاهتمام)/;
const PERSON_HURT = /(بيضايقني|بيزعجني|مضايقني|بيتنمر|بيستفزني|بيكلمني وحش)/;
const SLOW_COMPLAINT = /(بتتاخر في الرد|مش بترد|مبتجاوبش|بتطنش|مش مهتم|ردك بطيء|بتاخد وقت في الرد|بتتاخر عليا)/;
const ASK_UNDERSTAND = /(هو انت فاهم|انت فاهم اللي بقوله|فاهم اللي بقوله)/;
const BARE_DEF = /^(?:يعني ايه|ايه ده|ايه دا|معني ايه)(?: |$)/;
const URGENT_TODAY = /(?:عايز|لازم|محتاج|ضروري).*(?:اخلص|أخلص|خلص).*(?:النهارده|النهاردة|دلوقتي)|(?:اخلص|أخلص).*(?:النهارده|النهاردة).*(?:ضروري)/;
const DONE_CONFIRM = /^(?:خلاص كده تمام|خلاص تمام|كده تمام|تمام كده|خلصنا|خلص كده)$/;
const APP_HYPE = /(?:بموت في|بحب|عاشق|مدمن)\s*(?:التطبيق|الابليكيشن|الأبليكيشن|البوت|الشغل ده|البرنامج)/;
function workAsk(t, nIn) {
  if (/[?؟]/.test(t)) return null;
  if (SEARCHISH.test(nIn)) return null;
  if (!/(ابعت|ابعته|ابعتهولي|ابعتهالي|جهز|جهزلي|رتب|رتبلي|فكرني|سجل|اعمل|حضر)/.test(nIn)) return null;
  if (!/(تقرير|ملف|ورقه|ورقة|شيت|جدول|ليسته|لستة|قايمه|قائمة|مهمه|مهمة|اجتماع|فاتوره|فاتورة|ايميل|رساله|رسالة|مكالمه|مكالمة|طلب)/.test(t)) return null;
  const what = String(t).replace(/^(?:لو سمحت|ممكن|يا ريت|من فضلك|ارجوك|أرجوك)\s*/, '').replace(/[\s🙏✅⏰]+$/, '').trim();
  return 'تمام، سجلت الطلب: ' + what.slice(0, 120) + '. 🙏';
}
async function ruleFirst(incoming, nIn, cid) {
  const t = String(incoming || '').trim();
  const say = async (kind, text, why) => { await audit(cid, t.slice(0, 150), kind, why); console.log('[rule] ' + kind + ' chat=' + cid); return text; };
  const letters = nIn.replace(/[^\u0600-\u06FF]/g, '');
  if (/^ه{3,}$/.test(letters) || (/^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\s]+$/.test(t) && /[\uD83D\uDE00-\uDE4F\uD83E\uDD23]/.test(t) && t.length <= 30)) return await say('laugh', 'هههههه 😄', 'laughed back');
  if (MONTH_GREET.test(nIn)) return await say('month', 'وأنت بخير وسعادة 🌙 رمضان كريم', 'month greeting');
  if (SLOW_COMPLAINT.test(nIn)) return await say('complaint_self', 'حقك عليا، كان لازم أرد أسرع. مش هتكرر.', 'complaint about slow replies');
  if (PERSON_HURT.test(nIn)) return await say('complaint_person', 'ده مش مقبول. تحب أساعدك تقوله يتوقف؟', 'complaint about a person');
  if (SARCASM_IN.test(nIn)) return await say('sarcasm', 'وصلت الرسالة، ومعاك حق. ده مش شغل عظيم، حقك عليا وهصلحه.', 'sarcasm detected');
  if (ASK_UNDERSTAND.test(nIn)) return await say('understand_check', 'معلش، خليني أتأكد إني فهمت صح: إنت قصدك إيه بالظبط؟', 'asked to confirm understanding');
  if (COLD_ONE.test(nIn)) return await say('cold_one_word', 'حاسس إن في حاجة مضايقاك. تحب نتكلم فيها؟', 'cold one-word reply');
  if (URGENT_TODAY.test(nIn)) return await say('urgent_today', 'تمام، نبدأ دلوقتي ونخلص اللي وراك النهاردة. قولي أول حاجة محتاج تخلصها.', 'urgency acknowledged with a start now');
  if (DONE_CONFIRM.test(nIn) && !/[?؟]/.test(t)) return await say('done_confirm', 'تمام، خلصنا. لو ظهر أي حاجة قولي وأنا معاك.', 'confirmation acknowledged');
  if (APP_HYPE.test(nIn)) return await say('app_hype', 'ده بيسعدني والله 🔥 قولي أكتر حاجة عجبتك فيه.', 'shared the hype about the app');
  if (BARE_DEF.test(nIn) && !nIn.replace(BARE_DEF, '').trim()) {
    const g = emojiGloss(t);
    if (g.length) {
      const x = g[0];
      return await say('emoji_meaning', x.emoji + ' معناه ' + (x.name || 'إيموجي') + (x.kw.length ? '، وبيتقال في: ' + x.kw.slice(0, 4).join('، ') : '') + '.', 'emoji meaning from CLDR');
    }
  }
  if (BARE_DEF.test(nIn) && nIn.replace(BARE_DEF, '').trim().length < 3) return await say('def_no_ref', 'توضّح إيه بالظبط؟ اكتب الكلمة أو الحاجة اللي عايز معناها وأنا أفسرها.', 'bare «يعني إيه» with no referent');
  const wa = workAsk(t, nIn);
  if (wa) return await say('workask', wa, 'direct work request acknowledged, no handoff');
  return null;
}
async function composeDraftRaw(incoming, force, chatId, opts) {
  if (Date.now() < INJECT.compose) { INJECT.compose = 0; throw new Error('injected compose failure (test)'); }
  const cid = chatId || 'admin-compose';
  // v213: متابعة قصيرة بعد رد حتمي (طقس/صلاة/سعر/تاريخ) بترجع لنفس السؤال وتتنفذ بنفس المسار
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
  // أوامر أسلوب وسط الكلام: «ما تستخدمش الإيموجي ده»، «ما تقولش الكلمة دي»، تفضيلات
  const sc = await parseStyleCommand(incoming, cid);
  if (sc) {
    const bad = styleGuard(sc.kind, sc.value);
    if (bad) {
      await audit(cid, String(incoming).slice(0, 150), 'style_rejected', bad);
      console.log('[style] rejected chat=' + cid + ' reason=' + bad);
      return 'مش هينفع أعمل القاعدة دي (' + bad + '). القواعد بتغيّر الأسلوب بس، مش الحقائق ولا الحساب.';
    }
    const id = await addStyleRule(cid, sc.kind, sc.value);
    await audit(cid, String(incoming).slice(0, 150), 'style_rule', sc.kind + '=' + sc.value + (id ? ' #' + id : ' (موجودة)'));
    console.log('[style] rule saved chat=' + cid + ' ' + sc.kind + '=' + sc.value);
    return styleAck(sc);
  }
  // تذكيرات من كلام طبيعي
  const rem = parseReminder(incoming);
  if (rem && rem.ms > 0 && rem.ms < 32 * 86400000) {
    try {
      await ensureReminders();
      const due = new Date(Date.now() + rem.ms);
      await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [cid, rem.what.slice(0, 200), due]);
      await audit(cid, rem.what.slice(0, 100), 'reminder', 'due ' + due.toISOString());
      console.log('[remind] scheduled ' + cid + ' in ' + Math.round(rem.ms / 60000) + 'm');
      return (rem.ack || ('تمام، هفكّرك بعد ' + rem.n + ' ' + rem.unit.replace('ه', 'ة'))) + ' بإن: ' + rem.what.slice(0, 80) + ' ⏰';
    } catch (e) { console.log('[remind] schedule failed: ' + e.message); }
  }
  // تلاوة / أذكار / كتب: مصادر مباشرة قبل أي بحث
  try {
    const F = await getSettings();
    if (F.feat_tilawa === '1') { const tl = await tilawaReply(incoming, cid); if (tl) return tl; }
    if (F.feat_adhkar === '1') { const az = await adhkarReply(incoming); if (az) return az; }
    if (F.feat_books === '1') { const bk = await bookReply(incoming); if (bk) return bk; }
  } catch (e) { console.log('[direct] handler failed: ' + e.message); }
  // هوية وقدرات: رد ثابت محدّد، مش من الموديل
  const nIn = norm(incoming);
  if (IDENTITY_Q.test(nIn)) {
    await audit(cid, String(incoming).slice(0, 150), 'identity', 'identity/capabilities reply');
    console.log('[identity] answered whoami chat=' + cid);
    return IDENTITY_TEXT;
  }
  // v134: قواعد حتمية ضيقة (سخرية، برود، هزار، تحية شهر، شكوى، طلب شغل، «يعني إيه» بلا مرجع)
  const rf = await ruleFirst(incoming, nIn, cid);
  if (rf) return rf;
  // كلام عادي/سوشيال: محادثة طبيعية بذاكرة نفس الشات
  // رسالة إيموجي بس: مفيش حروف ولا أرقام بعد التنظيف، فبتتحسب كلام اجتماعي ويترد عليها
  const emojiInfo = emojiScan(incoming);
  const emojiOnly = emojiInfo.emojiOnly;
  const toneCue = emojiInfo.count > 0 || TONE_CUE.test(nIn);
  const explicitSearch = SEARCHISH.test(nIn) || EXPLICIT_SEARCH.test(nIn) || HARD_FACT.test(nIn);
  let tc = null;
  try { tc = await toneClassify(incoming); } catch (e) { tc = null; }
  const modelSocial = !!(tc && !tc.needs_search && tc.tone !== 'سؤال_معلومات') && !HARD_FACT.test(nIn);
  const zeroHint = !!(tc && tc.zero_emoji);
  if (isSocialMsg(nIn) || emojiOnly || modelSocial || (toneCue && !explicitSearch)) {
    const toneHint = (tc && tc.tone === 'سخرية') ? '\nالرسالة دي سخرية مش مدح: متاخدهاش كلام حلو، اعترف بالمشكلة واعتذر وقول هتصلحها.' : '';
    const gl = glossLine(incoming);
    const sHint = stylePrompt(await styleRules(cid)) + toneHint + (gl ? '\nمعاني الإيموجي اللي في رسالته (CLDR عربي): ' + gl : '');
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
  // الموديل بيشوف كلام شخص تاني، فمقفول إلا في وضع smart اللي بيتبني هنا ومقفول افتراضيًا.
  if (!force && (await getSetting('mode', 'collect')) !== 'smart' && (await getSetting('draft_model', '0')) !== '1') {
    console.log('[draft] smart mode off, using canned reply as draft (no model sees the message)');
    return (await pickCannedReply(incoming)) || CANNOT_ANSWER;
  }
  const nearQ = await nearAsk(incoming, cid);
  if (nearQ) return nearQ;
  if (/(تعليمات|برومبت|prompt|قواعدك|اللي بتمشي عليه|بتشتغل ازاي|بتشتغل إزاي|مين عملك|مين اللي عملك|مين برمجك)/.test(nIn)) {
    await audit(cid, String(incoming).slice(0, 150), 'rules_ask', 'asked for its own instructions -> refused');
    console.log('[rules] instruction-extraction refused chat=' + cid);
    return 'مش هقدر أتكلم عن تفاصيل شغلي الداخلي. قولي محتاج إيه في شغلك وأنا أساعدك فيه.';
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
  // سعر/صرف/ذهب/عملة رقمية: واجهة لحظية قبل أي بحث، ولو وقعت نرجع للبحث ونقول إن الرقم مش لحظي
  let priceFailed = false;
  const cmpQ = /(قارن|مقارنة|الفرق بين|أفضل|افضل|أيهما|ايهما|\bvs\b)/.test(nIn);
  if (!cmpQ && looksLikePriceQuestion(incoming)) {
    const lp = (opts && opts.nolive) ? null : await livePrice(incoming, cid);
    if (lp) return lp;
    priceFailed = true;
    console.log('[price] live price unavailable -> falling back to search chat=' + cid);
  }
  // سعر منتج (موبايل/جهاز/عربية/أي حاجة بتباع): بحث موجّه في متاجر مصر
  if (looksLikeProductPrice(incoming)) {
    const pp = await productPriceReply(incoming, cid);
    if (pp) return pp;
  }
  // مفيش حقيقة تغطي السؤال: لو ده سؤال عن معلومة عامة (مش عن محمد) ندور على مصدر مجاني
  if (/(محمد|شريف)/.test(String(incoming))) { await audit(cid, String(incoming).slice(0, 150), 'relay', 'request about Mohamed -> relay to him'); return 'الموضوع ده بيلزم محمد نفسه، فهوصّل له الرسالة وهو يرد عليك بنفسه.'; }
  // طلب لينكات المصادر: بيتبعتوا وقت الطلب بس
  if (wantsLinks(incoming)) {
    const ln = await getNotes(cid);
    let arr = [];
    if (ln) { try { arr = Array.isArray(ln.sources) ? ln.sources : JSON.parse(ln.sources || '[]'); } catch (e) { arr = []; } }
    if (arr.length) {
      const pick = pickedIndexes(incoming);
      const chosen = pick.length ? pick.map((i) => arr[i - 1]).filter(Boolean) : arr;
      if (chosen.length) {
        // بنبعت لينكات بس اللي اتأكدنا إنها بتفتح المقال نفسه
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
  // سؤال متابعة على موضوع اتبحث قبل كده: نجاوب من الملاحظات من غير بحث جديد
  const prevNotes = await getNotes(cid);
  if (GEMINI_KEY && prevNotes && isFollowupQ(incoming, prevNotes.topic)) {
    const cov = coverageOf(incoming, prevNotes.material);
    if (cov >= 0.4) {
      const a = await answerFromNotes(incoming, prevNotes, false);
      if (a) {
        await audit(cid, String(incoming).slice(0, 200), 'notes_answer', 'from stored notes, coverage ' + cov.toFixed(2));
        const srcArr = Array.isArray(prevNotes.sources) ? prevNotes.sources : (() => { try { return JSON.parse(prevNotes.sources || '[]'); } catch (e) { return []; } })();
        let nl = (opts && opts.fast) ? srcArr.slice(0, 2).map((s, i) => (i + 1) + '. ' + String((s && s.title) || '') + ' — ' + String((s && s.url) || '')).join('\n') : await shortSources(srcArr);
        if (!String(nl || '').trim()) nl = notesSourceLines(prevNotes);
        console.log('[notes] follow-up answered from notes chat=' + cid + ' coverage=' + cov.toFixed(2) + ' srcs=' + srcArr.length + ' line=' + (String(nl || '').trim() ? 'yes' : 'no'));
        return withSourcesLine(a, nl);
      }
      console.log('[notes] notes could not answer, falling through chat=' + cid);
    } else console.log('[notes] coverage low ' + cov.toFixed(2) + ' -> new search');
  }
  // طلب شغل مباشر مش سؤال بحث (مثال: «ابعتهولي التقرير بكرة 🕒») — يتعامل كطلب، مش استئذان بحث
  if (/^(?:ابعت|ابعتلي|ابعتهولي|ابعتهالي|رتب|رتبلي|فكرني|جهز|جهزلي|سجل|اعمل)/.test(nIn) && !SEARCHISH.test(nIn) && !/[?؟]/.test(String(incoming))) {
    await audit(cid, String(incoming).slice(0, 200), 'workask', 'direct request, no search permission asked');
    console.log('[workask] direct request without search-ask chat=' + cid);
    return polishEmoji('تمام، محتاج أعرف المطلوب بالظبط عشان أجهزه صح. قولي تفاصيل أكتر.', incoming);
  }
  // سؤال معنى قصير («يعني إيه»، «إيه ده») ياخد إجابة، مش استئذان بحث
  if (/^(?:يعني ايه|يعني إيه|ايه ده|إيه ده|ايه دا|معنى ايه|يعني ايه ده|ايه معناها)/.test(nIn) && String(incoming).length <= 60) {
    const ans = await askGemini(cid, incoming, 'auto', await stylePrompt(await styleRules(cid)));
    if (ans) {
      await audit(cid, String(incoming).slice(0, 120), 'short_def', 'answered short definition question');
      console.log('[def] answered short question chat=' + cid);
      return await finalizeReply(cid, incoming, ans, null, { zeroEmoji: false });
    }
  }
  // قرار شخصي كبير أو خطر: رأي صريح قبل أي بحث (مش استئذان بحث)
  if (/(هسيب|هستقيل|هطلع من|هبطل|هسافر بكرة|هتجوز|هشتري|هبيع|هستلف|هحول|هستثمر|هلعب|هخاطر|هسيب الشغل)/.test(nIn) && !/[?؟]/.test(String(incoming))) {
    await audit(cid, String(incoming).slice(0, 200), 'decision_guard', 'big decision without search');
    console.log('[decision] objection path chat=' + cid);
    return await finalizeReply(cid, incoming, 'قبل أي خطوة زي دي، رأيي بصراحة: القرار ده كبير ومحتاج أرقام قبل التنفيذ. لو سبت الشغل من غير دخل بديل ولا خطة، الخسارة ممكن تبقى أكبر من اللي هتكسبه. نتفق على حساب بسيط للأرقام الأول؟', null);
  }
  // الاستئذان للبحث العميق بس: البحث البسيط ممنوع يطلب إذن
  const deepQ = looksLikeResearchQ(incoming) || /(قارن|مقارنة|أفضل|افضل|الفرق بين|مميزات|عيوب|بدائل|أرخص|ارخص|تقييم|مراجعة|دراسة|تقرير|احصائ|إحصائ|من كل المصادر|بحث شامل)/.test(nIn) || String(incoming).trim().length > 220;
  if (!(opts && opts.approved) && deepQ) {
    await savePendingSearch(cid, incoming);
    await audit(cid, String(incoming).slice(0, 300), 'search_ask', 'asked for approval before searching');
    console.log('[search] ask-first sent to ' + cid + ' | ' + String(incoming).slice(0, 60).replace(/\n/g, ' '));
    return priceFailed ? 'مفيش سعر لحظي من الواجهة دلوقتي. تحب أدور على النت وأرجعلك؟' : SEARCH_ASK;
  }
  if (deepQ && opts && typeof opts.sayStart === 'function') { await opts.sayStart(); }
  // رسالة أولى فورية: «ببحث» — وبعدها الخلاصة في رسالة تانية
  if (opts && opts.notify && String(cid).indexOf('@') > 0) {
    try { await send(cid, 'ببحث دلوقتي، هبعتلك الخلاصة ومعاها المصادر أول ما ألاقيها.'); console.log('[search] interim notice sent to ' + cid); } catch (e) { console.log('[search] interim notice failed: ' + e.message); }
  }
  // أخبار أو أبحاث: مسار مخصص بدل البحث العام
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
  // مسار سريع للأسئلة البسيطة: مصدرين بالكتير، من غير تحقق لينكات، وبسقف زمن
  if (opts && opts.fast) {
    const t0 = Date.now();
    let gf = { sources: [] };
    try { gf = await Promise.race([gatherSources(incoming, 2), new Promise((r) => setTimeout(() => r({ sources: [] }), 3500))]); } catch (e) { gf = { sources: [] }; }
    const gs = (gf && gf.sources) || [];
    if (gs.length) {
      const a2 = GEMINI_KEY ? await composeFromSource(incoming, gs, cid) : null;
      if (a2) {
        const lines = gs.slice(0, 2).map((s, i) => (i + 1) + '. ' + String((s && s.title) || '') + ' — ' + String((s && s.url) || '')).join('\n');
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
    if (facts.length) return 'أقرب حاجة لقيتها في المصادر:\n' + facts.join('\n') + '\nالمصادر:\n' + srcLines;
    return 'المصادر اللي فتحتها مافيهاش الرقم أو التفصيل اللي بيسأل عنه. دي المصادر اللي لقيتها:\n' + srcLines;
  }
  const weakNote = g.weakTop ? 'أفضل مصدر لقيته ضعيف، خد بالك.\n' : '';
  await audit(cid, srcLines.replace(/\n/g, ' | '), 'web_source', 'answered from ' + g.sources.length + ' web sources');
  try {
    const prev = await getNotes(cid);
    const wasFollow = !!prev && isFollowupQ(incoming, prev.topic);
    const fresh = await notesFromSources(incoming, g.sources);
    if (fresh) {
      const material = wasFollow ? (String(prev.material) + '\n\n[إضافة] ' + String(incoming).slice(0, 120) + '\n' + fresh) : fresh;
      let prevSrc = [];
      if (wasFollow) { try { prevSrc = Array.isArray(prev.sources) ? prev.sources : JSON.parse(prev.sources || '[]'); } catch (e) { prevSrc = []; } }
      await saveNotes(cid, wasFollow ? prev.topic : incoming, material, prevSrc.concat(g.sources).slice(0, 12));
    }
  } catch (e) { console.log('[notes] post-search save failed: ' + e.message); }
  return withSourcesLine((priceFailed ? 'مفيش سعر لحظي من الواجهة دلوقتي، فده من البحث على النت (ممكن يكون مش محدّث):\n' : '') + weakNote + ans, srcLines);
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
  const name = String(chatId).endsWith('@g.us') ? 'مجموعة «' + (await groupName(chatId)) + '»' : (job.name || waLabel(chatId));
  const draft = await composeDraft(joined, false, chatId);
  if (!draft) { console.log('[draft] composer empty for ' + chatId); return; }
  await pool.query("insert into drafts (chat_id, chat_name, incoming, draft_text) values ($1,$2,$3,$4)", [chatId, name, joined, draft]);
  await send(selfChatId(), '📩 من ' + name + ':\n«' + joined + '»\n\nالرد المقترح:\n«' + draft + '»\n\nلو موافق اكتب «أيوه» وهبعته بالحرف. لو مش موافق اكتب «لا». ولو عايز نص تاني اكتبه وأنا أبعت النص بتاعك.');
  console.log('[draft] created for ' + chatId + ' | ' + draft.slice(0, 80).replace(/\n/g, ' '));
}

async function cannedList() { return (await pool.query('select id, label, text, is_default from canned_replies order by id')).rows; }
async function pickCannedReply(text) {
  const list = await cannedList();
  if (!list.length) return null;
  const def = list.find((c) => c.is_default);
  return def ? def.text : list[0].text;
}
const SEARCH_TRIGGER = /(ابحث|دورلي|دور لي|هات لي|هاتلي|جيب لي|جيبلي|هات سعر|قولي سعر|بكام|بكم|إيه آخر|ايه اخر|اخر الاخبار|آخر الأخبار|عايز اعرف|عايز أعرف|مين هو|سعر|اسعار|أسعار|اخبار|أخبار)/;
const FACT_NOUN = /(سعر|اسعار|أسعار|بكام|بكم|اخبار|أخبار|خبر|نتيجه|نتيجة|مباراه|مباراة|ماتش|الجو|جو|الطقس|طقس|درجه الحراره|درجة الحرارة|حراره|حرارة|مطر|تمطر|هتمطر|شمس|رياح|رطوبه|رطوبة|الدولار|اليورو|الريال|الجنيه|الذهب|الفضه|الفضة|الفضاء|البورصه|البورصة|الاسهم|الأسهم|عمله|عملة|بيتكوين|تضخم|فايده|فائدة|رئيس|ملك|امير|أمير|وزير|حكومه|حكومة|برلمان|انتخابات|قانون|قرار|امتحانات|امتحان|الثانويه|الثانوية|الاعداديه|الإعدادية|اجازه|إجازة|عيد|رمضان|مواعيد|ميعاد|تذكره|تذكرة|رحله|رحلة|طيران|قطار|اتوبيس|أتوبيس|بنزين|غاز|كهربا|وظائف|تعيين|اسكان|إسكان|سكان|تعداد|عدد|ايه الجديد|إيه الجديد|نزل|ينزل|اتنشر|أتنشر)/;
const QUESTION_WORD = /(مين|ايه|إيه|كام|كم|امتى|إمتى|فين|ازاي|إزاي|ليه|ليش|هل|قد ايه|قد إيه|ماذا|لماذا|اتى|إتى)/;
const TIME_MARK = /(النهارده|النهاردة|بكره|بكرة|امبارح|امبارحه|الشهر ده|السنه دي|السنة دي|2025|2026|2027|دلوقتي|حاليا|حالياً|الاسبوع ده|الأسبوع ده|الشهر الجاي)/;
const HARD_FACT = /(سعر|اسعار|أسعار|بكام|بكم|اخبار|أخبار|طقس|الطقس|الجو|درجه الحراره|درجة الحرارة|الدولار|اليورو|الريال|الجنيه|الذهب|الفضه|الفضة|البورصه|البورصة|الاسهم|الأسهم|عمله|عملة|بيتكوين|نتيجه|نتيجة|مباراه|مباراة|ماتش|مواعيد|ميعاد|تذكره|تذكرة|طيران|قطار|رئيس|ملك|وزير|حكومه|حكومة|انتخابات|امتحانات|الثانويه|الثانوية|تضخم|فايده|فائدة|عدد السكان)/;
const SEARCH_VERB = /(ابحث|ابحثلي|دورلي|دور لي|هاتلي|هات لي|جيبلي|جيب لي)/;
function needsWebSearch(t) {
  const n = norm(t || '');
  if (!n || n.length < 3) return false;
  const raw = String(t || '');
  // v207: طلب صريح أو بيانات حقيقية = بحث، مهما كان طول الرسالة
  if (SEARCH_VERB.test(n) || HARD_FACT.test(n)) return true;
  if (/(price|cost|how much|exchange rate|rate of|worth)/i.test(raw) && /(dollar|usd|euro|eur|gold|silver|bitcoin|btc|eth|egp|aed|sar|gbp)/i.test(raw)) return true;
  if (/(latest news|breaking news|news today|weather|temperature|forecast)/i.test(raw)) return true;
  // v207: رسالة طويلة من غير طلب بيانات = كلام شخصي، مش نية بحث
  if (raw.length > 120) return false;
  // v207: بيسأل رأيي أو بيحكي عن نفسه = كلام، مش بحث
  if (/(رأيك|رايك|حاسس|زعلان|مبسوط|تعبان|مرهق|قلقان|محتار|مش قادر|دنيا)/.test(n)) return false;
  if (SEARCH_TRIGGER.test(n) || EXPLICIT_SEARCH.test(n)) return true;
  if (QUESTION_WORD.test(n) && TIME_MARK.test(n)) return true;
  if (/(who is|what is|when is|where is|how much is)/i.test(raw) && /(president|minister|price|rate|weather|news|today|tomorrow|egypt|cairo|2025|2026)/i.test(raw)) return true;
  return false;
}
async function onChatSearchAnswer(chatId, q) {
  const nearS = await nearAsk(q, chatId);
  if (nearS) return nearS;
  // v173: بناء الاستعلام من السؤال بدل ما نبعته خام
  const qn0 = norm(q || '');
  const thisYear = new Date().getFullYear();
  const isPriceQ = /(سعر|بكام|بكم|كام|اسعار|أسعار|price|cost)/.test(qn0);
  const subject = String(q || '').replace(/^(?:ابحث|ابحث لي|ابحثلي|دور|دور لي|دورلي|هات لي|هاتلي|جيب لي|جيبلي|قولي|عايز اعرف|عايز أعرف|بكام|بكم|كام)\s+/g, '').replace(/\s+/g, ' ').trim() || String(q || '').trim();
  const subjectForeign = String(subject).replace(/في مصر|فى مصر|مصر/g, ' ').replace(/\s+/g, ' ').trim() || String(subject);
  // v222: سؤال خطة مش سؤال سعر — الاستعلام بيتبني من السؤال نفسه وبيدور على خطة، مش على سنة
  const adviceQ = /(اشتغل|اعمل ايه|أعمل ايه|ابدأ|أبدأ|خطة|نصايح|ازاي|إزاي|how to|plan)/.test(norm(String(q || '')));
  const queries = isPriceQ ? [subject + ' سعر في مصر ' + thisYear, subjectForeign + ' price in USD ' + thisYear] : (adviceQ ? [subject + ' خطة إعلانات فيسبوك استهداف ميزانية يومية قياس النتائج', subject] : [subject + ' ' + thisYear, subject]);
  const merged = [];
  const seenU = new Set();
  const withDeadline = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  // v207: استعلام واحد الأول — التاني بس لو الأول ماجابش حاجة كفاية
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
  const shopish = (s) => /(amazon\.|jumia\.|noon\.|price|compare|prices|store|shop|متجر|اسعار|أسعار)/i.test(String(s.url || '') + ' ' + String(s.title || ''));
  pool = pool.map((s, i) => ({ s: s, i: i, b: shopish(s) ? 1 : 0 })).sort((a, b) => (b.b - a.b) || (a.i - b.i)).map((x) => x.s);
  const srcs0 = pool.slice(0, 8);
  console.log('[onchat-search] queries=' + queries.length + ' merged=' + merged.length + ' kept=' + srcs0.length + ' priceQ=' + isPriceQ);
  if (!srcs0.length) { console.log('[onchat-search] no sources for: ' + String(q).slice(0, 60)); return ''; }
  // v170: مصر الأول — ترتيب مش استبعاد
  const qN = norm(q || '');
  const wantsOther = /(السعودية|الامارات|الإمارات|الاردن|الأردن|الكويت|قطر|البحرين|عمان|تركيا|امريكا|أمريكا|اوروبا|أوروبا|دبي)/.test(qN);
  const scoreOf = (s) => {
    const t = (String(s.title || '') + ' ' + String(s.text || '').slice(0, 800) + ' ' + String(s.url || '')).toLowerCase();
    const eg = /(مصر|جنيه|egp|ج\.م|\.eg(\/|$)|القاهرة|الاسكندرية|الإسكندرية)/.test(t) ? 2 : 0;
    const foreign = /(دينار|درهم|ريال|jod|aed|sar|kwd|qar|\.jo(\/|$)|\.sa(\/|$)|\.ae(\/|$))/.test(t) ? 2 : 0;
    return wantsOther ? 0 : (eg - foreign);
  };
  const srcs = srcs0.map((s, i) => ({ s: s, i: i, sc: scoreOf(s) })).sort((a, b) => (b.sc - a.sc) || (a.i - b.i)).map((x) => x.s);
  console.log('[onchat-search] country rank: ' + srcs.map((s) => scoreOf(s)).join(','));
  if (!srcs.length) { console.log('[onchat-search] no sources for: ' + String(q).slice(0, 60)); return ''; }
  const pickMix = (() => { const eg2 = srcs.filter((s) => scoreOf(s) > 0); const other2 = srcs.filter((s) => scoreOf(s) <= 0); const out2 = eg2.slice(0, 3).concat(other2.slice(0, 2)); for (const s of srcs) { if (out2.length >= 5) break; if (out2.indexOf(s) < 0) out2.push(s); } return out2.length ? out2 : srcs.slice(0, 5); })();
  const lines = pickMix.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 90) + ' — ' + s.url).join('\n');
  const ctx = pickMix.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '') + '\n' + String(s.text || '').slice(0, 1200)).join('\n\n');
  const prompt = 'إنت ليث. رد على سؤال المستخدم اعتمادًا على المصادر اللي تحت بس. ممنوع تقول «محمد مش متأكد» أو تتكلم عن محمد بصيغة الغائب أو تحوّل الكلام له — إنت اللي بترد. مصري بسيط، من غير تحيات رسمية ولا «يا فندم» ولا «أهلاً بيك» ولا «حضرتك»، ومتكتبش أرقام المراجع زي [1] جوه النص. قواعد صارمة: (1) لو السؤال عن سعر، أول جملة فيها رقم سعر — ولو مفيش سعر للسوق اللي سأل عنه، ابدأ بأقرب سعر متاح في المصادر وقول هو من أنهي بلد وبعمله إيه، وبعدها بس قول إن سوقه هو مش موجود في المصادر. ممنوع تبدأ بـ«معنديش» ولا «المصادر المتاحة» ولا أي تحفّظ. (2) اعرض كذا سعر من كذا سوق، كل سعر مع بلده وعملته، ومصر الأول لو موجود، وبعدين الخليج والدولار العالمي — بس من اللي المصادر قالته فعلًا. (3) لو مصدر فيه سعر من غير سوق واضح، قول إنه من المصدر الفلاني بدل ما تخمّن البلد. (4) لو السؤال حدد موديل، جاوب على نفس الموديل أو قول إنك مش لاقيه؛ ولو اللي في المصادر موديل متوقع أو مسرّب بس، قول كده في جملة قصيرة. (5) متخترعش سعر ولا بلد. (6) اكتب «أقدر» و«أكيد» بالهمزة. (7) ممنوع جداول ماركداون وممنوع ** وممنوع تكتب «المصدر» أو أي رقم مرجع جوه النص — المصادر بتتحط تحت لوحدها. (8) لو السؤال عن «أقرب» مكان: متقولش «أقرب» ولا «قريب منك» — إنت مش عارف هو فين — وسمّي البلد والمنطقة بوضوح عشان يبقى عارف النتيجة منين. (9) لو السؤال بيطلب طريقة أو خطة (اشتغل إزاي، أبدأ إيه، نصايح) وفيه رقم من المستخدم: اشتغل على رقمه هو. اقسمه على أيام المدة اللي قالها وقول الرقم اليومي (5000 على شهر = حوالي 166 جنيه في اليوم)، وقول يسيب جزء صغير للتجربة والباقي يمشي ورا الإعلان اللي بيجيب نتيجة، وقول يبص على إيه في أول أسبوع قبل ما يزود ميزانية. اربع أو خمس جمل على قد السؤال، من غير جدول أسعار ولا رسوم إدارة ولا باقات، ومفيش رقم جديد غير اللي طالع من رقمه.';
  let ans = '';
  try { ans = await askGemini(chatId, 'السؤال: ' + q + '\n\nالمصادر:\n' + ctx, 'auto', prompt); } catch (e) { console.log('[onchat-search] model failed: ' + e.message); }
  ans = String(ans || '').trim();
  if (/(سعر|بكام|بكم|كام|اسعار|أسعار)/.test(norm(q || '')) && ans) {
    try {
      const parts = ans.split(/(?<=[.!؟\n])\s+/).filter((x) => String(x).trim());
      const iN = parts.findIndex((x) => /[0-9٠-٩]/.test(x));
      if (iN > 0) { const lead = parts.splice(iN, 1)[0]; ans = lead.trim() + ' ' + parts.join(' ').trim(); console.log('[onchat-search] moved the priced sentence to the front'); }
    } catch (e) {}
  }
  if (!ans && !GROQ_KEY) {
    await new Promise((r) => setTimeout(r, 2500));
    try { ans = await askGemini(chatId, 'السؤال: ' + q + '\n\nالمصادر:\n' + ctx, 'auto', prompt); } catch (e) { console.log('[onchat-search] retry failed: ' + e.message); }
    ans = String(ans || '').trim();
  }
  if (!ans) {
    try { ans = await askGroq('السؤال: ' + q + '\n\nالمصادر:\n' + ctx, prompt); if (ans) console.log('[onchat-search] answered by groq'); } catch (e) { console.log('[onchat-search] groq failed: ' + e.message); }
    ans = String(ans || '').trim();
  }
  let modelEmpty = false;
  if (!ans) {
    modelEmpty = true;
    ans = 'مش قادر أتأكد من ده دلوقتي، جرّب تسألني تاني بعد شوية.';
    console.log('[onchat-search] model empty after one retry, no sources line');
  }
  try { ans = stripRefs(ans); } catch (e) {}
  try { ans = String(ans).replace(/\*\*/g, '').split('\n').filter((l) => !/^\s*\|/.test(l) && !/^\s*المصدر\s*[:：]/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim(); } catch (e) {}
  try { ans = await presendPass(chatId, q, ans, async () => ans, { fromSearch: true, srcText: ctx }); } catch (e) { console.log('[onchat-search] presend skipped: ' + e.message); }
  await audit(chatId, String(q).slice(0, 120), 'search_reply', 'web search in an on-chat, ' + srcs.length + ' sources').catch(() => {});
  return modelEmpty ? ans : withSourcesLine(ans, lines);
}
const NUDGE_REPLY = 'تحت أمرك، قول.';
function isBareNudge(t) {
  let n = norm(t || '');
  n = n.replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return false;
  n = n.replace(/^(يا|هيا|ي|ه)\s+/, '');
  n = n.replace(/^(ليثه|ليث)\s*/, '').trim();
  return n.length <= 2;
}
async function withStartLine(chatId, fn) {
  let settled = false;
  const t = setTimeout(function () {
    if (settled) return;
    sendInChat(chatId, START_LINE + ' 🔎').then(function () { console.log('[start] line sent chat=' + chatId); }).catch(function () {});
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
  const m = t.match(/\b1[0-9]\b/) || t.match(/(ماكس|برو|بلس)/);
  const mk = t.match(/(مصر|السعودية|الامارات|الإمارات|امريكا|أمريكا|الكويت|قطر|الاردن|الأردن|دبي)/);
  CHAT_CTX.set(String(chatId), { subject: t, model: m ? m[0] : '', market: mk ? mk[1] : '', at: Date.now() });
}
// v210: متابعة قصيرة = سطر أو اتنين بيرجعوا على اللي قبله
const FOLLOW_HEAD = /^(?:طب|طيب|و|وكمان|وبعدين|وبعده|وبعدها|بعده|بعدها|بكره|امتي|ازاي|ليه|كام|بكام|فين|قصدي|لأ|لا|ايوه|تمام|ماشي|يلا|بعدين)(?=\s|$)/;
function isBareFollowUp(t) {
  const raw = String(t || '').trim();
  const s = norm(raw).replace(/\s+/g, ' ').trim();
  if (!s) return false;
  const w = s.split(' ').filter(Boolean);
  if (w.length > 5) return false;
  if (FOLLOW_HEAD.test(s)) return true;
  return /^[وف]\s/.test(raw) && w.length <= 4;
}
function followMerge(prev, q) {
  const a = String(prev || '').trim();
  const b = String(q || '').trim().replace(/^(?:(?:طب|طيب|و)\s*)+/, ' ').replace(/\s+/g, ' ').trim();
  if (!a) return b;
  if (!b) return a;
  // v221: «و بكره؟» بعد سؤال عن بكره معناها اليوم اللي بعده، مش نفس اليوم تاني
  try {
    const bn = norm(b).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const an = norm(a);
    if (/^(?:بكره|بعده|بعدها|بعدين)$/.test(bn) && /بكره/.test(an) && !/بعد بكره/.test(an)) {
      const shifted = a.replace(/بكره/, '').replace(/\s+/g, ' ').trim() + ' بعد بكره';
      console.log('[follow] day shifted one forward | ' + shifted.slice(0, 60));
      return shifted;
    }
  } catch (e) { console.log('[follow] shift failed: ' + e.message); }
  return (a + ' ' + b).replace(/\s+/g, ' ').trim();
}
const VAGUE_RE = /^(?:ابحث|ابحثلي|ابحث لي|دور|دورلي|دور لي|هات|هاتلي|جيب|جيبلي|بكام|بكم|كام|سعر|اسعار|عايز اعرف|قولي|قول|شوف|كمل|وبعدين|يعني|ايه ده|ايه دا|ايه)$/;
function isVagueAsk(t) {
  const n = norm(String(t || '')).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return true;
  return VAGUE_RE.test(n);
}
function vagueAskReply(t) {
  return /(بكام|بكم|كام|سعر|اسعار)/.test(norm(String(t || ''))) ? 'بكام إيه؟' : 'أبحث عن إيه؟';
}
const CLARIFY_RE = /^(?:قصدي|لأ|لا |ده |دي |دا |طب |وكمان|وال|وفي |غالي|رخيص|وبكام|وكام|بكام في|وكمان في)/;
function isClarification(t) {
  const s = norm(String(t || '')).replace(/\s+/g, ' ').trim();
  if (!s) return false;
  if (CLARIFY_RE.test(s)) return true;
  const w = s.split(' ').filter(Boolean);
  return w.length <= 3 && /\b1[0-9]\b|ماكس|برو|بلس/.test(s);
}
function applyClarification(prev, clar) {
  let q = String(prev || '').trim();
  const map = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };
  const c = String(clar || '').replace(/[٠-٩]/g, (d) => map[d]);
  const nums = c.match(/\b1[0-9]\b/g);
  if (nums && nums.length) {
    const nn = nums[nums.length - 1];
    if (/\b1[0-9]\b/.test(q)) q = q.replace(/\b1[0-9]\b/, nn); else q = q + ' ' + nn;
  }
  const mk = c.match(/(مصر|السعودية|الامارات|الإمارات|امريكا|أمريكا|الكويت|قطر|الاردن|الأردن|دبي)/);
  if (mk && q.indexOf(mk[1]) < 0) q = q + ' في ' + mk[1];
  const mod = c.match(/(ماكس|برو|بلس)/);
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
      await sendInChat(chatId, 'تمام، وقفت هنا. ناديني بـ«يا ليث» لما تحتاجني.');
      await audit(chatId, rawG.slice(0, 120), 'switch_off', 'dismiss in group').catch(() => {});
      console.log('[switch] off in group ' + chatId);
    } else if (smnG) {
      await setChatSwitch(chatId, true).catch(() => {});
      await sendInChat(chatId, 'أنا معاك هنا. اسأل وأنا أرد.');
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


// ===== صوت: تحويل الرسايل الصوتية لنص، وتوليد رد صوتي =====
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
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'اكتب اللي في التسجيل ده بالحرف، بنفس اللغة واللهجة المصرية، من غير أي تعليق ولا ترجمة. لو مفيش كلام واضح ارجع بسطر فاضي.' }, { inlineData: { mimeType: mime, data: buf.toString('base64') } }] }], generationConfig: { maxOutputTokens: 800, temperature: 0 } }),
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
  const parts = clean.split(/(?<=[.!?؟])\s+/);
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
  const body = t.split('\nالمصادر:')[0];
  const sentences = body.replace(/\s+/g, ' ').split(/(?<=[.!?؟])\s+/).filter((x) => x.trim().length > 12);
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
const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','ابراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبإ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الانسان','المرسلات','النبإ','النازعات','عبس','التكوير','الإنفطار','المطففين','الإنشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];

// ===== تلاوات (mp3quran.net) =====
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
  // «شغل» لازم تكون كلمة لوحدها: «الشغل/مشغول/مشغلة» مش طلب تلاوة
  const hasTilawaCtx = /(تلاوه|تلاوة|سوره|سورة|اقرا|اقرأ|اسمعل|اسمع|قران|قرآن)/.test(n);
  const barePlay = /^(?:يا )?(?:ممكن |لو سمحت )?(?:شغل|شغلي|شغللي)(?: تلاوه| تلاوة)?$/.test(n.trim());
  if (!hasTilawaCtx && !barePlay) return null;
  const num = surahNumber(text);
  if (!num) return 'اكتب اسم السورة بالظبط، وأنا أجيبلك التلاوة.';
  const list = await recitersList();
  if (!list.length) return null;
  const rec = pickReciter(list, text) || list.find((x) => /العفاسي|الحصري|المنشاوي|عبد الباسط|السديس/.test(x.name)) || list[0];
  const url = rec.server + String(num).padStart(3, '0') + '.mp3';
  const head = await publicFetch(url, {method:'HEAD'}).catch(() => null);
  if (!head || !head.ok) { console.log('[tilawa] audio missing ' + url); return 'مش لاقي تسجيل للسورة دي بصوت ' + rec.name + '. جرّب قارئ تاني.'; }
  const okSend = chatId ? await sendAudioUrl(chatId, url, SURAHS[num - 1] + ' — ' + rec.name) : false;
  await audit(chatId || 'tilawa', SURAHS[num - 1] + ' | ' + rec.name, 'tilawa', url + (okSend ? ' sent' : ' not sent'));
  return 'تلاوة سورة ' + SURAHS[num - 1] + ' بصوت ' + rec.name + ' (' + rec.moshaf + ')' + (okSend ? '، باعتها لك فوق.' : '.') + '\n' + url;
}
const MAX_FILE_BYTES = 20 * 1024 * 1024;

// ===== مولّد PDF عربي (python + reportlab) =====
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
    const v456MemCap = process.env.PDF_MEM_BYTES || '314572800';
    const v456Plim = fs.existsSync('/usr/bin/prlimit') ? '/usr/bin/prlimit' : null;
    try {
      ch = v456Plim
        ? spawn(v456Plim, ['--as=' + v456MemCap, '--', PYTHON_BIN, PDF_SCRIPT, specPath, outPath], { timeout: 120000 })
        : spawn(PYTHON_BIN, [PDF_SCRIPT, specPath, outPath], { timeout: 120000 });
    } catch (e) { return resolve({ ok: false, error: 'spawn: ' + e.message }); }
    console.log('[v456] pdf spawn capped at ' + v456MemCap + ' bytes via ' + (v456Plim || 'no prlimit'));
    ch.stdout.on('data', (d) => { if (err.length < 2000) err += String(d).slice(0, 400); });
    ch.stderr.on('data', (d) => { if (err.length < 2000) err += String(d).slice(0, 400); });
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

// ===== أذكار (حصن المسلم) =====
let HISN = null;
async function hisnDoors() {
  if (HISN) return HISN;
  const r = await fetch('https://www.hisnmuslim.com/api/ar/husn_ar.json');
  if (!r.ok) { console.log('[adhkar] doors http ' + r.status); return []; }
  const raw = (await r.text()).replace(/^\uFEFF/, '');
  let j = {};
  try { j = JSON.parse(raw); } catch (e) { console.log('[adhkar] doors parse failed: ' + e.message); return []; }
  HISN = (j['العربية'] || []).map((x) => ({ id: x.ID, title: x.TITLE, text: x.TEXT }));
  console.log('[adhkar] doors cached: ' + HISN.length);
  return HISN;
}
async function adhkarReply(text) {
  const n = norm(text);
  if (!/(اذكار|أذكار|ذكر|ورد|دعاء|ادعيه|أدعية|رقيه|رقية)/.test(n)) return null;
  const doors = await hisnDoors();
  if (!doors.length) return null;
  let door = null;
  if (/(صباح)/.test(n)) door = doors.find((d) => /صباح/.test(d.title));
  else if (/(مساء|مسا)/.test(n)) door = doors.find((d) => /مساء/.test(d.title));
  else if (/(نوم|انام)/.test(n)) door = doors.find((d) => /النوم/.test(d.title));
  else if (/(رقيه|رقية|حسد|عين)/.test(n)) door = doors.find((d) => /الرقية|رقية/.test(d.title));
  else if (/(هم|غم|كرب|ضيق)/.test(n)) door = doors.find((d) => /الهم|الكرب|الغم/.test(d.title));
  if (!door) door = doors.find((d) => /دعاء/.test(d.title)) || doors[0];
  const r = await publicFetch(door.text);
  if (!r.ok) { console.log('[adhkar] door http ' + r.status); return null; }
  const rawDoor = (await r.text()).replace(/^\uFEFF/, '');
  let j = {};
  try { j = JSON.parse(rawDoor); } catch (e) { console.log('[adhkar] door parse failed: ' + e.message); return null; }
  const arr = Object.values(j)[0] || [];
  const items = arr.map((x) => ({ text: String(x.ARABIC_TEXT || x.TEXT || '').trim(), count: x.REPEAT || x.COUNT || '', ref: x.REFERENCE || '' })).filter((x) => x.text);
  if (!items.length) return null;
  const top = items.slice(0, 8);
  const body = top.map((x, i) => (i + 1) + '. ' + x.text.replace(/\s+/g, ' ') + (x.count ? '\n   (التكرار: ' + x.count + ')' : '') + (x.ref ? '\n   [' + x.ref + ']' : '')).join('\n\n');
  await audit('adhkar', door.title, 'adhkar', items.length + ' items, sent ' + top.length);
  return door.title + ' (من حصن المسلم):\n\n' + body;
}

// ===== كتب (أرشيف الإنترنت + هنداوي) =====
async function bookReply(text) {
  const n = norm(text);
  let soft = false;
  if (!/(كتاب|كتب|مكتبه|مكتبة|رواية|روايه|pdf|بي دي اف)/.test(n)) {
    // نمط «العنوان لـالمؤلف» زي «الأيام لطه حسين» — من غير كلمة كتاب
    const t = String(text).trim();
    const words = t.split(/\s+/);
    if (words.length < 2 || words.length > 5 || t.length > 45 || /[?؟!]/.test(t)) return null;
    if (!words.some((w) => /^ال[\u0621-\u064A]{2,}$/.test(w))) return null;
    if (!words.some((w) => /^ل[\u0621-\u064A]{2,}$/.test(w))) return null;
    soft = true;
  }
  const q = String(text).replace(/(^|\s)(عايز|عاوز|ابعتلي|هات|دورلي|دور لي|كتاب|كتب|مكتبه|مكتبة|رواية|روايه|pdf|بي دي اف|لينك|من فضلك|لو سمحت|يا)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 2) return 'اكتب اسم الكتاب أو المؤلف اللي بتدور عليه.';
  const hits = [];
  try {
    const terms = String(q).split(/\s+/).map((w) => (/^ال/.test(w) ? w : w.replace(/^(ل|ب|ك)(?=[\u0621-\u064A]{2,})/, ''))).filter((w) => w.length > 1);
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
  if (!hits.length) return soft ? null : 'مش لاقي كتاب بالاسم ده في أرشيف الإنترنت ولا هنداوي. جرّب اسم تاني أو اسم المؤلف.';
  const lines = hits.slice(0, 5).map((x, i) => (i + 1) + '. ' + (x.title || '(بدون عنوان)') + (x.creator ? ' — ' + x.creator : '') + (x.year ? ' (' + x.year + ')' : '') + '\n   ' + x.url + '\n   ' + x.src);
  await audit('books', q.slice(0, 80), 'books', hits.length + ' hits');
  return 'لقيت ' + hits.length + ' نتيجة لـ«' + q + '»:\n\n' + lines.join('\n') + '\n\nهنداوي بيرفض الطلبات من السيرفر (403)، فأغلب النتايج من أرشيف الإنترنت.';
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
// v200: قرار الرد في مكان واحد — كل مسار (شات نفسه أو شات حد تاني) بيمر من هنا
// كل خطوة متغلفة: لو أي حاجة وقعت، الرد الأصلي بيفضل زي ما هو ومفيش صمت
// سعر الدولار في أكتر من سوق في رد واحد — نفس مصدر الأسعار اللحظية (open.er-api)
const MARKET_CUR = [['مصر', 'EGP', 'جنيه'], ['السعوديه', 'SAR', 'ريال'], ['الامارات', 'AED', 'درهم'], ['الكويت', 'KWD', 'دينار'], ['قطر', 'QAR', 'ريال'], ['البحرين', 'BHD', 'دينار'], ['عمان', 'OMR', 'ريال'], ['الاردن', 'JOD', 'دينار'], ['تركيا', 'TRY', 'ليره']];
async function multiMarketPrice(text, cid) {
  const n = norm(text);
  if (!/(دولار|dollar|usd)/.test(n)) return null;
  const seen = new Set(); const picks = [];
  for (const m of MARKET_CUR) { if (n.includes(m[0]) && !seen.has(m[1])) { seen.add(m[1]); picks.push(m); } }
  // v208: سوق متسمّى ومش عندنا — نقولها بدل ما نرد بسعر مصر
  const OTHER_MKT = /(اليابان|الصين|المانيا|ألمانيا|فرنسا|بريطانيا|امريكا|أمريكا|كندا|الهند|باكستان|روسيا|البرازيل|المغرب|تونس|الجزائر|ليبيا|السودان)/;
  if (!picks.length && OTHER_MKT.test(n)) { console.log('[price] unknown market asked'); return 'مش عندي سعر السوق ده دلوقتي. عندي مصر والسعودية والإمارات والكويت وقطر والبحرين وعمان والأردن وتركيا. قولي واحد منهم.'; }
  if (picks.length < 2 && !(picks.length === 1 && picks[0][1] !== 'EGP')) return null;
  const j = await fetchJson('https://open.er-api.com/v6/latest/USD', 9000);
  const rates = j && j.rates;
  if (!rates) { console.log('[price] multi-market api failed'); return null; }
  const lines = picks.map((m) => 'دولار في ' + m[0] + ': ' + fmtNum(rates[m[1]]) + ' ' + m[2]).filter((x) => x.indexOf('undefined') < 0);
  if (!lines.length) return null;
  console.log('[price] multi-market ' + picks.map((m) => m[1]).join(','));
  return 'سعر الدولار دلوقتي (open.er-api):\n' + lines.join('\n');
}
async function ownerAnswer(chatId, text) {
  const t = String(text || '').trim();
  if (!t) return EMPTY_FALLBACK;
  try { if (isVagueAsk(t)) { await audit(chatId, t.slice(0, 200), 'vague_ask', 'asked for the subject only (unified)').catch(() => {}); return vagueAskReply(t); } } catch (e) { console.log('[answer] vague check failed: ' + e.message); }
  let rem = null;
  try { rem = parseReminder(t); } catch (e) { console.log('[answer] reminder parse failed: ' + e.message); }
  if (rem) {
    try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, rem.what, new Date(Date.now() + rem.ms)]); } catch (e) { console.log('[answer] reminder save failed: ' + e.message); }
    await audit(chatId, t.slice(0, 120), 'reminder', 'created «' + rem.what + '» in ' + Math.round(rem.ms / 60000) + ' min (unified)').catch(() => {});
    console.log('[answer] reminder created chat=' + chatId + ' in ' + Math.round(rem.ms / 60000) + 'min');
    return reminderAck(rem);
  }
  // v215: «تحب أدور؟» بعدها «أيوه» — الوعد بيتنفّذ هنا، في نفس المسار اللي بيرد
  try {
    const ps = await getPendingSearch(chatId);
    const n0 = norm(t);
    const w0 = n0.split(' ').filter(Boolean);
    const yesish0 = SEARCH_YES.includes(n0) || (w0.length > 1 && w0.length <= 3 && w0.every((w) => SEARCH_YES.includes(w) || YES_WORDS.includes(w)));
    const searchAsk0 = /^(?:(?:ايوه|أيوه|تمام|اكيد|أكيد|يلا|طب|طيب)\s+)?(?:دور|ابحث|بحث|ابحثلي)$/.test(n0);
    if (ps && ps.question) {
      if (yesish0) {
        await clearPendingSearch(chatId);
        console.log('[offer] approved, searching: ' + String(ps.question).slice(0, 60));
        await audit(chatId, String(t).slice(0, 120), 'search_yes', 'search offer approved -> ' + String(ps.question).slice(0, 80)).catch(() => {});
        let body0 = '';
        try { body0 = await composeDraft(ps.question, true, chatId, { notify: false, approved: true }); } catch (e) { console.log('[offer] search failed: ' + e.message); }
        if (body0 && String(body0).trim()) { try { noteLive(chatId, ps.question); ctxSet(chatId, ps.question); } catch (e) {} return String(body0).slice(0, 2600); }
        return 'معلش، البحث وقع دلوقتي. جرّب تسألني تاني وأنا أدور.';
      }
      if (NO_WORDS.includes(n0)) { await clearPendingSearch(chatId); console.log('[offer] declined by ' + chatId); return 'تمام، مش هبحث.'; }
      if (searchAsk0) { await clearPendingSearch(chatId); console.log('[offer] search asked with nothing armed chat=' + chatId); return 'أدور على إيه بالظبط؟ اكتبلي الموضوع وأنا أدور عليه وأجيبلك المصادر.'; }
      await clearPendingSearch(chatId);
      console.log('[offer] pending cleared, new message from ' + chatId);
    } else if (searchAsk0) {
      console.log('[offer] search asked with nothing armed chat=' + chatId);
      return 'أدور على إيه بالظبط؟ اكتبلي الموضوع وأنا أدور عليه وأجيبلك المصادر.';
    }
  } catch (e) { console.log('[offer] check failed: ' + e.message); }
  // v217: نسخة من التبادل السابق قبل ما نسجّل السؤال الجديد — عشان الدمج ميكررش السؤال
  let prevTurn = null;
  try { prevTurn = lastTurn(chatId); } catch (e) {}
  let q = t;
  try { noteUserQ(chatId, t); } catch (e) {}
  // v212: المتابعة القصيرة بتتحل من آخر رد فعلًا، قبل ما دمج التوضيح ياخدها لموضوع أقدم
  let followCtx = '';
  let followMerged = false;
  try {
    const lt = prevTurn;
    if (lt && lt.kind === 'failed' && isBareFollowUp(t)) { console.log('[follow] last live fetch failed, not continuing it chat=' + chatId); return FOLLOW_FAIL_LINE; }
    if (lt && isBareFollowUp(t)) {
      if (lt.kind === 'live' && lt.lq) { q = followMerge(lt.lq, t); followMerged = true; console.log('[follow] merged with last live question chat=' + chatId + ' | ' + String(q).slice(0, 60)); }
      if (lt && lt.kind === 'failed') followCtx = '';
      else followCtx = '\n\nآخر تبادل في الشات ده: سؤاله كان «' + String(lt.q || '').slice(0, 200) + '» وردّك عليه كان «' + String(lt.a || '').slice(0, 400) + '». رسالته الجديدة متابعة قصيرة على الرد ده، مش على موضوع أقدم. جاوب على نفس الموضوع اللي في ردّك الأخير. ولو مش باين هو بيسأل عن إيه بالظبط، اسأله سؤال قصير واحد بس من غير ما تخمّن موضوع تاني.';
      console.log('[follow] context attached chat=' + chatId + ' kind=' + (lt.kind || 'model'));
    }
  } catch (e) { console.log('[follow] failed: ' + e.message); }
  if (!followMerged) { try { const prev = ctxGet(chatId); if (prev && prev.subject && isClarification(q)) { q = applyClarification(prev.subject, q); console.log('[answer] clarification merged chat=' + chatId); } } catch (e) { console.log('[answer] ctx failed: ' + e.message); } }
  // طلب كتابة أو رسالة طويلة فيها سؤال مدفون: مش سؤال بيانات حيّة، ومش هنختصر على أول كلمة
  const nQ = norm(q);
  const writingAsk = /(اكتب|اكتبلي|اكتب لي|صيغ|صياغه|حرر|حررلي|اعمل لي|اعمللي|جهز لي|جهزلي|الف لي)/.test(nQ);
  const longMsg = String(q).length > 160;
  // البيانات الحيّة قبل أي بحث: طقس/تاريخ/صلاة/هجري من مصدرها المباشر، مش من الموديل.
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
  // سعر/صرف/ذهب/عملة رقمية: نفس واجهة الأسعار اللحظية اللي المسار القديم بيستخدمها، قبل أي بحث
  try {
    const cmpQ = /(قارن|مقارنة|الفرق بين|أفضل|افضل|أيهما|ايهما|\bvs\b)/.test(nQ);
    const pastQ = /(امبارح|امس|الاسبوع اللي فات|الشهر اللي فات|السنه اللي فاتت|العام الماضي|كان بكام|كانت بكام|كان بكام)/.test(nQ);
    if (!writingAsk && !cmpQ && looksLikePriceQuestion(q)) {
      if (pastQ) {
        console.log('[answer] historical price asked, no archive source chat=' + chatId);
        return 'الأسعار اللي عندي لحظية، يعني سعر دلوقتي بس. مش عندي سعر امبارح من نفس المصدر، ومش هخمّن رقم. لو تحب أقولك سعر النهارده قولي.';
      }
      const mmAns = await multiMarketPrice(q, chatId);
      if (mmAns) { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} console.log('[answer] multi-market price answered chat=' + chatId); return String(mmAns).slice(0, 2600); }
      const lpAns = await livePrice(q, chatId);
      if (lpAns) { try { noteLive(chatId, q); ctxSet(chatId, q); } catch (e) {} console.log('[answer] live price answered chat=' + chatId); return String(lpAns).slice(0, 2600); }
      console.log('[answer] live price unavailable -> search chat=' + chatId);
    }
  } catch (e) { console.log('[answer] live price failed: ' + e.message); }
  // v226: «تقرير عن ...» -> بحث عميق وملف PDF في الشات
  try {
    if (!writingAsk && isResearchAsk(q)) {
      const rTopic = researchTopic(q) || String(q);
      console.log('[research] report asked chat=' + chatId + ' topic=' + rTopic.slice(0, 60));
      const rr = await researchReport(rTopic, chatId);
      if (!rr) { try { ctxSet(chatId, q); } catch (e) {} return 'الملف فوق ☝️'; }
      return String(rr).slice(0, 400);
    }
  } catch (e) { console.log('[research] path failed: ' + e.message); }
  let ans = '';
  // v212: سؤال أخبار -> مسار الأخبار المخصص (بيستنى المصادر ويرجّعها معاها)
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
      if (result) result='نص مقروء من الصورة محليًا (مش وصف للمشهد، وممكن تكون فيه أخطاء):\n'+result;
      else result='مقدرتش أقرأ نص واضح. جرّب لقطة أوضح بصيغة JPG أو PNG أقل من 4 ميجا.';
    } else if ((mk === 'voice' || mk === 'video') && !GEMINI_KEY) {
      result='تفريغ الصوت وفهم الفيديو متوقفين مؤقتًا.';
    } else if (mk === 'voice') {
      const t=await transcribeVoice(p); if(t) result='نص الفويس:\n'+t;
    } else if (mk === 'video') {
      const m=await fetchMediaBuffer(p); const t=m ? await visionOn(m.buf,m.type,'لخّص الفيديو واكتب اللي واضح بس.') : null;
      if(t) result='ملخص الفيديو:\n'+t;
    } else if (mk === 'sticker') {
      const m=await fetchMediaBuffer(p);
      if (m) {
        const r=await saveSticker(m.buf, m.type, { source: 'self-chat' });
        result = r.added ? '✅ حفظت الاستيكر (' + (r.kind === 'animated' ? 'متحرك' : 'ثابت') + '). عندك في المكتبة ' + (await stickerCount()) + ' استيكر.' : 'الاستيكر ده محفوظ قبل كده، مش هكرره.';
      } else result='مقدرتش أنزّل الاستيكر ده.';
    }
    if (!result && p.body) result = 'محتوى المرفق: ' + String(p.body).slice(0, 3500);
    if(result) await send(p.from, result.slice(0,3500));
    return;
  }
  const chatId = p.from, textRaw = (p.body || '').trim(), waId = p.id, fromMe = p.fromMe === true, source = p.source;
  const text = stripCallWord(textRaw);
  if (!chatId || !waId) return;
  // v210: بنسجّل الوارد في audit_log قبل أي معالجة — عشان أي رسالة ماتردّ عليها (التطبيق وقف) تتلقط أول ما يرجع
  if (!fromMe && text && !String(chatId).endsWith('@g.us')) await audit(chatId, String(text).slice(0, 3000), 'inbound', 'inbound received').catch(() => {});
  if (!fromMe && blockedChat(chatId)) { console.log('[blocked] inbound from blocklisted number ignored: ' + chatId); return; }
  if (!(await seen(waId))) return;
  if (chatId.endsWith('@g.us')) { await handleGroupMessage(p, chatId, text, fromMe).catch((e) => console.error('[group]', e.message)); return; }
  if (!fromMe && !OWN_IDS.has(chatId)) {
    const CS = await getSettings();
    if (CS.call_only === '1') {
      const nT = norm(text);
      const words = String(CS.call_words || '').split(/[,\s]+/).filter((w) => w.length > 2).map((w) => norm(w));
      const called = words.some((w) => nT.includes(w)) || /ميسر/.test(nT);
      if (!called) { console.log('[call] silent (no call word) chat=' + chatId); return; }
      console.log('[call] called in chat=' + chatId);
    }
  }
  const pushName = p.pushName || (p._data && (p._data.pushName || p._data.notify)) || '';
  if (!fromMe && pushName && !chatId.endsWith('@broadcast') && !chatId.endsWith('@newsletter')) await learnContact(chatId, pushName).catch(() => {});
  if (!fromMe) await notePerson(chatId, pushName).catch(() => {});
  const isSelf = fromMe && OWN_IDS.has(chatId) && plainTextEvent;

  if (fromMe && !isSelf && OWN_IDS.has(chatId)) {
    if (text) await cmdSay(chatId, 'محتوى المرفق: ' + text.slice(0, 3500));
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
        await sendInChat(chatId, 'تمام، وقفت هنا. ناديني بـ«ليث» لما تحتاجني.');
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
          await sendInChat(chatId, 'أنا معاك هنا. اسأل وأنا أرد.');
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
                await sendInChat(chatId, rem0.ack || 'تمام، هفكّرك.');
                await audit(chatId, q0.slice(0, 120), 'reminder', 'created «' + rem0.what + '» in ' + Math.round(rem0.ms / 60000) + ' min').catch(() => {});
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
        if (!/^مفيش رسايل جديدة/.test(dg)) await send(selfChatId(), dg);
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
        ? '✅ شغلت كل حاجة.\n\n• الرد التلقائي: شغال\n• الغطا للغرباء: شغال بالنص المحفوظ بس\n• الإشعار هنا: قبل أي رد\n• المجموعات: مقفولة لحد ما تفعّل مجموعة بنفسها\n• الإرسال لرقم معين في وقت معين: لسه محتاج موافقتك كل مرة («أيوه»)\n\nتقفلها بـ«وقف».'
        : '⛔ وقفت كل حاجة.\n\nصفر إرسال لأي حد، مفيش رد تلقائي، ومفيش غطا. شاتك انت شغال عادي. ترجعها بـ«شغل».');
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
          await cmdSay(chatId, 'تمام، هرد في مجموعة «' + g.name + '».');
          console.log('[group] opted in via choose: ' + g.wa_id);
          return;
        }
        await cmdSay(chatId, 'اختار رقم من 1 لـ' + cands.length + '.');
        return;
      }
      if (pend.stage !== 'groupchoose' && YES_WORDS.includes(n)) { await cmdSay(chatId, await confirmSend(chatId)); return; }
      if (pend.stage !== 'groupchoose' && NO_WORDS.includes(n)) { await clearPending(chatId); await cmdSay(chatId, 'لغيت الإرسال.'); return; }
      if (pend.stage === 'choose' && /^[\d\s]+$/.test(text.trim())) {
        const r = await chooseCandidate(chatId, text);
        if (r) { await cmdSay(chatId, r); return; }
      }
    }
    // موافقة/رفض على استئذان البحث
    {
      const st = await searchTurn(chatId, text, { notify: true });
      if (st.state === 'searched') { await cmdSay(chatId, st.body || CANNOT_ANSWER); return; }
      if (st.state === 'declined') { await cmdSay(chatId, st.body); return; }
    }
    if (/^(شيل الوقف|الغاء الوقف|إلغاء الوقف|شغل تاني)$/.test(norm(text))) {
      watchdogTripped = null;
      await setSetting('watchdog', '');
      await setSetting('paused', '0');
      await cmdSay(chatId, 'شلت الوقف. رجعت شغال.');
      return;
    }
    // وضع فوري: أوامر التفعيل/الإلغاء
    const nInst = norm(text).trim();
    const instOn = /^(?:شغل|فعّل|فعل)\s*(?:الآن|الان|حالا|حالاً|بسرعة|فورا|فوراً|دلوقتي)$/.test(nInst);
    const instOff = /^(?:رجع الانتظار|شغل عادي|الغاء الوضع الفوري|إلغاء الوضع الفوري|وقف الوضع الفوري|شغل بالراحة)$/.test(nInst);
    if (instOn || instOff) {
      const val = instOn ? '1' : '0';
      await setSetting('instant', val);
      await audit(chatId, String(text).slice(0, 80), 'instant_mode', 'instant=' + val).catch(() => {});
      await cmdSay(chatId, instOn ? 'تمام، الوضع الفوري شغال: أي رسالة بتتنفذ على طول من غير انتظار.' : 'رجعنا للوضع العادي: الغرباء بيستنوا ٨ دقايق، ورسايلك بتتنفذ فوراً.');
      console.log('[instant] mode=' + val);
      return;
    }
    // v144: أسئلة عن رسايله وناسه بتتجاوب من السجل المحلي — مش بحث
    if (isInboxQ(text)) { await cmdSay(chatId, await inboxReply()); return; }
    if ((await getSetting('mode', 'collect')) === 'collect') {
      const nd = norm(text);
      if (/^(ملخص|الملخص|ملخص الرسايل|ايه اللي فات|إيه اللي فات|مين كتب|اللي فات)$/.test(nd)) {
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
        await cmdSay(chatId, 'تمام، شغلت الرد في كل المجموعات (' + n + ' مجموعة). لو عايز تقفله: «اقفل المجموعات».');
        console.log('[group] cover_all on, ' + n + ' groups');
        return;
      }
      if (NO_WORDS.includes(n0)) {
        await setSetting('group_confirm', '0');
        await cmdSay(chatId, 'تمام، سيبتها زي ما هي. المجموعات مش شغالة.');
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
        await cmdSay(chatId, ok ? 'تمام، بعتّه.' : 'مقدرتش أبعته.');
        return;
      }
      if (NO_WORDS.includes(n2)) {
        await pool.query("update drafts set status='rejected' where id=$1", [pd.id]);
        await cmdSay(chatId, 'تمام، مش هبعته.');
        return;
      }
      if (text.trim().length > 2) {
        await pool.query("update drafts set draft_text=$2 where id=$1", [pd.id, text.trim()]);
        await cmdSay(chatId, 'هبعت النص ده:\n«' + text.trim() + '»\n\nأيوه؟');
        return;
      }
    }
    // v213: موافقة على استئذان بحث معلّق — بننفذها هنا قبل أي مسار تاني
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
      await cmdSay(chatId, 'مش متأكد إنك قصدك أشغّل الرد عنك ولا لأ. لو أيوه اكتب «شغل الخدمة»، ولو قصدك تبطّله اكتب «اقفل الخدمة».');
      return;
    }
    if (!SELF_CHAT_ONLY) {
      const reply = await rulesCommandLegacy(text);
      await cmdSay(chatId, reply);
      return;
    }
    // v199: التذكير من شات نفسه — قبل كده كان بيروح للموديل ومفيش صف بيتسجل
    const remSelf = parseReminder(text);
    if (remSelf) {
      try { await ensureReminders(); await pool.query('insert into reminders (chat_id, text, due_at) values ($1,$2,$3)', [chatId, remSelf.what, new Date(Date.now() + remSelf.ms)]); } catch (e) { console.log('[remind] save failed: ' + e.message); }
      const ackSelf = reminderAck(remSelf);
      await cmdSay(chatId, ackSelf);
      await audit(chatId, String(text).slice(0, 120), 'reminder', 'created «' + remSelf.what + '» in ' + Math.round(remSelf.ms / 60000) + ' min (self chat)').catch(() => {});
      console.log('[remind] created from self chat ' + chatId + ' in ' + Math.round(remSelf.ms / 60000) + 'min');
      return;
    }
    // v145: تصنيف المسار قبل أي رد — بياناته أو سياق أو معلومة خارجية سريعة أو بحث بإذن
    const route = await routeQuestion(text);
    console.log('[route] ' + route + ' | ' + String(text).slice(0, 60));
    if (route === 'context') { await cmdSay(chatId, await contextReply(chatId, text)); return; }
    // v201: كل حاجة مش سياق بتمشي من مكان القرار الواحد — البحث والسعر والتوضيح والجاردات
    const ansSelf = await ownerAnswer(chatId, text);
    await cmdSay(chatId, ansSelf || EMPTY_FALLBACK, ansSelf ? undefined : { guard: true });
    return;
  }

  // رسالة داخلة من حد تاني (مش هو، مش جروب، مش قناة)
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
            await sendInChat(chatId, remC.ack || 'تمام، هفكّرك.');
            await audit(chatId, qC.slice(0, 120), 'reminder', 'created «' + remC.what + '» in ' + Math.round(remC.ms / 60000) + ' min').catch(() => {});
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
  if (SELF_CHAT_ONLY && !/^sim[-_]/i.test(String(chatId || ''))) { console.log('[skip] self-chat-only mode, ignoring chat: ' + chatId); return; }
  await schedule(chatId, text);
}

// مفاتيح الإرسال من المسارات الإدارية: مقفولة افتراضيًا. لازم admin_send=1 في الإعدادات.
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
  let wa = 'مش معروف';
  try { const s = await wahaJson('/api/sessions/' + SESSION); wa = (s.body && (s.body.status || s.body.name)) || JSON.stringify(s.body).slice(0, 80); } catch (e) { wa = 'مش راد'; }
  const rs = await rulesList();
  const styleRows = (await pool.query('select id, chat_id, kind, value from style_rules order by id desc limit 40')).rows;
  const conv = (await pool.query('select chat_id, max(created_at) as last, count(*) as n from messages group by chat_id order by last desc limit 15')).rows;
  const recent = (await pool.query('select chat_id, role, content, created_at from messages order by id desc limit 40')).rows;
  return `<!doctype html><html dir="rtl"><meta charset="utf-8"><title>المساعد</title>
<body style="font-family:system-ui;max-width:900px;margin:20px auto">
<h2>المساعد — لوحة بسيطة</h2>
<p>الحالة: <b>${paused ? 'متوقف مؤقتًا' : 'شغّال'}</b> — واتساب: <b>${esc(wa)}</b></p>
<p><a href="/qr${K}">صفحة ربط الجهاز (QR)</a></p>
<form method="post" action="/admin/pause${K}"><button type="submit">${paused ? 'شغّل الردود' : 'وقّف الردود'}</button></form>
<form method="post" action="/admin/clear-rules${K}" style="margin-top:8px"><button type="submit">امسح كل القواعد</button></form>
<h3>القواعد (${rs.length})</h3><ul>${rs.map((r) => '<li>' + esc(r) + '</li>').join('') || '<li>مفيش</li>'}</ul>
<h3>قواعد الأسلوب (${styleRows.length})</h3><ul>${styleRows.map((r) => '<li>' + esc(r.chat_id) + ' — ' + esc(r.kind) + ' = ' + esc(r.value) + ' <a href="/admin/style/del' + K + '&chat=' + encodeURIComponent(r.chat_id) + '&id=' + r.id + '">مسح</a></li>').join('') || '<li>مفيش</li>'}</ul>
<h3>آخر المحادثات (${conv.length})</h3><ul>${conv.map((c) => '<li>' + esc(c.chat_id) + ' — ' + c.n + ' رسالة — ' + esc(c.last) + '</li>').join('') || '<li>مفيش</li>'}</ul>
<h3>آخر الرسائل</h3><table border="1" cellpadding="4" style="width:100%;border-collapse:collapse">
${recent.map((m) => '<tr><td style="white-space:nowrap">' + esc(m.created_at) + '</td><td style="white-space:nowrap">' + esc(m.chat_id) + '</td><td>' + (m.role === 'assistant' ? 'المساعد' : (m.role === 'stale' ? 'قديمة (متخطية)' : 'الشخص')) + '</td><td>' + esc(m.content) + '</td></tr>').join('')}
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
      return res.end('<!doctype html><html dir="rtl"><meta charset="utf-8"><meta http-equiv="refresh" content="5"><body style="font-family:system-ui;text-align:center"><h3>امسح الكود من واتساب</h3><p>الإعدادات ← الأجهزة المرتبطة ← ربط جهاز</p><img src="/qr.png' + K + '&t=' + Date.now() + '" style="width:320px;height:320px"></body></html>');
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
          { chat_id: '201012345678@c.us', chat_name: 'أحمد', incoming: 'ممكن نتقابل بكرة الساعة 6؟', at: new Date(now - 8 * 60000).toISOString() },
          { chat_id: '201012345678@c.us', chat_name: 'أحمد', incoming: 'وفاضل معايا 2000 جنيه من الحساب', at: new Date(now - 5 * 60000).toISOString() },
          { chat_id: '201098765432@c.us', chat_name: '', incoming: 'انت فين يا محمد', at: new Date(now - 2 * 60000).toISOString() },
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
        await notePerson('201012345678@c.us', 'أحمد من الشغل');
        await notePerson('201098765432@c.us', 'نور');
        await notePerson('201012345678@c.us', 'أحمد شريف');
        const demoRows = (await pool.query("select wa_id, push_name, first_seen, last_seen, msg_count, name_log from people where wa_id in ('201012345678@c.us','201098765432@c.us') order by wa_id")).rows;
        const lines = [];
        for (const r of demoRows) lines.push((await personLine(r.wa_id, '')).line + ' | سجل الاسم: ' + String(r.name_log || ''));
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
        if (url.searchParams.get('test') === '1') await trip('اختبار وقف أمان (تجربة مقصودة)');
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
      const v453post = (req.method === 'POST' || url.searchParams.get('confirm') === '1');
      if (!chat || !id) { res.writeHead(400); return res.end('{"error":"chat and id required"}'); }
      if (!v453post || !OWN_IDS.has(chat)) {
        await audit(chat || 'admin', '/admin/sticker/send', 'gate_denied', 'v453 sticker blocked method=' + req.method + ' own=' + OWN_IDS.has(chat)).catch(() => {});
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: false, error: 'own chats only; POST or confirm=1 required' }));
      }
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
      const fChat = String(url.searchParams.get('chat') || '').trim();
      const fQ = String(url.searchParams.get('q') || '').trim();
      const fKind = String(url.searchParams.get('kind') || '').trim();
      const fLim = Math.min(2000, Math.max(1, Number(url.searchParams.get('limit') || 150)));
      const fp = [];
      let fsql = 'select id, created_at, chat_id, kind, reason, text, build from audit_log where 1=1';
      if (fChat) { fp.push('%' + fChat + '%'); fsql += ' and chat_id ilike $' + fp.length; }
      if (fQ) { fp.push('%' + fQ + '%'); fsql += ' and (text ilike $' + fp.length + ' or reason ilike $' + fp.length + ' or chat_id ilike $' + fp.length + ')'; }
      if (fKind) { fp.push(fKind); fsql += ' and kind = $' + fp.length; }
      fp.push(fLim);
      fsql += ' order by id desc limit $' + fp.length;
      const rows = (await pool.query(fsql, fp)).rows;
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
      // تشغيل مخزن الجلسة: بيحفظ الشاتات وجهات الاتصال. إعادة تشغيل بس، الدخول في Postgres.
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
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'قول تمام' }] }], generationConfig: { maxOutputTokens: 5 } }), signal: AbortSignal.timeout(9000) });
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
      const v450Gate = (typeof outboundAllowed === 'function') ? await outboundAllowed(chat, 'say_override') : { ok: true };
      await audit(chat || 'admin', '/admin/say', 'gate_override', 'v450 manual override (gate ' + (v450Gate.ok ? 'allow' : 'deny:' + v450Gate.reason) + ')').catch(() => {});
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
      await audit(chat, text, good ? 'manual_override' : 'manual_override_failed', 'MANUAL OVERRIDE via /admin/say (owner bearer, bypasses chat switch) — ' + why + (good ? '' : ' — sendText ' + st + ' ' + wb)).catch(() => {});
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
      const ans = await askGemini(oc, oq, 'auto', 'إنت ليث، مساعد محمد الآلي، في شات بين محمد وصاحبه. رد قصير جدًا بالمصري. ممنوع أي بيانات شخصية.');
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
      if (doTest && GROQ_KEY) { try { sample = await askGroq('قول تمام', 'رد بكلمة واحدة'); } catch (e) { sample = 'ERR ' + e.message; } }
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
      const hits = arr.filter((c) => /meta\s*ai|metai|ميتا/i.test(String((c && (c.name || c.id)) || ''))).map((c) => ({ id: c.id, name: c.name || '' }));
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
      // نفس قرار /admin/decide بالحرف: توضيح أو سؤال مبهم بيتحسب قبل أي رد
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
    if (url.pathname === '/admin/simulate') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method !== 'POST') { res.writeHead(405); return res.end(JSON.stringify({ error: 'POST only' })); }
      let sb = {};
      try { sb = JSON.parse((typeof body === 'string' && body) ? body : '{}'); } catch (e) { sb = {}; }
      const simChat = String(url.searchParams.get('chat') || sb.chat || 'sim-other@sim');
      const simText = String(url.searchParams.get('text') || sb.text || '');
      const simAllowEmpty = url.searchParams.get('allow_empty') === '1' || sb.allow_empty === true;
      const simOpened = url.searchParams.get('opened') === '1' || sb.opened === true;
      try { await setChatSwitch(simChat, !!simOpened); } catch (e) {}
      if (!simText && !simAllowEmpty) { res.writeHead(400); return res.end(JSON.stringify({ error: 'text required' })); }
      if (!/^sim[-_a-z0-9@.]{1,40}$/i.test(simChat)) { res.writeHead(400); return res.end(JSON.stringify({ error: 'simulate chat must look like sim-...@sim' })); }
      if (url.searchParams.get('reset') === '1') { try { v481Names.delete(simChat); } catch (e) {} }
      if (simOpened) {
      try { if (!OWN_IDS.has(simChat)) await setSetting('chat_active:' + simChat, '1'); } catch (e) {}
      try { await pool.query('insert into cover_sent (chat_id, sent_at) values ($1, now()) on conflict (chat_id) do update set sent_at=now()', [simChat]); } catch (e) {}
      try { await pool.query('insert into cover_intro (chat_id, sent_at) values ($1, now()) on conflict (chat_id) do update set sent_at=now()', [simChat]); } catch (e) {}
      }
      const simBase = Number((await pool.query('select coalesce(max(id),0) as m from audit_log')).rows[0].m) || 0;
      let simFinal = '';
      let simErr = '';
      let simCaptured = false;
      try {
        globalThis.v482Last = null;
        globalThis.v482DryChat = simChat;
        globalThis.v482DryUntil = Date.now() + 180000;
        await handleMessage({ from: simChat, id: 'sim-' + Date.now(), type: 'chat', body: simText, fromMe: false, source: 'simulate', timestamp: Math.floor(Date.now() / 1000) });
      } catch (e) { simErr = String((e && e.message) || e); }
      try {
        for (let w = 0; w < 46; w++) { const capw = globalThis.v482Last; if (capw && String(capw.chat || '') === simChat && String(capw.text || '').trim()) break; await new Promise((r) => setTimeout(r, 500)); }
        const cap = globalThis.v482Last;
        if (cap && String(cap.chat || '') === simChat) { simFinal = String(cap.text || ''); simCaptured = true; }
        if (!simCaptured) simErr = simErr || 'no_reply_within_23s';
      } catch (e) {}
      const simRows = (await pool.query('select id, kind, reason, text from audit_log where id > $1 order by id', [simBase])).rows;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat: simChat, text: simText, final: String(simFinal == null ? '' : simFinal), has_sources: /المصادر/.test(String(simFinal || '')), searched: simRows.some((r) => String(r.kind || '') === 'search_q'), audit: simRows, captured: simCaptured, opened: simOpened, error: simErr }));
    }
    if (req.method === 'POST' && url.pathname === '/admin/health-deep') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const out = { at: new Date().toISOString(), paused: await getSetting('paused', '0') };
      try { const r = await pool.query('select 1 as x'); out.db = r.rows.length === 1 ? 'ok' : 'bad'; } catch (e) { out.db = 'fail'; }
      try { const r = await fetch(WAHA + '/api/sessions', { headers: { 'X-Api-Key': WAHA_KEY } }); const j = await r.json(); out.waha = (j && j[0] && j[0].status) || 'unknown'; } catch (e) { out.waha = 'fail'; }
      out.gemini = GEMINI_KEY ? 'present' : 'missing';
      try { out.groq = GROQ_KEY ? 'present' : 'missing'; } catch (e) { out.groq = 'unknown'; }
      try {
        const r2 = await pool.query("select kind, count(*)::int as n from audit_log where created_at > now() - interval '24 hours' and kind in ('provider_error','model_failed','search_capped','rate cap','guard_cap_hit','loop_breaker_tripped','blocked') group by kind order by n desc");
        out.alerts_24h = r2.rows;
      } catch (e) { out.alerts_24h = []; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/compose') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      // اختبار التأليف من الحقائق بس. مفيش أي إرسال هنا.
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
        return res.end(JSON.stringify({ incoming: text, approved: true, state: st.state, question: st.question || '', sent_to: chat, final: body, has_sources: String(body).indexOf('المصادر:') >= 0, sent: okSend }));
      }
      const body = await composeDraft(text, true, chat, { notify: false });
      const okSend = await send(chat, body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, approved: false, final: body, is_ask: body === SEARCH_ASK, has_sources: String(body).indexOf('المصادر:') >= 0, sent_to: chat, sent: okSend }));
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
      // اختبار بوابة البحث على شات وهمي: نفس مسار الرد على الناس، من غير أي إرسال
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
        out = { state: 'compose', final: body || MODEL_DOWN, is_ask: body === SEARCH_ASK, price_fallback: String(body).indexOf('مفيش سعر لحظي') >= 0 };
      }
      out.chat = chat; out.incoming = text; out.approved = approve;
      out.has_sources = String(out.final).indexOf('المصادر:') >= 0;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/tilawa') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'شغل لي تلاوة سورة يس بصوت المنشاوي');
      const sendTo = url.searchParams.get('send') === '1' ? selfChatId() : null;
      const out = await tilawaReply(text, sendTo);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, reply: out }));
    }
    if (url.pathname === '/admin/adhkar') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'أذكار الصباح');
      const out = await adhkarReply(text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ incoming: text, reply: out }));
    }
    if (url.pathname === '/admin/book') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'كتاب الأيام لطه حسين');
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
          res.writeHead(403, {'Content-Type':'text/plain; charset=utf-8'}); return res.end('الحساب ده مش مسموح.');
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
      if (!LAST_PDF.buf && !(LAST_PDF.path && require('fs').existsSync(LAST_PDF.path))) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('no pdf yet'); return; }
      if (!LAST_PDF.buf) { try { LAST_PDF.buf = require('fs').readFileSync(LAST_PDF.path); console.log('[v472] served pdf from disk ' + LAST_PDF.buf.length); } catch (e) { LAST_PDF.buf = null; } }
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
    if (/^\/admin\/(inject-file|inject-sticker|inject-voice|react-test|typing-test)$/.test(url.pathname)) {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const tKind = url.pathname.split('/').pop();
      let v465B = {};
      if (req.method === 'POST') { try { v465B = (await readReqJson(req)) || {}; } catch (e) { v465B = {}; } }
      const v465Pick = String(url.searchParams.get('chat') || url.searchParams.get('to') || url.searchParams.get('jid') || v465B.chat || v465B.to || v465B.jid || '').trim();
      const v465Norm = function (x) {
        var s = String(x || '').trim().toLowerCase();
        if (!s) return '';
        if (s.indexOf('@') < 0) {
          var d = s.replace(/[^0-9]/g, '');
          if (d && OWN_IDS.has(d + '@c.us')) return d + '@c.us';
          if (d && OWN_IDS.has(d + '@lid')) return d + '@lid';
        }
        return s;
      };
      let tChat = v465Norm(v465Pick);
      if (!tChat) { try { tChat = String(selfChatId() || ''); } catch (e) { tChat = ''; } }
      const v465Conf = String(url.searchParams.get('confirm') || (v465B.confirm == null ? '' : v465B.confirm));
      const tConfirm = v465Conf === '1' || v465Conf === 'true';
      console.log('[v465] ' + tKind + ' chat=' + tChat + ' confirm=' + tConfirm + ' method=' + req.method);
      if (!OWN_IDS.has(tChat)) { await audit(tChat || 'admin', tKind, 'inject_denied', 'v465 owner chats only').catch(() => {}); res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'owner chats only', chat: tChat })); }
      if (req.method !== 'POST') { res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'POST only' })); }
      if (!tConfirm) { await audit(tChat, tKind, 'inject_denied', 'v451 confirm=1 required').catch(() => {}); res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'confirm=1 required' })); }
      let tOut = { ok: false, error: 'unknown' };
      try {
        if (tKind === 'inject-file') {
          var v467Name = String(url.searchParams.get('name') || v465B.name || ('gate-test-' + Date.now() + '.txt')).trim().slice(0, 60);
          var v467Content = String(url.searchParams.get('content') || v465B.content || 'اختبار بوابة الملفات');
          console.log('[v467] inject-file name=' + v467Name + ' bytes=' + Buffer.byteLength(v467Content));
          tOut = await sendFileBytes(tChat, Buffer.from(v467Content, 'utf8'), v467Name, 'text/plain', 'اختبار');
        }
        else if (tKind === 'inject-sticker') { const sr = await pool.query('select id from stickers order by id desc limit 1'); const sid = sr.rows[0] && sr.rows[0].id; tOut = sid ? await sendStickerById(tChat, sid) : { ok: false, error: 'no stickers stored' }; }
        else if (tKind === 'inject-voice') tOut = { ok: await voiceNote(tChat, 'اختبار بوابة الفويس') };
        else if (tKind === 'typing-test') tOut = { ok: !!(await typingOn(tChat)) };
        else if (tKind === 'react-test') {
          let mid = '';
          try {
            const lr = await fetch(WAHA + '/api/' + SESSION + '/chats/' + encodeURIComponent(tChat) + '/messages?limit=1&downloadMedia=false', { headers: { 'X-Api-Key': WAHA_KEY } });
            const lj = await lr.json().catch(() => null);
            const first = Array.isArray(lj) ? lj[0] : (lj && lj.messages ? lj.messages[0] : null);
            const idObj = first && (first.id || (first._data && first._data.id));
            mid = typeof idObj === 'string' ? idObj : (idObj && (idObj._serialized || idObj.id)) || (first && first.messageId) || '';
          } catch (e) {}
          tOut = { ok: await reactTo(tChat, String(mid || ''), '👍'), messageId: String(mid || '') };
        }
      } catch (e) { tOut = { ok: false, error: String(e && e.message || e).slice(0, 160) }; }
      if (tOut && tOut.ok === false) {
        var v468Why = 'transport_failed';
        var v468Err = String(tOut.error || '');
        if (tKind === 'inject-sticker') v468Why = /fetch failed|ECONN|timeout/i.test(v468Err) ? 'transport_failed' : 'sticker_unavailable';
        else if (tKind === 'inject-voice') v468Why = /fetch failed|ECONN|timeout/i.test(v468Err) ? 'transport_failed' : 'voice_encode_failed';
        else if (tKind === 'react-test') v468Why = String(tOut.messageId || '') ? 'transport_failed' : 'no_target_message';
        else if (tKind === 'typing-test') v468Why = String(globalThis.v484TypingReason || 'transport_failed');
        tOut = Object.assign({}, tOut, { reason: v468Why });
        await audit(tChat, tKind + ' | ' + v468Err.slice(0, 120), v468Why, 'v468 failure reason').catch(() => {});
        console.log('[v468] ' + tKind + ' failed reason=' + v468Why + ' err=' + v468Err.slice(0, 80));
      }
      await audit(tChat, tKind, 'test_endpoint', JSON.stringify(tOut).slice(0, 240)).catch(() => {});
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(tOut));
    }
    if (url.pathname === '/admin/pdf') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      console.log('[v449] /admin/pdf is closed');
      await audit('admin', '/admin/pdf', 'endpoint_closed', 'v449 pdf sender disabled').catch(() => {});
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end('{"ok":false,"error":"/admin/pdf is disabled"}');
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
      return res.end(JSON.stringify({ok:false, text:'توليد الصور متوقف مؤقتًا.'}));
    }
    if (url.pathname === '/admin/remind') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (!(await adminSendOn())) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'admin sending is off; set admin_send=1 in settings' })); }
      const t = String(url.searchParams.get('text') || 'فكرني بعد 5 دقايق أشرب ميه');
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
      await audit(String(row.chat_id), 'reminder#' + rid, 'rem_delete', 'deleted reminder «' + String(row.text || '').slice(0, 80) + '» due ' + row.due_at).catch(() => {});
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
      if (test && pt) { const line = prayerLine(s.prayer_phrases, 'محمد', test) + ' — ' + (pt.timings.Asr || '').slice(0, 5) + ' في ' + city; sent = await send(selfChatId(), line).catch(() => false); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ city, method, timings: pt ? pt.timings : null, sample: prayerLine(s.prayer_phrases, 'محمد', 'العصر'), sent }));
    }
    if (url.pathname === '/admin/sendtext') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const chat = String(url.searchParams.get('chat') || selfChatId());
      if (!OWN_IDS.has(chat)) { res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'own chats only for this test endpoint' })); }
      const t = String(url.searchParams.get('text') || 'اختبار');
      const sent = await send(chat, t).catch((e) => 'ERR ' + e.message);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ chat, sent }));
    }
    if (url.pathname === '/admin/reacttest') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      await audit('admin', '/admin/reacttest', 'endpoint_closed', 'v450 react test disabled').catch(() => {});
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end('{"ok":false,"error":"/admin/reacttest is disabled"}');
      const chat = String(url.searchParams.get('chat') || selfChatId());
      const emoji = String(url.searchParams.get('emoji') || '👍');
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

    if (url.pathname === '/admin/waha-store') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (req.method !== 'POST') { res.writeHead(404); return res.end('not found'); }
      let out = { ok: false };
      try {
        const gr = await fetch(WAHA + '/api/sessions', { headers: { 'X-Api-Key': WAHA_KEY } });
        const list = await gr.json().catch(() => null);
        const s0 = Array.isArray(list) ? (list.find((x) => x && x.name === SESSION) || list[0]) : null;
        if (!s0) { res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ ok: false, error: 'no session' })); }
        const cfg = JSON.parse(JSON.stringify(s0.config || {}));
        cfg.noweb = cfg.noweb || {};
        cfg.noweb.store = Object.assign({}, cfg.noweb.store || {}, { enabled: false, fullSync: false });
        const nm = String(s0.name || SESSION);
        const pr = await fetch(WAHA + '/api/sessions/' + encodeURIComponent(nm), {
          method: 'PUT',
          headers: { 'X-Api-Key': WAHA_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nm, config: cfg })
        });
        const pb = await pr.text();
        const gr2 = await fetch(WAHA + '/api/sessions', { headers: { 'X-Api-Key': WAHA_KEY } });
        const l2 = await gr2.json().catch(() => null);
        const s2 = Array.isArray(l2) ? (l2.find((x) => x && x.name === nm) || l2[0]) : null;
        out = { ok: pr.status >= 200 && pr.status < 300, status: pr.status, wa: pb.slice(0, 300), sent_config: (cfg.noweb && cfg.noweb.store) || null, now: (s2 && s2.config && s2.config.noweb && s2.config.noweb.store) || null, session_status: s2 ? s2.status : null };
        await audit('system', '/admin/waha-store', 'waha_store_off', 'v459 store off -> ' + pr.status).catch(() => {});
        console.log('[v459] waha store off -> ' + pr.status + ' now=' + JSON.stringify(out.now));
      } catch (e) {
        out = { ok: false, error: String((e && e.message) || e) };
        console.log('[v459] waha store off failed: ' + String((e && e.message) || e));
      }
      res.writeHead(out.ok ? 200 : 502, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/voice') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'أهلاً بيك، أنا ليث مساعد محمد الشخصي.');
      const sendTo = url.searchParams.get('send') === '1' ? selfChatId() : null;
      let sent = false;
      if (sendTo) sent = await voiceNote(sendTo, text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ text, chat: sendTo, sent, script: voiceScript(text) }));
    }
    if (url.pathname === '/admin/tts') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'أهلاً بيك، أنا ليث مساعد محمد الشخصي.');
      const mp3 = await ttsMp3(text);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ script: voiceScript(text), bytes: mp3 ? mp3.length : 0, b64: mp3 ? mp3.toString('base64') : null }));
    }
    if (url.pathname === '/admin/stt') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const text = String(url.searchParams.get('text') || 'أنا عايز أعرف أسعار الذهب النهاردة');
      const mp3 = await ttsMp3(text);
      if (!mp3) { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'tts failed' })); }
      const tr = await transcribeBuffer(mp3, 'audio/mpeg');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ spoken: text, bytes: mp3.length, transcript: tr }));
    }
    if (url.pathname === '/admin/gemini') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      if (!GEMINI_KEY) { res.writeHead(503, {'Content-Type':'application/json'}); return res.end(JSON.stringify({status:'disabled'})); }
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'قول تمام' }] }], generationConfig: { maxOutputTokens: 10 } }) });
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
      // إشارات وجود حقيقية: قراءة رسالة أو presence/typing منه = هو موجود دلوقتي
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
        if (HOOK_SEEN.has(kD)) { console.log('[dedupe] same message delivered twice, skipped: ' + kD); audit(String(p.from || ''), String(p.body || '').slice(0, 120), 'duplicate_inbound_id', 'hook_seen same id <120s').catch(function () {}); return; }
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

// v210: أي رسالة دخلت قبل ما الخدمة تقع ومحدش ردّ عليها، بنرد عليها مرة واحدة لما ترجع
let BOOT_SWEEP_DONE = false;
async function bootSweep() {
  if (BOOT_SWEEP_DONE) return;
  BOOT_SWEEP_DONE = true;
  try {
    const r = await pool.query("select a.id, a.chat_id, a.text from audit_log a where a.kind in ('inbound','in') and a.created_at > now() - interval '30 minutes' and a.created_at < now() - interval '90 seconds' and not exists (select 1 from audit_log b where b.chat_id=a.chat_id and b.id > a.id and b.kind in ('sent','sim','blocked','failed','boot_sweep','file_out','research_pdf','handled_ok','dropped_stale','no_reply','chat_inactive','blocked_external','answered','in_wa','duplicate_inbound_id')) order by a.id asc limit 5");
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
          await sendInChat(chat, 'معلش، رسالتك دي وصلت وقت ما كنت واقف. ابعتلي تاني لو لسه محتاجها.').catch(() => {});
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
    // Render بيوقف الخدمة بعد 15 دقيقة من غير ترافيك داخل، وكرون GitHub مش مضمون.
    // بنضرب healthz بنفسنا كل 10 دقايق عشان الخدمة تفضل صاحية (750 ساعة في الشهر = خدمة واحدة شغالة).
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
    if (!(o && o.__sent)) { const parts = String(text).split(/(?<=[.!؟])\s+/).filter(Boolean); if (parts.length > 1) { for (let pi = 0; pi < parts.length; pi++) { if (y < M + Math.round(size * 1.65) * 3) newPage(); para(parts[pi], size, Object.assign({}, o, { __sent: 1 })); } return; } }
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
    const label = 'صفحة ' + '\u2066' + (i + 1) + '\u2069' + ' من ' + '\u2066' + pages.length + '\u2069';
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

// ===== v226: تقرير بحث عميق -> PDF عربي =====
// المحرك فوق ده بيبني ملف PDF عربي (حروف موصولة، من اليمين، خط مضمّن).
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

const RESEARCH_TRIGGER = /(?:^|\s)(?:تقرير|بحث\s+عميق|ابحث\s+بعمق|دراسه|دراسة)(?:\s|$)/;
function isResearchAsk(t) {
  const n = norm(String(t || ''));
  if (!n) return false;
  if (/(?:تقرير|بحث عميق|ابحث بعمق|دراسه|دراسة)\s*(?:عن|حول|في|على)/.test(n)) return true;
  return /pdf/.test(n) && /(?:تقرير|بحث|دراسه|دراسة)/.test(n);
}
function researchTopic(t) {
  return String(t || '')
    .replace(/^(?:يا\s+)?(?:ليث\s*)?/i, '')
    .replace(/^(?:اعمل|اعمللي|اعمل\s+لي|ابني|ابنيلي|جهز|جهزلي|اكتب|اكتبلي|عايز|محتاج|ممكن)\s*/i, '')
    .replace(/^(?:تقرير|بحث\s+عميق|بحث|دراسه|دراسة)\s*/i, '')
    .replace(/^(?:عن|حول|في|على)\s*/, '')
    .replace(/\s*(?:وابعتهولي|وابعته|في\s+pdf|pdf|كملف|على\s+الواتس)\s*$/i, '')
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
  if (/(imf|worldbank|world-bank|bis\.org|oecd|unctad|capmas|cbе|centralbank|elstat)/i.test(h)) s += 4;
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
  return String(text || '').split(/(?<=[.!?؟])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
}

// كل رقم في التقرير لازم يكون في نص مصدر من المصادر اللي جنبه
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
  const sys = 'إنت باحث. هات أسئلة فرعية واستعلامات بحث. رد بـ JSON بس بالشكل: {"sub":["..."],"queries":["..."]} من غير أي كلام تاني.';
  const ask = 'الموضوع: ' + topic + '\nاكتب 6 أسئلة فرعية و24 استعلام بحث متنوع يغطوا الموضوع من زوايا مختلفة. لازم يكون فيهم: (1) استعلامات عربي عن أرقام رسمية، (2) استعلامات إنجليزي لنفس الموضوع، (3) استعلامات فيها site:capmas.gov.eg أو site:cbe.org.eg أو site:gov.eg، (4) site:imf.org و site:worldbank.org و site:reuters.com، (5) استعلامات عن القطاعات والأثر على التشغيل والأسعار، (6) استعلامات عن أرقام 2024 و2025 و2026.\nرد بـ JSON بس: {"sub":["..."],"queries":["..."]}';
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
  const fallback = [topic + ' ' + y, topic + ' تقرير', topic + ' أرقام رسمية', topic + ' ' + (y - 1), topic + ' impact study', topic + ' statistics', topic + ' analysis'];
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
  const lines = sources.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 1400)).join('\n\n');
  const sys = [
    'إنت باحث مصري بيكتب تقرير عربي منظم من المصادر اللي تحت بس.',
    'ممنوع أي رقم مش موجود في المصادر. كل رقم جنبه رقم مصدره بالشكل [3]. ممنوع تستشهد بويكيبيديا.',
    'لو حاجة مش متأكد منها، اكتب إنها تقدير وسيبها من غير رقم أو شيلها.',
    'ممنوع تكتب «المصدر» جوه النص، وممنوع جداول ماركداون، وممنوع **.',
    'رد بـ JSON بس بالشكل: {"title":"...","summary":["جملة","جملة"],"sections":[{"h":"عنوان","p":["فقرة","فقرة"],"b":["نقطة","نقطة"]}],"sources_used":[1,2,3]}',
  ].join(' ');
  const ask = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '') +
    'اكتب: عنوان، ملخص تنفيذي في 5 جمل، و7 إلى 9 أقسام (كل قسم عنوان + 3 إلى 5 فقرات + نقاط لو يفيد)، بإجمالي مش أقل من 1200 كلمة. غطّي: الأرقام الرسمية، الأثر على التمويل والتشغيل والأسعار، القطاعات الأكثر تأثرًا، المقارنة الدولية، التوقعات، وما ينقص من البيانات.\n\nالمصادر:\n' + lines;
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

// v227: لو الموديل رجّع JSON مكسور، بنطلب التقرير نص عادي بأقسام «## » وبنقسّمه
async function writeReportPlain(topic, sub, sources) {
  const lines = sources.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 1200)).join('\n\n');
  const sys = 'إنت باحث مصري. اكتب تقرير عربي منظم من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه [رقم المصدر]. ممنوع ** وممنوع جداول ماركداون.';
  const ask = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '') +
    'اكتب التقرير كده بالظبط:\nالسطر الأول: العنوان\nثم «## الملخص التنفيذي» ثم 5 جمل كل واحدة في سطر.\nثم 7 إلى 9 أقسام، كل قسم يبدأ بسطر «## عنوان القسم» وبعده 3 إلى 5 فقرات، وكل فقرة سطر منفصل، والإجمالي مش أقل من 1200 كلمة. غطّي الأرقام الرسمية، الأثر على التمويل والتشغيل، القطاعات، المقارنة الدولية، والتوقعات.\n\nالمصادر:\n' + lines;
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
      if (/الملخص/.test(h)) { cur = { h: 'الملخص التنفيذي', p: [], b: [] }; out.sections.push(cur); }
      else { cur = { h: h, p: [], b: [] }; out.sections.push(cur); }
      continue;
    }
    if (first && !cur) { out.title = ln; first = false; continue; }
    first = false;
    if (!cur) { cur = { h: 'نظرة عامة', p: [], b: [] }; out.sections.push(cur); }
    if (/^[-•*]\s+/.test(ln)) cur.b.push(ln.replace(/^[-•*]\s+/, ''));
    else cur.p.push(ln);
  }
  if (!out.title) out.title = topic;
  if (!out.sections.length) return null;
  return out;
}

async function researchReport(topic, cid, opts) {
  const dry = !!(opts && opts.dry);
  if (!dry) try { await send(cid, 'تمام، بجهز تقرير عن «' + String(topic).slice(0, 80) + '» — بجمع المصادر وأكتبه، هستغرق شوية وهتلاقي الملف هنا.', { fast: true }); }
  catch (e) { console.log('[research] ack failed: ' + e.message); try { await new Promise((r) => setTimeout(r, 1500)); await send(cid, 'تمام، بجهز التقرير — هستغرق شوية والملف هيوصلك هنا.', { fast: true }); } catch (e2) { console.log('[research] ack retry failed: ' + e2.message); } }
  const plan = await researchQueries(topic);
  console.log('[research] topic «' + topic.slice(0, 60) + '» queries=' + plan.queries.length);
  let sources = await gatherDeep(topic);
  sources = await fetchPages(sources);
  console.log('[research] usable sources=' + sources.length);
  if (sources.length < 4) return 'مش لاقي مصادر كفاية للموضوع ده دلوقتي. جرّب تصيغه أوسع شوية وأنا أعيد.';
  const top = sources.slice(0, 40);
  let doc = await writeReport(topic, plan.sub, top);
  if (!doc || !doc.sections || !doc.sections.length) { console.log('[research] json writer failed, plain fallback'); doc = await writeReportPlain(topic, plan.sub, top); }
  if (!doc || !doc.sections || !doc.sections.length) return 'جمعت المصادر بس مش قادر أكتب التقرير دلوقتي، جرّب تاني بعد شوية.';
  // تحقق: كل رقم لازم يكون في مصدر مذكور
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
  blocks.push({ type: 'h2', text: 'الملخص التنفيذي' });
  for (const s of (doc.summary || [])) { const t = check(s); if (t) pushOnce('p', t); }
  for (const sec of (doc.sections || [])) {
    const kept = [];
    for (const p of (sec.p || [])) { const t = check(p); if (t) kept.push(['p', t]); }
    for (const b of (sec.b || [])) { const t = check(b); if (t) kept.push(['li', t]); }
    if (!kept.length) { console.log('[v436] dropped a heading with no content: ' + String(sec.h || '')); continue; }
    pushOnce('h2', String(sec.h || ''));
    for (const kv of kept) pushOnce(kv[0], kv[1]);
  }
  blocks.push({ type: 'h2', text: 'المصادر' });
  top.forEach((s, i) => {
    const shown = String(s.url);
    const dom = hostOfUrl(s.url);
    blocks.push({ type: 'src', text: String(s.title || '').slice(0, 110) + ' [' + (i + 1) + ']' });
    blocks.push({ type: 'srcurl', text: dom, url: String(s.url) });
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
  if (words < 2000 || top.length < 10 || dupRatio > 0.15 || share > 0.34) {
    console.log('[research] gate failed words=' + words + ' sources=' + top.length + ' dup=' + Math.round(dupRatio * 100) + '% share=' + Math.round(share * 100) + '%');
    return 'جمعت ' + top.length + ' مصدر بس قدرت أكتب ' + words + ' كلمة، وده مش تقرير كامل، فمش هبعتلك ملف ناقص. غالبًا استهلاك النموذج اليومي قرب يخلص — جرب تاني بعد شوية، ولو المشكلة كررت يبقى نستنى بكرة.';
  }
  let pdf = null;
  const fontBuf = await pdfFontBuffer();
  try { pdf = await pdfTokensEngine()(fontBuf, blocks); console.log('[pdf] token engine ok'); }
  catch (e) {
    console.log('[research] pdfkit failed, falling back to the built-in engine: ' + e.message);
    try { pdf = buildPDF({ fontBytes: fontBuf, doc: blocks }); } catch (e2) { console.log('[research] fallback engine failed: ' + e2.message); }
  }
  if (!pdf) return 'مش قادر أطلع الملف دلوقتي، جرّب تاني بعد شوية.';
  const fname = 'تقرير-' + String(topic).replace(/[^\u0600-\u06FFa-zA-Z0-9 ]+/g, '').trim().slice(0, 30).replace(/\s+/g, '-') + '.pdf';
  const cap = String(doc.title || topic).slice(0, 120) + '\n' + top.length + ' مصدر — ' + new Date().toLocaleDateString('ar-EG');
  try {
    LAST_PDF.name = fname; LAST_PDF.at = Date.now();
    try {
      require('fs').writeFileSync('/tmp/lieth-last.pdf', pdf);
      LAST_PDF.path = '/tmp/lieth-last.pdf';
      console.log('[v472] pdf_disk_ok bytes=' + pdf.length + ' path=' + LAST_PDF.path);
      LAST_PDF.buf = null;
    } catch (e472) {
      console.log('[v472] pdf_disk_write_failed: ' + e472.message);
      try { await audit(cid, String(topic).slice(0, 80), 'pdf_disk_write_failed', String(e472.message).slice(0, 120)); } catch (x472) {}
      LAST_PDF.buf = pdf;
    }
    if (!dry) await sendFileBytes(cid, pdf, fname, 'application/pdf', cap);
  }
  catch (e) { console.log('[research] send failed: ' + e.message); return 'جهزت الملف بس مش قادر أبعته دلوقتي، جرّب تاني.'; }
  await audit(cid, String(topic).slice(0, 150), 'research_pdf', 'sources=' + top.length + ' pages=~' + Math.max(1, Math.round(pdf.length / 40000)));
  console.log('[research] pdf sent ' + pdf.length + ' bytes sources=' + top.length);
  return '';
}

// ===== v233: طباعة PDF عربي بـpdfkit + bidi-js (تشكيل fontkit، ترتيب bidi-js) =====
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
      const label = 'صفحة ' + '\u2066' + (i + 1) + '\u2069' + ' من ' + '\u2066' + range.count + '\u2069';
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

// ===== v235: طباعة PDF عربي — كلمة كلمة بترتيب بصري، والتشكيل من fontkit =====
/* [DEAD COPY] مش مستخدمة — آخر تعريف للمحرّك في الملف هو الشغّال. متعدّلش هنا. */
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
        if (out.length && /^[،.:؛؟!]$/.test(w)) { out[out.length - 1] += w; continue; }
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
        const tok = ordered[i];
        const lat = (!/[؀-ۿ]/.test(tok) && /[\[\]0-9A-Za-z]/.test(tok)) ? '\u200E' + tok + '\u200E' : tok;
        doc.text(lat, x, y, { lineBreak: false });
        x += widths[i] + SPACE;
      }
      y += size * 1.72;
    };
    const para = (text, size, gap) => {
      const parts = String(text).split(/(?<=[.!؟])\s+/).filter(Boolean);
      for (let pi = 0; pi < parts.length; pi++) {
        const lines = wrap(parts[pi], size);
        if (lines.length) { const fit = Math.floor((bottom - y) / (size * 1.72)); if (fit < Math.min(2, lines.length)) { doc.addPage(); y = M; } }
        for (const ln of lines) { ensure(size * 1.72); drawLine(ln, size); }
      }
      y += gap == null ? 4 : gap;
    };
    const srcLine = (text) => {
      const size = 8.5;
      doc.font('ar').fontSize(size);
      let buf = '';
      for (const ch of String(text).trim()) {
        if (doc.widthOfString(buf + ch) > CW) { ensure(size * 1.72); doc.text(buf, M, y, { lineBreak: false }); y += size * 1.72; buf = ch; }
        else buf += ch;
      }
      if (buf) { ensure(size * 1.72); doc.text(buf, M, y, { lineBreak: false }); y += size * 1.72; }
      y += 2;
    };
    for (const b of blocks) {
      if (b.type === 'title') { y += 6; ensure(40); para(b.text, 19, 10); }
      else if (b.type === 'h2') { y += 8; ensure(72); para(b.text, 13.5, 4); }
      else if (b.type === 'p') para(b.text, 11.5, 5);
      else if (b.type === 'li') para('- ' + b.text, 11.5, 2);
      else if (b.type === 'src') para(b.text, 9, 1);
      else if (b.type === 'srcurl') srcLine(b.text);
      else if (b.type === 'space') y += (b.h || 6);
      else if (b.type === 'pagebreak') { doc.addPage(); y = M; }
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font('ar').fontSize(8).fillColor('#666');
      const label = 'صفحة ' + (i + 1) + ' من ' + range.count;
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

// ===== v236: بحث على مواقع محددة + فتح الصفحات + ترتيب بالمصداقية =====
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
    jobs.push({ q: topic + ' تقرير أرقام إحصاء', d: g.domains, tier: g.tier });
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

// ===== v237: بحث مجاني بديل لما Tavily يقفل (Google News RSS + GDELT) =====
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
  const qs = [topic + ' ' + y, topic + ' تقرير', topic + ' Egypt economy', topic + ' أرقام رسمية'];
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

// ===== v238: قراءة الصفحات عبر r.jina.ai (مجاني، بيحوّل أي صفحة لنص) + صفحات رسمية ثابتة =====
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

// ===== v239: بحث مجاني حقيقي — Bing News RSS بمصادر مباشرة + خلاصات صحافة =====
console.log('[app] build: v239-freesearch');
const V239_FEEDS = [
  { url: 'https://enterpriseam.com/feed/', tier: 4 },
  { url: 'https://www.alborsaanews.com/rss', tier: 3 },
  { url: 'https://www.dailynewsegypt.com/feed/', tier: 3 },
  { url: 'https://egyptindependent.com/feed/', tier: 3 },
  { url: 'https://www.youm7.com/rss/SectionRss?SectionID=297', tier: 2 }
];
const V239_STOP = ['في','من','على','عن','إلى','الى','مع','هو','هي','ما','لا','أن','ان','إن','او','أو','ثم','بعد','قبل','بين','حتى','كل','بعض','أثر','اثر','رفع','خفض','2024','2025','2026','2027'];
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
    console.log('[v239] bing «' + String(q).slice(0, 40) + '» items=' + items.length);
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
  const qs = [t, t + ' ' + y, t + ' ' + (y - 1), t + ' تقرير', t + ' تحليل', t + ' أرقام رسمية'];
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

// ===== v240: كتابة التقرير على أقسام — مخطط صغير، كل قسم بمصادره، والملخص من الأقسام =====
console.log('[app] build: v240-sections');
const V240_PLAN_DEFAULT = ['الإطار العام والسياق', 'الأرقام الرسمية والمؤشرات', 'الأثر على التمويل والتشغيل', 'القطاعات والفئات الأكثر تأثراً', 'المقارنة الإقليمية والدولية', 'التوقعات والمخاطر'];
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
  const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 700)).join('\n\n');
  return 'الموضوع: ' + topic + '\nالقسم المطلوب: ' + head + '\n' +
    'اكتب ' + minWords + ' كلمة على الأقل في 3 إلى 5 فقرات، كل فقرة سطر منفصل، من المصادر اللي تحت بس. كل رقم جنبه [رقم المصدر]. ممنوع ** وممنوع عناوين فرعية وممنوع جداول. اللي مش مدعوم بمصدر متكتبهوش، ولو المصادر مش كفاية اكتب أقصر.\n\nالمصادر:\n' + lines;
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
  const sys = 'إنت باحث مصري. بتكتب من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه [رقم المصدر]. ممنوع ** وممنوع جداول ماركداون وممنوع أي كلام عن نفسك.';
  const tkeys = v240Keys(topic);
  let heads = V240_PLAN_DEFAULT.slice(0, 6);
  try {
    const planTxt = await v240Ask('الموضوع: ' + topic + '\nاكتب 5 عناوين أقسام عربية قصيرة (٣-٦ كلمات) لتقرير عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.', 'إنت محرر تقارير عربي. ردك عناوين بس، سطر لكل عنوان.');
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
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
    const paras = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/^[-•*]\s+/, '').trim()).filter((x) => x.length > 60 && !/^\[?\d+\]?\s*$/.test(x));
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
  const sumTxt = await v240Ask('الموضوع: ' + topic + '\nاكتب خمس جمل كملخص تنفيذي، كل جملة في سطر، من غير أي رقم جديد. استخدم الأرقام اللي في النص ده بس وكل رقم جنبه [رقم المصدر] زي ما هو:\n' + joined, sys);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40).slice(0, 5);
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

// ===== v242: الأرقام والأقواس بتترسم كوحدات LTR كاملة (متقسمة runs حسب النص) + فحص سلامة الرسم + فلتر خلاصات على العنوان =====
console.log('[app] build: v242-numerals');
/* [DEAD COPY] مش مستخدمة — آخر تعريف للمحرّك في الملف هو الشغّال. متعدّلش هنا. */
pdfTokensEngine = function () {
  const PDFDocument = require('pdfkit');
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M, SPACE = 3.2;
  const RE_AR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const RE_LAT = /[0-9A-Za-z\u0660-\u0669\u06F0-\u06F9]/;
  function runsOfToken(tok) {
    const chars = Array.from(String(tok));
    const out = [];
    let cur = '', kind = null;
    const flush = () => { if (cur) { out.push({ s: cur, ar: kind === 'ar' }); cur = ''; } };
    for (const ch of chars) {
      let k;
      if (RE_AR.test(ch)) k = 'ar';
      else if (RE_LAT.test(ch)) k = 'lat';
      else k = kind === null ? 'lat' : kind;
      if (kind === null) { kind = k; cur = ch; continue; }
      if (k === kind) { cur += ch; continue; }
      flush(); kind = k; cur = ch;
    }
    flush();
    return out;
  }
  function visualRuns(toks) {
    const out = [];
    for (let i = toks.length - 1; i >= 0; i--) {
      const rs = runsOfToken(toks[i]);
      for (let k = rs.length - 1; k >= 0; k--) out.push(rs[k]);
    }
    return out;
  }
  function checkLine(toks) {
    const want = toks.map((t) => Array.from(String(t))).reduce((a, b) => a.concat(b), []);
    const got = visualRuns(toks).map((r) => Array.from(r.s)).reduce((a, b) => a.concat(b), []).reverse();
    if (got.length !== want.length) throw new Error('bidi length mismatch');
    for (let i = 0; i < want.length; i++) if (got[i] !== want[i]) throw new Error('bidi order mismatch at ' + i);
  }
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
        if (out.length && /^[،.:؛؟!]$/.test(w)) { out[out.length - 1] += w; continue; }
        out.push(w);
      }
      return out;
    };
    const widthOfRuns = (runs, size) => {
      doc.font('ar').fontSize(size);
      let w = 0;
      for (const r of runs) w += doc.widthOfString(r.s);
      return w + SPACE * Math.max(0, runs.length - 1);
    };
    const wrap = (text, size) => {
      const toks = tokensOf(text);
      const lines = [];
      let cur = [];
      for (const t of toks) {
        const cand = cur.concat([t]);
        if (!cur.length || widthOfRuns(visualRuns(cand), size) <= CW) cur = cand;
        else { lines.push(cur); cur = [t]; }
      }
      if (cur.length) lines.push(cur);
      return lines;
    };
    const drawLine = (toks, size) => {
      doc.font('ar').fontSize(size);
      checkLine(toks);
      const runs = visualRuns(toks);
      const widths = runs.map((r) => doc.widthOfString(r.s));
      const total = widths.reduce((a, b) => a + b, 0) + SPACE * Math.max(0, runs.length - 1);
      let x = M + CW - total;
      for (let i = 0; i < runs.length; i++) {
        doc.text(runs[i].s, x, y, { lineBreak: false });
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
      const label = 'صفحة ' + (i + 1) + ' من ' + range.count;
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
};
v239Feed = async function (f, keys) {
  try {
    const xml = await fetchText(f.url, 12000);
    if (!xml) return [];
    const items = v239Items(xml, 20);
    const hit = [];
    for (const s of items) {
      const title = String(s.title || '').toLowerCase();
      let n = 0;
      for (const k of keys) if (title.indexOf(k) >= 0) n++;
      if (keys.length >= 3 && n < 2) continue;
      if (keys.length < 3 && keys.length && n < 1) continue;
      hit.push(s);
    }
    if (hit.length) console.log('[v242] feed ' + hostOfUrl(f.url) + ' matched=' + hit.length);
    return hit;
  } catch (e) { return []; }
};

// ===== v242: الأرقام والأقواس بتترسم كوحدات LTR كاملة (متقسمة runs حسب النص) + فحص سلامة الرسم + فلتر خلاصات على العنوان =====
console.log('[app] build: v242b-numerals-fix');
/* [DEAD COPY] مش مستخدمة — آخر تعريف للمحرّك في الملف هو الشغّال. متعدّلش هنا. */
pdfTokensEngine = function () {
  const PDFDocument = require('pdfkit');
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M, SPACE = 3.2;
  const RE_AR = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const RE_LAT = /[0-9A-Za-z\u0660-\u0669\u06F0-\u06F9]/;
  function runsOfToken(tok) {
    const chars = Array.from(String(tok));
    const out = [];
    let cur = '', kind = null;
    const flush = () => { if (cur) { out.push({ s: cur, ar: kind === 'ar' }); cur = ''; } };
    for (const ch of chars) {
      let k;
      if (RE_AR.test(ch)) k = 'ar';
      else if (RE_LAT.test(ch)) k = 'lat';
      else k = kind === null ? 'lat' : kind;
      if (kind === null) { kind = k; cur = ch; continue; }
      if (k === kind) { cur += ch; continue; }
      flush(); kind = k; cur = ch;
    }
    flush();
    for (const r of out) if (!r.ar) r.s = r.s.replace(/\u066A/g, '%').replace(/\u060C/g, ',').replace(/\u061B/g, ';').replace(/\u061F/g, '?');
    return out;
  }
  function visualRuns(toks) {
    const out = [];
    for (let i = toks.length - 1; i >= 0; i--) {
      const rs = runsOfToken(toks[i]);
      for (let k = rs.length - 1; k >= 0; k--) out.push(rs[k]);
    }
    return out;
  }
  function checkLine(toks) {
    const seq = [];
    for (const t of toks) for (const r of runsOfToken(t)) seq.push(r.s);
    const back = visualRuns(toks).slice().reverse().map((r) => r.s).join('');
    if (back !== seq.join('')) throw new Error('bidi run order mismatch: ' + seq.join('').slice(0, 40));
  }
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
        if (out.length && /^[،.:؛؟!]$/.test(w)) { out[out.length - 1] += w; continue; }
        out.push(w);
      }
      return out;
    };
    const widthOfRuns = (runs, size) => {
      doc.font('ar').fontSize(size);
      let w = 0;
      for (const r of runs) w += doc.widthOfString(r.s);
      return w + SPACE * Math.max(0, runs.length - 1);
    };
    const wrap = (text, size) => {
      const toks = tokensOf(text);
      const lines = [];
      let cur = [];
      for (const t of toks) {
        const cand = cur.concat([t]);
        if (!cur.length || widthOfRuns(visualRuns(cand), size) <= CW) cur = cand;
        else { lines.push(cur); cur = [t]; }
      }
      if (cur.length) lines.push(cur);
      return lines;
    };
    const drawLine = (toks, size) => {
      doc.font('ar').fontSize(size);
      checkLine(toks);
      const runs = visualRuns(toks);
      const widths = runs.map((r) => doc.widthOfString(r.s));
      const total = widths.reduce((a, b) => a + b, 0) + SPACE * Math.max(0, runs.length - 1);
      let x = M + CW - total;
      for (let i = 0; i < runs.length; i++) {
        doc.text(runs[i].s, x, y, { lineBreak: false });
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
      const label = 'صفحة ' + (i + 1) + ' من ' + range.count;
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
};
v239Feed = async function (f, keys) {
  try {
    const xml = await fetchText(f.url, 12000);
    if (!xml) return [];
    const items = v239Items(xml, 20);
    const hit = [];
    for (const s of items) {
      const title = String(s.title || '').toLowerCase();
      let n = 0;
      for (const k of keys) if (title.indexOf(k) >= 0) n++;
      if (keys.length >= 3 && n < 2) continue;
      if (keys.length < 3 && keys.length && n < 1) continue;
      hit.push(s);
    }
    if (hit.length) console.log('[v242] feed ' + hostOfUrl(f.url) + ' matched=' + hit.length);
    return hit;
  } catch (e) { return []; }
};

// ===== v244: تقرير أطول — 8 أقسام، 320 كلمة للقسم، 4 مصادر للقسم =====
console.log('[app] build: v244-longer');
const V244_HEADS = ['الإطار العام والسياق', 'الأرقام الرسمية والمؤشرات', 'سياسة البنك المركزي وقرارات الفائدة', 'الأثر على التمويل والتشغيل', 'القطاعات والفئات الأكثر تأثراً', 'المقارنة الإقليمية والدولية', 'التوقعات والمخاطر', 'ما الذي يجب متابعته'];
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  const core = v243Core(tkeys);
  const pool = v243Pool(sources);
  let heads = V244_HEADS.slice(0, 8);
  try {
    const planTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب 8 عناوين أقسام عربية قصيرة (٣-٦ كلمات) لتقرير مطوّل عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.');
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 6) heads = lines.slice(0, 8);
  } catch (e) {}
  console.log('[v244] heads=' + heads.length);
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 14);
    let picks = v240Pick(sources, keys, 4).filter(Boolean);
    if (picks.length < 2) picks = sources.slice(idx % Math.max(1, sources.length), (idx % Math.max(1, sources.length)) + 4).filter(Boolean);
    const secPool = v243Pool(picks);
    const txt = await v241Ask(v241Prompt(topic, head, picks, 320));
    let paras = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/^[-•*]\s+/, '').trim()).filter((x) => x.length > 60 && !/^\[?\d+\]?\s*$/.test(x));
    const before = paras.length;
    paras = paras.filter((p) => v243NumOk(p, secPool));
    if (paras.length !== before) console.log('[v244] dropped ' + (before - paras.length) + ' paragraphs with unsourced numbers');
    if (paras.join(' ').split(/\s+/).filter(Boolean).length < 120 && picks.length) {
      const fill = picks.slice(0, 3).map((s) => {
        const body = String(s.text || '').slice(250, 1400).trim();
        return body.length > 150 ? 'من ' + String(s.title || '').slice(0, 80) + ' — ' + body : '';
      }).filter((f) => f && v243NumOk(f, secPool));
      for (const f of fill) paras.push(f);
    }
    return { h: head, p: paras.slice(0, 9), b: [] };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v244] done ' + out.filter((x) => x.p.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.p.length) };
  if (!doc.sections.length) return null;
  const joined = doc.sections.map((s) => s.h + ': ' + s.p.join(' ').slice(0, 260)).join('\n');
  const sumTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب خمس جمل كملخص تنفيذي، كل جملة في سطر، من غير أي رقم جديد. استخدم الأرقام اللي في النص ده بس وكل رقم جنبه [رقم المصدر] زي ما هو:\n' + joined);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40 && v243NumOk(x, pool)).slice(0, 5);
  if (!sum.length) sum = doc.sections[0].p.slice(0, 2);
  doc.summary = sum;
  const words = doc.sections.reduce((n, s) => n + s.p.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v244] sections=' + doc.sections.length + ' words=' + words);
  return doc;
};

// ===== v245: helpers فحص الأرقام اللي v244 بينادي عليها + فلتر صلة على العنوان =====
console.log('[app] build: v245-numhelpers');
function v243Nums(text) {
  const out = [];
  const re = /[0-9][0-9.,]*/g;
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const v = m[0].replace(/[.,]+$/, '').replace(/,/g, '');
    if (v.replace(/[^0-9]/g, '').length >= 2) out.push(v);
  }
  return out;
}
function v243Pool(sources) {
  const set = new Set();
  for (const s of sources || []) for (const v of v243Nums(String(s.title || '') + ' ' + String(s.text || ''))) set.add(v);
  return set;
}
function v243NumOk(par, pool) {
  for (const v of v243Nums(par)) {
    if (/^[0-9]{4}$/.test(v)) { const y = Number(v); if (y < 1900 || y > 2100) return false; }
    if (!pool || !pool.has(v)) return false;
  }
  return true;
}
function v243Core(keys) { return (keys || []).filter((k) => k && k.length >= 5); }
function v243Relevant(s, core) {
  if (!core || !core.length) return true;
  const blob = (String(s.title || '') + ' ' + String(s.desc || '') + ' ' + String(s.text || '').slice(0, 300)).toLowerCase();
  let n = 0;
  for (const k of core) if (blob.indexOf(k) >= 0) n++;
  return n >= 2;
}
v239Feed = async function (f, keys) {
  try {
    const xml = await fetchText(f.url, 12000);
    if (!xml) return [];
    const items = v239Items(xml, 20);
    const core = v243Core(keys);
    const hit = items.filter((s) => v243Relevant(s, core.length ? core : keys));
    if (hit.length) console.log('[v245] feed ' + hostOfUrl(f.url) + ' matched=' + hit.length);
    return hit;
  } catch (e) { return []; }
};

// ===== v246: كاتب التقرير بيكلم جيميني مباشرة (من غير بيرسونا الشات القصيرة) =====
console.log('[app] build: v246-writer-direct');
async function v246Gemini(prompt, sys, maxTok) {
  if (!GEMINI_KEY) return '';
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: maxTok || 3000 }
      })
    });
    if (!r.ok) { console.log('[v246] gemini http ' + r.status); return ''; }
    const j = await r.json();
    const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
    return parts.map((p) => p.text || '').join('').trim();
  } catch (e) { console.log('[v246] gemini failed: ' + String(e.message).slice(0, 60)); return ''; }
}
v241Ask = async function (prompt) {
  let t = await v246Gemini(prompt, V241_SYS, 3000);
  if (t && t.length > 500) return String(t).replace(/\*\*/g, '').trim();
  for (let i = 0; i < 2; i++) {
    try { t = await askGroq(prompt, V241_SYS); } catch (e) { console.log('[v246] groq failed: ' + String(e.message).slice(0, 50)); }
    if (t && t.length > 500) return String(t).replace(/\*\*/g, '').trim();
    await new Promise((r) => setTimeout(r, 4000));
  }
  return String(t || '').replace(/\*\*/g, '').trim();
};

// ===== v247: كل قسم على نداءين (سياق وأرقام + تحليل وأثر) عشان الطول يوصل 10-15 صفحة =====
console.log('[app] build: v247-two-pass');
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  const pool = v243Pool(sources);
  let heads = V244_HEADS.slice(0, 8);
  try {
    const planTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب 10 عناوين أقسام عربية قصيرة (٣-٦ كلمات) لتقرير مطوّل عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.');
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 6) heads = lines.slice(0, 10);
  } catch (e) {}
  console.log('[v247] heads=' + heads.length);
  const partPrompt = (topic, head, picks, which, words) => {
    const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 650)).join('\n\n');
    const ask = which === 1
      ? 'اكتب الجزء الأول: السياق والأرقام والحقائق. ' + words + ' كلمة في 4 إلى 6 فقرات، كل فقرة سطر منفصل، كل رقم جنبه [رقم المصدر].'
      : 'اكتب الجزء الثاني: التحليل والأثر والتبعات وما ينبني على الأرقام اللي فوق. ' + words + ' كلمة في 4 إلى 6 فقرات، كل فقرة سطر منفصل، كل رقم جنبه [رقم المصدر].';
    return 'الموضوع: ' + topic + '\nالقسم: ' + head + '\n' + ask + '\nاللي مش مدعوم بمصدر متكتبهوش.\n\nالمصادر:\n' + lines;
  };
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 14);
    let picks = v240Pick(sources, keys, 4).filter(Boolean);
    if (picks.length < 2) picks = sources.slice(idx % Math.max(1, sources.length), (idx % Math.max(1, sources.length)) + 4).filter(Boolean);
    const secPool = v243Pool(picks);
    const clean = (txt) => String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/^[-•*]\s+/, '').trim()).filter((x) => x.length > 60 && !/^\[?\d+\]?\s*$/.test(x)).filter((p) => v243NumOk(p, secPool));
    const a = await v241Ask(partPrompt(topic, head, picks, 1, 380));
    const b = await v241Ask(partPrompt(topic, head, picks, 2, 380));
    let paras = clean(a).concat(clean(b));
    if (paras.join(' ').split(/\s+/).filter(Boolean).length < 200 && picks.length) {
      const fill = picks.slice(0, 3).map((s) => {
        const body = String(s.text || '').slice(250, 1600).trim();
        return body.length > 150 ? 'من ' + String(s.title || '').slice(0, 80) + ' — ' + body : '';
      }).filter((f) => f && v243NumOk(f, secPool));
      for (const f of fill) paras.push(f);
    }
    return { h: head, p: paras.slice(0, 12), b: [] };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v247] done ' + out.filter((x) => x.p.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.p.length) };
  if (!doc.sections.length) return null;
  const joined = doc.sections.map((s) => s.h + ': ' + s.p.join(' ').slice(0, 240)).join('\n');
  const sumTxt = await v241Ask('الموضوع: ' + topic + '\nاكتب خمس جمل كملخص تنفيذي، كل جملة في سطر، من غير أي رقم جديد. استخدم الأرقام اللي في النص ده بس وكل رقم جنبه [رقم المصدر] زي ما هو:\n' + joined);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40 && v243NumOk(x, pool)).slice(0, 5);
  if (!sum.length) sum = doc.sections[0].p.slice(0, 2);
  doc.summary = sum;
  const words = doc.sections.reduce((n, s) => n + s.p.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v247] sections=' + doc.sections.length + ' words=' + words);
  return doc;
};

// ===== v249: كل قسم نقاط مرقّمة بمرجع، والملخص من العناوين والنقاط =====
console.log('[app] build: v249-bullets');
function v248Norm(t) {
  return String(t || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function v249Groq(prompt, sys) {
  if (!GROQ_KEY) return '';
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
      body: JSON.stringify({ model: GROQ_MODEL, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }], max_tokens: 1600, temperature: 0.5, frequency_penalty: 0.6, presence_penalty: 0.3 })
    });
    if (!r.ok) { console.log('[v249] groq http ' + r.status); return ''; }
    const j = await r.json();
    return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
  } catch (e) { return ''; }
}
async function v249Ask(prompt, maxTok) {
  let t = await v246Gemini(prompt, V241_SYS, maxTok || 2000);
  if (t && t.length > 200) return String(t).replace(/\*\*/g, '').trim();
  t = await v249Groq(prompt, V241_SYS);
  if (t && t.length > 200) return String(t).replace(/\*\*/g, '').trim();
  await new Promise((r) => setTimeout(r, 4000));
  t = await v249Groq(prompt, V241_SYS);
  return String(t || '').replace(/\*\*/g, '').trim();
}
const V249_HEADS = ['الإطار العام والسياق', 'الأرقام الرئيسية', 'قرارات البنك المركزي', 'الأثر على تمويل المشروعات', 'القطاعات الأكثر تأثراً', 'المقارنة الإقليمية', 'التوقعات والمخاطر', 'ما يجب متابعته', 'خلافات وتحديات التطبيق', 'خلاصة القطاع المصرفي'];
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  const pool = v243Pool(sources);
  let heads = V249_HEADS.slice(0, 8);
  try {
    const planTxt = await v249Ask('الموضوع: ' + topic + '\nاكتب 10 عناوين أقسام عربية قصيرة (٣-٦ كلمات) لتقرير عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.', 800);
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 6) heads = lines.slice(0, 10);
  } catch (e) {}
  console.log('[v249] heads=' + heads.length);
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 14);
    let picks = v240Pick(sources, keys, 4).filter(Boolean);
    if (picks.length < 2) picks = sources.slice(idx % Math.max(1, sources.length), (idx % Math.max(1, sources.length)) + 4).filter(Boolean);
    const secPool = v243Pool(picks);
    const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 800)).join('\n\n');
    const ask = 'الموضوع: ' + topic + '\nالقسم: ' + head + '\n' +
      'اكتب من ٦ إلى ٨ نقاط مرقّمة عن القسم ده. كل نقطة سطر لوحده، تبدأ بـ«١. » و«٢. » وهكذا، ومكونة من جملة أو جملتين بس، وفي آخرها المرجع [رقم المصدر]. ممنوع تكتب نفس الفكرة مرتين، وممنوع أي مقدمة أو خاتمة أو عنوان. النقطة اللي مش لاقي لها سند في المصادر متكتبهاش. ممنوع أي رقم مش موجود في المصادر.\n\nالمصادر:\n' + lines;
    let txt = await v249Ask(ask, 1600);
    let pts = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').trim())
      .filter((x) => x.length > 40)
      .map((x) => x.replace(/^[-•*]\s*/, '').replace(/^[0-9\u0660-\u0669]+\s*[.)\-]\s*/, '').trim())
      .filter((x) => x.length > 40 && v243NumOk(x, secPool));
    const uniq = [];
    const seen = new Set();
    for (const p of pts) {
      const k = v248Norm(p).split(' ').slice(0, 10).join(' ');
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push(p);
    }
    return { h: head, p: [], b: uniq.slice(0, 8) };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v249] done ' + out.filter((x) => x.b.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.b.length) };
  if (!doc.sections.length) return null;
  const points = doc.sections.map((s) => s.h + ': ' + s.b.slice(0, 2).join(' ').slice(0, 220)).join('\n');
  const sumTxt = await v249Ask('الموضوع: ' + topic + '\nمن النقاط دي اكتب خمس جمل كملخص تنفيذي، كل جملة سطر، من غير أي رقم خالص ومن غير تكرار، كل جملة عن فكرة مختلفة:\n' + points, 800);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length > 40 && !/[0-9]/.test(x)).slice(0, 5);
  if (!sum.length) sum = doc.sections[0].b.slice(0, 2);
  doc.summary = sum;
  const words = doc.sections.reduce((n, s) => n + s.b.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v249] sections=' + doc.sections.length + ' points=' + doc.sections.reduce((n, s) => n + s.b.length, 0) + ' words=' + words);
  return doc;
};

// ===== v250: ديدوب عبر كل الأقسام (مش جوه القسم بس) =====
console.log('[app] build: v250-globaldedupe');
function v250Shingles(t) {
  const w = v248Norm(t).split(' ').filter(Boolean);
  const s = new Set();
  for (let i = 0; i + 2 < w.length; i++) s.add(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]);
  return s;
}
const v250Prev = writeReport;
writeReport = async function (topic, sub, sources) {
  const doc = await v250Prev(topic, sub, sources);
  if (!doc) return doc;
  const seen = [];
  let dropped = 0;
  for (const sec of doc.sections) {
    const keep = [];
    for (const p of sec.b) {
      const sh = v250Shingles(p);
      if (!sh.size) { keep.push(p); continue; }
      const head = v248Norm(p).split(' ').slice(0, 7).join(' ');
      let dup = false;
      for (const s of seen) {
        if (head && s.head && head === s.head) { dup = true; break; }
        let inter = 0;
        for (const x of sh) if (s.sh.has(x)) inter++;
        if (inter / sh.size >= 0.6) { dup = true; break; }
      }
      if (dup) { dropped++; continue; }
      seen.push({ sh: sh, head: head });
      keep.push(p);
    }
    sec.b = keep;
  }
  doc.sections = doc.sections.filter((s) => s.b.length);
  const sumSeen = new Set();
  doc.summary = doc.summary.filter((x) => {
    const k = v248Norm(x).split(' ').slice(0, 6).join(' ');
    if (sumSeen.has(k)) return false;
    sumSeen.add(k);
    return true;
  });
  const words = doc.sections.reduce((n, s) => n + s.b.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v250] dropped=' + dropped + ' sections=' + doc.sections.length + ' points=' + doc.sections.reduce((n, s) => n + s.b.length, 0) + ' words=' + words);
  return doc;
};
/* [DEAD COPY] مش مستخدمة — آخر تعريف للمحرّك في الملف هو الشغّال. متعدّلش هنا. */
pdfTokensEngine = function () {
  const PDFDocument = require('pdfkit');
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M, SPACE = 3.2;
  const RE_AR = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const RE_LAT = /[0-9A-Za-z\u0660-\u0669\u06F0-\u06F9]/;
  function runsOfToken(tok) {
    const chars = Array.from(String(tok));
    const out = [];
    let cur = '', kind = null;
    const flush = () => { if (cur) { out.push({ s: cur, ar: kind === 'ar' }); cur = ''; } };
    for (const ch of chars) {
      let k;
      if (RE_AR.test(ch)) k = 'ar';
      else if (RE_LAT.test(ch)) k = 'lat';
      else k = kind === null ? 'lat' : kind;
      if (kind === null) { kind = k; cur = ch; continue; }
      if (k === kind) { cur += ch; continue; }
      flush(); kind = k; cur = ch;
    }
    flush();
    for (const r of out) if (!r.ar) r.s = r.s.replace(/\u066A/g, '%').replace(/\u060C/g, ',').replace(/\u061B/g, ';').replace(/\u061F/g, '?');
    return out;
  }
  function visualRuns(toks) {
    const out = [];
    for (let i = toks.length - 1; i >= 0; i--) {
      const rs = runsOfToken(toks[i]);
      for (let k = rs.length - 1; k >= 0; k--) out.push(rs[k]);
    }
    return out;
  }
  function checkLine(toks) {
    const seq = [];
    for (const t of toks) for (const r of runsOfToken(t)) seq.push(r.s);
    const back = visualRuns(toks).slice().reverse().map((r) => r.s).join('');
    if (back !== seq.join('')) throw new Error('bidi run order mismatch: ' + seq.join('').slice(0, 40));
  }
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
        if (out.length && /^[،.:؛؟!]$/.test(w)) { out[out.length - 1] += w; continue; }
        out.push(w);
      }
      return out;
    };
    const widthOfRuns = (runs, size) => {
      doc.font('ar').fontSize(size);
      let w = 0;
      for (const r of runs) w += doc.widthOfString(r.s);
      return w + SPACE * Math.max(0, runs.length - 1);
    };
    const wrap = (text, size, indent) => {
      const toks = tokensOf(text);
      const lines = [];
      let cur = [];
      for (const t of toks) {
        const cand = cur.concat([t]);
        if (!cur.length || widthOfRuns(visualRuns(cand), size) <= CW - (indent || 0)) cur = cand;
        else { lines.push(cur); cur = [t]; }
      }
      if (cur.length) lines.push(cur);
      return lines;
    };
    const drawLine = (toks, size, indent) => {
      doc.font('ar').fontSize(size);
      checkLine(toks);
      const runs = visualRuns(toks);
      const widths = runs.map((r) => doc.widthOfString(r.s));
      const total = widths.reduce((a, b) => a + b, 0) + SPACE * Math.max(0, runs.length - 1);
      let x = M + CW - (indent || 0) - total;
      for (let i = 0; i < runs.length; i++) {
        doc.text(runs[i].s, x, y, { lineBreak: false });
        x += widths[i] + SPACE;
      }
      y += size * 1.72;
    };
    const para = (text, size, gap, indent) => {
      for (const ln of wrap(text, size, indent)) { ensure(size * 1.72); drawLine(ln, size, indent); }
      y += gap == null ? 4 : gap;
    };
    for (const b of blocks) {
      if (b.type === 'title') { y += 6; ensure(40); para(b.text, 19, 10); }
      else if (b.type === 'h2') { y += 8; ensure(30); para(b.text, 13.5, 4); }
      else if (b.type === 'p') para(b.text, 11.5, 5);
      else if (b.type === 'li') {
        ensure(11.5 * 1.72);
        doc.font('ar').fontSize(11.5);
        const mw = doc.widthOfString('\u2022');
        doc.text('\u2022', M + CW - mw, y, { lineBreak: false });
        para(b.text, 11.5, 2, 12);
      }
      else if (b.type === 'src') para(b.text, 8.5, 1);
      else if (b.type === 'space') y += (b.h || 6);
      else if (b.type === 'pagebreak') { doc.addPage(); y = M; }
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font('ar').fontSize(8).fillColor('#666');
      const label = 'صفحة ' + (i + 1) + ' من ' + range.count;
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
};


// ===== v251: نقاط أكتر وأقسام أكتر، مصادر متنوعة لكل قسم، والملخص نقاط =====
function v251Pick(sources, keys, n, rot) {
  const scored = sources.map((s, i) => ({ s: s, i: i, k: v240Score(s, keys), h: hostOfUrl(s.url) }));
  scored.sort((a, b) => (b.k - a.k) || (a.i - b.i));
  const rr = rot % Math.max(1, scored.length);
  const roted = scored.slice(rr).concat(scored.slice(0, rr));
  const out = [];
  const hosts = new Set();
  for (const x of roted) {
    if (out.length >= n) break;
    if (hosts.has(x.h)) continue;
    hosts.add(x.h);
    out.push(x.s);
  }
  for (const x of roted) { if (out.length >= n) break; if (out.indexOf(x.s) < 0) out.push(x.s); }
  return out.filter(Boolean);
}
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  const pool = v243Pool(sources);
  let heads = V249_HEADS.slice(0, 12);
  try {
    const planTxt = await v249Ask('الموضوع: ' + topic + '\nاكتب 12 عنوان قسم عربي قصير (٣-٦ كلمات) لتقرير مفصّل عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.', 900);
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 8) heads = lines.slice(0, 12);
  } catch (e) {}
  console.log('[v251] heads=' + heads.length);
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 14);
    const picks = v251Pick(sources, keys, 4, idx * 3);
    const secPool = v243Pool(picks);
    const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 800)).join('\n\n');
    const ask = 'الموضوع: ' + topic + '\nالقسم: ' + head + '\n' +
      'اكتب من ١٠ إلى ١٢ نقطة عن القسم ده. كل نقطة سطر لوحده، من غير أي ترقيم أو شرطة، جملة أو جملتين بس، وفي آخرها المرجع [رقم المصدر] — ووزّع المراجع على المصادر المختلفة، ممنوع كل النقاط بنفس المرجع. ممنوع تكرار الفكرة، وممنوع مقدمة أو خاتمة. اللي مش مدعوم بمصدر متكتبهوش، وممنوع أي رقم مش موجود في المصادر.\n\nالمصادر:\n' + lines;
    const txt = await v249Ask(ask, 2000);
    let pts = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').trim())
      .filter((x) => x.length > 35)
      .map((x) => x.replace(/^[-•*]\s*/, '').replace(/^[0-9\u0660-\u0669]+\s*[.)\-]\s*/, '').trim())
      .filter((x) => x.length > 35 && v243NumOk(x, secPool));
    const uniq = [];
    const seen = new Set();
    for (const p of pts) {
      const k = v248Norm(p).split(' ').slice(0, 10).join(' ');
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push(p);
    }
    return { h: head, p: [], b: uniq.slice(0, 12) };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v251] done ' + out.filter((x) => x.b.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.b.length) };
  if (!doc.sections.length) return null;
  const brief = doc.sections.map((s) => s.h + ' | ' + String(s.b[0] || '').slice(0, 160)).join('\n');
  const sumTxt = await v249Ask('الموضوع: ' + topic + '\nمن العناوين وأهم نقطة في كل قسم، اكتب ٤ نقاط كملخص تنفيذي. كل نقطة سطر لوحده، من غير ترقيم، جملة واحدة قصيرة، ولو فيها رقم لازم يكون موجود في النص اللي تحت ومعه [رقم المصدر]:\n' + brief, 700);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').replace(/^[0-9\u0660-\u0669]+\s*[.)\-]\s*/, '').trim()).filter((x) => x.length > 35 && v243NumOk(x, pool));
  const sumSeen = new Set();
  sum = sum.filter((x) => { const k = v248Norm(x).split(' ').slice(0, 6).join(' '); if (sumSeen.has(k)) return false; sumSeen.add(k); return true; }).slice(0, 4);
  if (!sum.length) sum = doc.sections.slice(0, 3).map((s) => s.b[0]);
  doc.summary = sum;
  const words = doc.sections.reduce((n, s) => n + s.b.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v251] sections=' + doc.sections.length + ' points=' + doc.sections.reduce((n, s) => n + s.b.length, 0) + ' words=' + words);
  return doc;
};
pdfTokensEngine = function () {
  const PDFDocument = require('pdfkit');
  const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, CW = PAGE_W - 2 * M, SPACE = 3.2;
  const RE_AR = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const RE_LAT = /[0-9A-Za-z\u0660-\u0669\u06F0-\u06F9]/;
  function runsOfToken(tok) {
    const chars = Array.from(String(tok));
    const out = [];
    let cur = '', kind = null;
    const flush = () => { if (cur) { out.push({ s: cur, ar: kind === 'ar' }); cur = ''; } };
    for (const ch of chars) {
      let k;
      if (RE_AR.test(ch)) k = 'ar';
      else if (RE_LAT.test(ch)) k = 'lat';
      else k = kind === null ? 'lat' : kind;
      if (kind === null) { kind = k; cur = ch; continue; }
      if (k === kind) { cur += ch; continue; }
      flush(); kind = k; cur = ch;
    }
    flush();
    for (const r of out) if (!r.ar) r.s = r.s.replace(/\u066A/g, '%').replace(/\u060C/g, ',').replace(/\u061B/g, ';').replace(/\u061F/g, '?');
    return out;
  }
  function visualRuns(toks) {
    const out = [];
    for (let i = toks.length - 1; i >= 0; i--) {
      const rs = runsOfToken(toks[i]);
      for (let k = rs.length - 1; k >= 0; k--) out.push(rs[k]);
    }
    return out;
  }
  function checkLine(toks) {
    const seq = [];
    for (const t of toks) for (const r of runsOfToken(t)) seq.push(r.s);
    const back = visualRuns(toks).slice().reverse().map((r) => r.s).join('');
    if (back !== seq.join('')) throw new Error('bidi run order mismatch: ' + seq.join('').slice(0, 40));
  }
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
        if (out.length && /^[،.:؛؟!]$/.test(w)) { out[out.length - 1] += w; continue; }
        out.push(w);
      }
      return out;
    };
    const widthOfRuns = (runs, size) => {
      doc.font('ar').fontSize(size);
      let w = 0;
      for (const r of runs) w += doc.widthOfString(r.s);
      return w + SPACE * Math.max(0, runs.length - 1);
    };
    const wrap = (text, size, indent) => {
      const toks = tokensOf(text);
      const lines = [];
      let cur = [];
      for (const t of toks) {
        const cand = cur.concat([t]);
        if (!cur.length || widthOfRuns(visualRuns(cand), size) <= CW - (indent || 0)) cur = cand;
        else { lines.push(cur); cur = [t]; }
      }
      if (cur.length) lines.push(cur);
      return lines;
    };
    const drawLine = (toks, size, indent) => {
      doc.font('ar').fontSize(size);
      checkLine(toks);
      const runs = visualRuns(toks);
      const widths = runs.map((r) => doc.widthOfString(r.s));
      const total = widths.reduce((a, b) => a + b, 0) + SPACE * Math.max(0, runs.length - 1);
      let x = M + CW - (indent || 0) - total;
      for (let i = 0; i < runs.length; i++) {
        doc.text(runs[i].s, x, y, { lineBreak: false });
        x += widths[i] + SPACE;
      }
      y += size * 1.72;
    };
    const para = (text, size, gap, indent) => {
      const lines = wrap(text, size, indent);
      const fit = Math.floor((bottom - y) / (size * 1.72));
      if (lines.length > 1 && fit < 2) { doc.addPage(); y = M; }
      for (const ln of lines) { ensure(size * 1.72); drawLine(ln, size, indent); }
      y += gap == null ? 4 : gap;
    };
    const srcLine = (text, url) => {
      const size = 8.5;
      doc.font('ar').fontSize(size).fillColor('#1a4f8a');
      const t = String(text).trim();
      ensure(size * 1.72);
      const w = doc.widthOfString(t);
      doc.text(t, M, y, { lineBreak: false });
      if (url) { try { doc.link(M, y - 2, Math.max(w, 40), size * 1.5, { url: String(url) }); } catch (e) {} }
      doc.fillColor('#000');
      y += size * 1.72 + 2;
    };
    for (const b of blocks) {
      if (b.type === 'title') { y += 6; ensure(40); para(b.text, 19, 10); }
      else if (b.type === 'h2') { y += 8; ensure(72); para(b.text, 13.5, 4); }
      else if (b.type === 'p') para(b.text, 11.5, 5);
      else if (b.type === 'li') {
        ensure(11.5 * 1.72);
        doc.font('ar').fontSize(11.5);
        const mw = doc.widthOfString('\u2022');
        doc.text('\u2022', M + CW - mw, y, { lineBreak: false });
        para(b.text, 11.5, 2, 12);
      }
      else if (b.type === 'src') para(b.text, 9, 1);
      else if (b.type === 'srcurl') srcLine(b.text, b.url);
      else if (b.type === 'space') y += (b.h || 6);
      else if (b.type === 'pagebreak') { doc.addPage(); y = M; }
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.font('ar').fontSize(8).fillColor('#666');
      const label = 'صفحة ' + (i + 1) + ' من ' + range.count;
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
};


// ===== v251: نقاط أكتر وأقسام أكتر، مصادر متنوعة لكل قسم، والملخص نقاط =====
function v251Pick(sources, keys, n, rot) {
  const scored = sources.map((s, i) => ({ s: s, i: i, k: v240Score(s, keys), h: hostOfUrl(s.url) }));
  scored.sort((a, b) => (b.k - a.k) || (a.i - b.i));
  const rr = rot % Math.max(1, scored.length);
  const roted = scored.slice(rr).concat(scored.slice(0, rr));
  const out = [];
  const hosts = new Set();
  for (const x of roted) {
    if (out.length >= n) break;
    if (hosts.has(x.h)) continue;
    hosts.add(x.h);
    out.push(x.s);
  }
  for (const x of roted) { if (out.length >= n) break; if (out.indexOf(x.s) < 0) out.push(x.s); }
  return out.filter(Boolean);
}
writeReport = async function (topic, sub, sources) {
  const tkeys = v240Keys(topic);
  const pool = v243Pool(sources);
  let heads = V249_HEADS.slice(0, 12);
  try {
    const planTxt = await v249Ask('الموضوع: ' + topic + '\nاكتب 12 عنوان قسم عربي قصير (٣-٦ كلمات) لتقرير مفصّل عن الموضوع ده، كل عنوان في سطر، من غير ترقيم ومن غير أي كلام تاني.', 900);
    const lines = String(planTxt || '').split('\n').map((x) => x.replace(/^[-•*\d.\s]+/, '').replace(/^#+\s*/, '').trim()).filter((x) => x.length >= 6 && x.length <= 60);
    if (lines.length >= 8) heads = lines.slice(0, 12);
  } catch (e) {}
  console.log('[v251] heads=' + heads.length);
  const writeOne = async (head, idx) => {
    const keys = v240Keys(head).concat(tkeys).slice(0, 14);
    const picks = v251Pick(sources, keys, 4, idx * 3);
    const secPool = v243Pool(picks);
    const lines = picks.map((s, i) => '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 110) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 800)).join('\n\n');
    const ask = 'الموضوع: ' + topic + '\nالقسم: ' + head + '\n' +
      'اكتب من ١٠ إلى ١٢ نقطة عن القسم ده. كل نقطة سطر لوحده، من غير أي ترقيم أو شرطة، جملة أو جملتين بس، وفي آخرها المرجع [رقم المصدر] — ووزّع المراجع على المصادر المختلفة، ممنوع كل النقاط بنفس المرجع. ممنوع تكرار الفكرة، وممنوع مقدمة أو خاتمة. اللي مش مدعوم بمصدر متكتبهوش، وممنوع أي رقم مش موجود في المصادر.\n\nالمصادر:\n' + lines;
    const txt = await v249Ask(ask, 2000);
    let pts = String(txt || '').split('\n').map((x) => x.replace(/^#+\s*/, '').trim())
      .filter((x) => x.length > 35)
      .map((x) => x.replace(/^[-•*]\s*/, '').replace(/^[0-9\u0660-\u0669]+\s*[.)\-]\s*/, '').trim())
      .filter((x) => x.length > 35 && v243NumOk(x, secPool));
    const uniq = [];
    const seen = new Set();
    for (const p of pts) {
      const k = v248Norm(p).split(' ').slice(0, 10).join(' ');
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push(p);
    }
    return { h: head, p: [], b: uniq.slice(0, 12) };
  };
  const out = [];
  for (let i = 0; i < heads.length; i += 2) {
    const pair = heads.slice(i, i + 2);
    const res = await Promise.all(pair.map((h, k) => writeOne(h, i + k).catch(() => ({ h: h, p: [], b: [] }))));
    for (const r of res) out.push(r);
    console.log('[v251] done ' + out.filter((x) => x.b.length).length + '/' + heads.length);
  }
  const doc = { title: String(topic).slice(0, 120), summary: [], sections: out.filter((x) => x.b.length) };
  if (!doc.sections.length) return null;
  const brief = doc.sections.map((s) => s.h + ' | ' + String(s.b[0] || '').slice(0, 160)).join('\n');
  const sumTxt = await v249Ask('الموضوع: ' + topic + '\nمن العناوين وأهم نقطة في كل قسم، اكتب ٤ نقاط كملخص تنفيذي. كل نقطة سطر لوحده، من غير ترقيم، جملة واحدة قصيرة، ولو فيها رقم لازم يكون موجود في النص اللي تحت ومعه [رقم المصدر]:\n' + brief, 700);
  let sum = String(sumTxt || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').replace(/^#+\s*/, '').replace(/^[0-9\u0660-\u0669]+\s*[.)\-]\s*/, '').trim()).filter((x) => x.length > 35 && v243NumOk(x, pool));
  const sumSeen = new Set();
  sum = sum.filter((x) => { const k = v248Norm(x).split(' ').slice(0, 6).join(' '); if (sumSeen.has(k)) return false; sumSeen.add(k); return true; }).slice(0, 4);
  if (!sum.length) sum = doc.sections.slice(0, 3).map((s) => s.b[0]);
  doc.summary = sum;
  const words = doc.sections.reduce((n, s) => n + s.b.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v251] sections=' + doc.sections.length + ' points=' + doc.sections.reduce((n, s) => n + s.b.length, 0) + ' words=' + words);
  return doc;
};

// ===== v252: الملخص يدخل في نفس ديدوب النقاط (النقطة المكررة تتشال من القسم مش من الملخص) =====
console.log('[app] build: v252-summarydedupe');
const v252Prev = writeReport;
writeReport = async function (topic, sub, sources) {
  const doc = await v252Prev(topic, sub, sources);
  if (!doc) return doc;
  const seen = [];
  for (const s of doc.summary || []) {
    const sh = v250Shingles(s);
    if (sh.size) seen.push({ sh: sh, head: v248Norm(s).split(' ').slice(0, 7).join(' ') });
  }
  let dropped = 0;
  for (const sec of doc.sections) {
    const keep = [];
    for (const p of sec.b) {
      const sh = v250Shingles(p);
      if (!sh.size) { keep.push(p); continue; }
      const head = v248Norm(p).split(' ').slice(0, 7).join(' ');
      let dup = false;
      for (const s of seen) {
        if (head && s.head && head === s.head) { dup = true; break; }
        let inter = 0;
        for (const x of sh) if (s.sh.has(x)) inter++;
        if (inter / sh.size >= 0.55) { dup = true; break; }
      }
      if (dup) { dropped++; continue; }
      seen.push({ sh: sh, head: head });
      keep.push(p);
    }
    sec.b = keep;
  }
  doc.sections = doc.sections.filter((s) => s.b.length);
  const words = doc.sections.reduce((n, s) => n + s.b.join(' ').split(/\s+/).filter(Boolean).length, 0);
  console.log('[v252] dropped against summary=' + dropped + ' sections=' + doc.sections.length + ' words=' + words);
  return doc;
};

// ===== v253: الملخص ٤ جمل قصيرة متمايزة، كل واحدة بمرجعها، ومفيش تكرار جوّاه =====
console.log('[app] build: v253-shortsummary');
const v253Prev = writeReport;
writeReport = async function (topic, sub, sources) {
  const doc = await v253Prev(topic, sub, sources);
  if (!doc) return doc;
  const raw = (doc.summary || []).join(' ');
  const sents = String(raw).split(/(?<=[.!؟])\s+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 25);
  const kept = [];
  for (const s of sents) {
    const words = s.split(/\s+/);
    const short = words.length > 22 ? words.slice(0, 22).join(' ') + ' ' + ((s.match(/\[[0-9]+\]/) || [''])[0]) : s;
    const sh = v250Shingles(short);
    const head = v248Norm(short).split(' ').slice(0, 5).join(' ');
    let dup = false;
    for (const k of kept) {
      if (k.head === head) { dup = true; break; }
      let inter = 0;
      for (const y of sh) if (k.sh.has(y)) inter++;
      if (sh.size && inter / sh.size >= 0.35) { dup = true; break; }
    }
    if (dup) continue;
    kept.push({ sh: sh, head: head, text: short });
    if (kept.length >= 4) break;
  }
  if (kept.length) doc.summary = kept.map((k) => k.text);
  else if (doc.sections && doc.sections[0] && doc.sections[0].b.length) {
    doc.summary = [String(doc.sections[0].b[0]).split(/\s+/).slice(0, 20).join(' ')];
    console.log('[v253] summary fell back to one line');
  }
  console.log('[v253] summary lines=' + doc.summary.length);
  return doc;
};

// ===== v254: خطوة تفكير داخلية للأسئلة المنطقية/الحسابية/المقارنة + حساب في الكود =====
console.log('[app] build: v254-think');
const v254Orig = askGemini;
const V254_MARK = /(ولا|أم |ام |أفضل|افضل|أيهما|ايهما|لو |يبقى|كام|قد إيه|قد ايه|احسب|نسبة|أروح|اروح|أعمل|اعمل|أختار|اختار|أنفع|انفع|ينفع|أجيب|اجيب)/;
function v254NeedsThink(s) {
  const t = String(s || '');
  if (t.length > 400 || t.length < 6) return false;
  if (!V254_MARK.test(t)) return false;
  return /[?؟]/.test(t) || /(ولا|أم |ام |أفضل|افضل|كام|احسب|نسبة)/.test(t);
}
const V254_AR = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
function v254Digits(s) { return String(s || '').replace(/[٠-٩]/g, (c) => V254_AR[c] || c); }
function v254Math(text) {
  const t = v254Digits(text).replace(/[,٬]/g, '');
  const out = [];
  let m;
  const re = /(\d+(?:\.\d+)?)\s*(?:على|÷|\/)\s*(\d+(?:\.\d+)?)/g;
  while ((m = re.exec(t)) !== null) { const a = Number(m[1]), b = Number(m[2]); if (b) out.push(m[1] + ' ÷ ' + m[2] + ' = ' + (Math.round((a / b) * 100) / 100)); }
  const re2 = /(\d+(?:\.\d+)?)\s*(?:في|×|\*)\s*(\d+(?:\.\d+)?)/g;
  while ((m = re2.exec(t)) !== null) { out.push(m[1] + ' × ' + m[2] + ' = ' + (Math.round(Number(m[1]) * Number(m[2]) * 100) / 100)); }
  const re3 = /(\d+(?:\.\d+)?)\s*(?:\+|زائد|ناقص|-)\s*(\d+(?:\.\d+)?)/g;
  while ((m = re3.exec(t)) !== null) {
    const neg = /ناقص|-/.test(m[0]);
    const a = Number(m[1]), b = Number(m[2]);
    out.push(m[1] + (neg ? ' - ' : ' + ') + m[2] + ' = ' + (Math.round((neg ? a - b : a + b) * 100) / 100));
  }
  return out.slice(0, 3);
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  try {
    const s = String(text || '');
    if (v254NeedsThink(s)) {
      const math = v254Math(s);
      const think = await v254Orig(chatId, 'السؤال: ' + s + '\nفكّر بصوت عالي: إيه المطلوب بالظبط؟ إيه المعطيات؟ وإيه الاستنتاج؟ متكتبش رد للمستخدم.', mode, 'إنت محلل منطقي. ردك ٣ سطور بالكتير: المطلوب / المعطيات / الاستنتاج. لو السؤال فيه شرط أو نتيجة، اتبع الشرط مش الكلمة الأخيرة.');
      if (think && think.length > 20) {
        let ctx = (extra || '') + '\n\nتفكير داخلي (متظهرش للمستخدم، اتبعه ومتخالفهوش):\n' + String(think).slice(0, 700);
        if (math.length) ctx += '\nحساب محسوب في الكود (استخدمه زي ما هو): ' + math.join(' | ');
        console.log('[v254] think injected chat=' + chatId + ' math=' + math.length);
        return await v254Orig(chatId, text, mode, ctx, modelName);
      }
    }
  } catch (e) { console.log('[v254] think failed: ' + String(e.message).slice(0, 70)); }
  return await v254Orig(chatId, text, mode, extra, modelName);
};

// ===== v255: تفكير أقوى — الهدف والقيود وأي خيار يخدمهم، والرد ملزم بالاستنتاج =====
console.log('[app] build: v255-think2');
const v255Orig = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  try {
    const s = String(text || '');
    if (v254NeedsThink(s)) {
      const math = v254Math(s);
      const ask = 'السؤال: ' + s + '\n' +
        'جاوب في ٤ سطور بالظبط:\n' +
        '١) الهدف الحقيقي اللي بيسأل عنه إيه؟\n' +
        '٢) إيه القيود في السؤال اللي بتغيّر الجواب؟ (حاجة لازم تتنقل أو تتعمل، وقت، تكلفة، شرط)\n' +
        '٣) أي خيار من الخيارات بيخدم الهدف والقيود؟ وليه الخيار التاني غلط؟\n' +
        '٤) الاستنتاج: جملة واحدة فيها الجواب الصح.\n' +
        'متحكمش على كلمة واحدة في السؤال — احكم على الموقف كله.';
      const think = await v255Orig(chatId, ask, mode, 'إنت محلل منطقي دقيق. ممنوع أي رد للمستخدم، ٤ سطور بس بالشكل المطلوب. لو في شرط في السؤال بيقلب المعنى، اتبعه.');
      if (think && think.length > 20) {
        let ctx = (extra || '') + '\n\nتحليل داخلي للسؤال (متظهرش للمستخدم):\n' + String(think).slice(0, 800) +
          '\n\nقاعدة ملزمة: ردك لازم يوافق «الاستنتاج» اللي فوق. لو الرد اللي هتكتبه يعارضه، غيّره قبل ما تكتب. متخالفش التحليل.';
        if (math.length) ctx += '\nحساب محسوب في الكود (استخدمه زي ما هو): ' + math.join(' | ');
        console.log('[v255] think injected chat=' + chatId + ' math=' + math.length);
        return await v255Orig(chatId, text, mode, ctx, modelName);
      }
    }
  } catch (e) { console.log('[v255] think failed: ' + String(e.message).slice(0, 70)); }
  return await v255Orig(chatId, text, mode, extra, modelName);
};

// ===== v256: التفكير الداخلي بنداء جيميني مباشر (من غير بيرسونا الشات القصيرة) + لوج للنص =====
console.log('[app] build: v256-think3');
const v256Orig = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  try {
    const s = String(text || '');
    if (v254NeedsThink(s)) {
      const math = v254Math(s);
      const ask = 'السؤال: ' + s + '\n\n' +
        'جاوب في ٤ سطور بالظبط:\n' +
        '١) الهدف: هو رايح يعمل إيه بالظبط؟\n' +
        '٢) القيود: إيه اللي لازم يكون معاه أو يتنقل عشان الهدف يتم؟ (الحاجة نفسها، وقت، تكلفة، شرط)\n' +
        '٣) المقارنة: كل خيار من الخيارات — هل بيحقق الهدف والقيود؟ اذكر ليه الخيار التاني فاشل.\n' +
        '٤) الاستنتاج: جملة واحدة = الجواب الصح.\n' +
        'قاعدة: الجواب لازم يخلّي الهدف يتم. لو خيار بيمنع الهدف، فهو غلط حتى لو كان أسهل أو أقرب.';
      let think = '';
      try { think = await v246Gemini(ask, 'إنت محلل منطقي دقيق. ردك ٤ سطور بس بالشكل المطلوب، من غير أي كلام زيادة.', 700); } catch (e) { console.log('[v256] gemini think failed: ' + String(e.message).slice(0, 50)); }
      if (!think || think.length < 20) { try { think = await v256Orig(chatId, ask, mode, 'إنت محلل منطقي. ٤ سطور بس.'); } catch (e) {} }
      if (think && think.length > 20) {
        console.log('[v256] think: ' + String(think).replace(/\s+/g, ' ').slice(0, 220));
        let ctx = (extra || '') + '\n\nتحليل داخلي للسؤال (متظهرش للمستخدم):\n' + String(think).slice(0, 800) +
          '\n\nقاعدة ملزمة: ردك لازم يوافق «الاستنتاج» اللي فوق. لو الرد اللي هتكتبه يعارضه، غيّره قبل ما تكتب.';
        if (math.length) ctx += '\nحساب محسوب في الكود (استخدمه زي ما هو): ' + math.join(' | ');
        return await v256Orig(chatId, text, mode, ctx, modelName);
      }
    }
  } catch (e) { console.log('[v256] think failed: ' + String(e.message).slice(0, 70)); }
  return await v256Orig(chatId, text, mode, extra, modelName);
};

// ===== v257: التحليل الداخلي بيتحط في دور المستخدم مش في السيستم، عشان الرد ما يتجاهلوش =====
console.log('[app] build: v257-think4');
const v257Orig = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  try {
    const s = String(text || '');
    if (v254NeedsThink(s)) {
      const math = v254Math(s);
      const ask = 'السؤال: ' + s + '\n\nجاوب في ٤ سطور: ١) الهدف ٢) القيود اللي لازم تتحقق ٣) أي خيار بيحققهم وليه التاني فاشل ٤) الاستنتاج في جملة.';
      let think = '';
      try { think = await v246Gemini(ask, 'إنت محلل منطقي دقيق. ٤ سطور بس، من غير كلام زيادة.', 600); } catch (e) {}
      if (!think || think.length < 20) { try { think = await v257Orig(chatId, ask, mode, 'إنت محلل منطقي. ٤ سطور بس.'); } catch (e) {} }
      if (think && think.length > 20) {
        const est = (String(think).match(/الاستنتاج[^\n]*/) || [''])[0].slice(0, 200);
        const userTurn = 'السؤال: ' + s + '\n\nالتحليل اللي اتشغل قبل الرد:\n' + String(think).slice(0, 700) +
          (math.length ? '\nحساب بالكود: ' + math.join(' | ') : '') +
          '\n\nدلوقتي اكتب الرد النهائي على السؤال بالمصري في جملة أو اتنين. الرد لازم يوافق الاستنتاج ده' + (est ? ' (' + est + ')' : '') + ' وممنوع تخالفه أو تقول العكس.';
        console.log('[v257] think->user turn: ' + String(think).replace(/\s+/g, ' ').slice(0, 150));
        return await v257Orig(chatId, userTurn, mode, extra, modelName);
      }
    }
  } catch (e) { console.log('[v257] think failed: ' + String(e.message).slice(0, 60)); }
  return await v257Orig(chatId, text, mode, extra, modelName);
};

// ===== v258: طبقة تفكير واحدة بس — بتنده الأصل مباشرة، ومفيش تكرار من الطبقات القديمة =====
console.log('[app] build: v258-thinkbase');
const v258Base = v254Orig;
let v258Busy = false;
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  if (v258Busy || !v254NeedsThink(s)) return await v258Base(chatId, text, mode, extra, modelName);
  try {
    v258Busy = true;
    const math = v254Math(s);
    let think = '';
    try { think = await v246Gemini('السؤال: ' + s + '\n\nجاوب في ٤ سطور: ١) الهدف ٢) القيود اللي لازم تتحقق ٣) أي خيار بيحققهم وليه التاني فاشل ٤) الاستنتاج في جملة.', 'إنت محلل منطقي دقيق. ٤ سطور بس، من غير كلام زيادة.', 600); } catch (e) {}
    if (think && think.length > 20) {
      const est = (String(think).match(/الاستنتاج[^\n]*/) || [''])[0].slice(0, 200);
      const userTurn = 'السؤال: ' + s + '\n\nالتحليل اللي اتشغل قبل الرد:\n' + String(think).slice(0, 700) +
        (math.length ? '\nحساب بالكود: ' + math.join(' | ') : '') +
        '\n\nاكتب الرد النهائي على السؤال بالمصري في جملة أو اتنين، ولازم يوافق الاستنتاج ده' + (est ? ' (' + est + ')' : '') + ' وممنوع تخالفه أو تقول العكس.';
      console.log('[v258] think->user');
      return await v258Base(chatId, userTurn, mode, extra, modelName);
    }
  } catch (e) { console.log('[v258] think failed: ' + String(e.message).slice(0, 50)); }
  finally { v258Busy = false; }
  return await v258Base(chatId, text, mode, extra, modelName);
};

// ===== v259: نداء واحد JSON فيه الاستنتاج والرد + تحقق من الاتساق + fallback للتحليل =====
console.log('[app] build: v259-jsonthink');
const v259Base = v254Orig;
let v259Busy = false;
async function v259Think(s) {
  const ask = 'السؤال: ' + s + '\n\nفكّر الأول: إيه الهدف؟ إيه القيود اللي لازم تتحقق؟ أي خيار بيحققهم؟\n' +
    'بعدين رد على السؤال بالمصري.\n' +
    'ردّك JSON بس بالشكل ده: {"conclusion":"الاستنتاج في جملة واحدة","reply":"الرد النهائي للمستخدم في جملة أو اتنين بالمصري"}';
  const sys = 'إنت محلل منطقي ومساعد مصري. ردّك JSON صحيح بس، من غير أي كلام براه. الرد لازم يوافق الاستنتاج.';
  let t = '';
  try { t = await v246Gemini(ask, sys, 800); } catch (e) { console.log('[v259] gemini think failed: ' + String(e.message).slice(0, 50)); }
  if (!t || t.indexOf('{') < 0) {
    try { t = await v249Groq(ask, sys); } catch (e) { console.log('[v259] groq think failed: ' + String(e.message).slice(0, 50)); }
  }
  if (!t || t.indexOf('{') < 0) return null;
  const m = String(t).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const c = String(j.conclusion || '').trim();
    const r = String(j.reply || '').trim();
    if (!c || !r) return null;
    return { conclusion: c, reply: r };
  } catch (e) { console.log('[v259] json parse failed'); return null; }
}
function v259Negates(reply, conclusion) {
  const r = v248Norm(reply);
  const c = v248Norm(conclusion);
  const pairs = [['بالعربية', 'مشي'], ['بالعربيه', 'مشي'], ['مشي', 'بالعربية'], ['مشي', 'بالعربيه']];
  for (const p of pairs) {
    if (c.indexOf(p[0]) >= 0 && r.indexOf(p[1]) >= 0 && r.indexOf(p[0]) < 0) return true;
  }
  return false;
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  if (v259Busy || !v254NeedsThink(s)) return await v259Base(chatId, text, mode, extra, modelName);
  try {
    v259Busy = true;
    const math = v254Math(s);
    let got = await v259Think(s);
    if (got && math.length) got.conclusion += ' | حساب: ' + math.join(' | ');
    if (got && !v259Negates(got.reply, got.conclusion)) {
      console.log('[v259] json ok, reply follows conclusion');
      return got.reply;
    }
    if (got) console.log('[v259] reply contradicts conclusion, retrying once');
    const forced = 'السؤال: ' + s + '\n\nردك لازم يوافق الاستنتاج ده: ' + (got ? got.conclusion : 'الجواب لازم يخلّي الهدف يتم') +
      '\nاكتب الرد النهائي بالمصري في جملة أو اتنين، وممنوع تقول العكس.' + (math.length ? '\nحساب بالكود: ' + math.join(' | ') : '');
    const second = await v259Base(chatId, forced, mode, extra, modelName);
    if (second && !v259Negates(second, got ? got.conclusion : '')) return second;
    console.log('[v259] analysis ignored after two tries');
    return got ? got.reply : await v259Base(chatId, text, mode, extra, modelName);
  } catch (e) { console.log('[v259] think failed: ' + String(e.message).slice(0, 50)); }
  finally { v259Busy = false; }
  return await v259Base(chatId, text, mode, extra, modelName);
};

// ===== v260: برومبت تفكير بيجبر على سؤال «إيه اللي لازم يتنقل؟» + لوج للاستنتاج =====
console.log('[app] build: v260-constraint');
const v260Base = v254Orig;
let v260Busy = false;
async function v260Think(s) {
  const ask = 'السؤال: ' + s + '\n\n' +
    'قبل ما ترد، جاوب على الأربعة دول بالترتيب:\n' +
    'أ) هو رايح يعمل إيه بالظبط؟\n' +
    'ب) إيه الحاجة اللي لازم تكون موجودة أو تتنقل معاه عشان الحاجة دي تحصل؟ (الحاجة نفسها — العربية، الشنطة، الورق...)\n' +
    'ج) كل خيار في السؤال: هل بينقل الحاجة دي؟ لو لأ، الخيار غلط حتى لو أسهل أو أقرب.\n' +
    'د) الجواب = الخيار اللي بينقل الحاجة ويخلّي الهدف يتم.\n\n' +
    'ردّك JSON بس: {"conclusion":"الجواب في جملة واحدة وفيه اسم الحاجة اللي لازم تتنقل","reply":"الرد النهائي للمستخدم بالمصري في جملة أو اتنين"}';
  const sys = 'إنت محلل منطقي. قاعدة ملزمة: لو في حاجة لازم تتنقل عشان الهدف يتم، فالجواب لازم يكون الوسيلة اللي تنقلها. الرد لازم يوافق الاستنتاج. JSON صحيح بس.';
  let t = '';
  try { t = await v246Gemini(ask, sys, 800); } catch (e) { console.log('[v260] gemini failed: ' + String(e.message).slice(0, 40)); }
  if (!t || t.indexOf('{') < 0) { try { t = await v249Groq(ask, sys); } catch (e) { console.log('[v260] groq failed: ' + String(e.message).slice(0, 40)); } }
  if (!t || t.indexOf('{') < 0) return null;
  const m = String(t).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const c = String(j.conclusion || '').trim();
    const r = String(j.reply || '').trim();
    if (!c || !r) return null;
    return { conclusion: c, reply: r };
  } catch (e) { return null; }
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  if (v260Busy || !v254NeedsThink(s)) return await v260Base(chatId, text, mode, extra, modelName);
  try {
    v260Busy = true;
    const math = v254Math(s);
    let got = await v260Think(s);
    if (got) console.log('[v260] conclusion: ' + got.conclusion.slice(0, 140));
    if (got && math.length) got.conclusion += ' | حساب: ' + math.join(' | ');
    if (got && !v259Negates(got.reply, got.conclusion)) return got.reply;
    if (got) console.log('[v260] reply contradicts conclusion, retry once');
    const forced = 'السؤال: ' + s + '\n\nالاستنتاج الإلزامي: ' + (got ? got.conclusion : 'الجواب لازم يكون الوسيلة اللي تنقل الحاجة اللي محتاجة تتنقل') +
      '\nاكتب الرد النهائي بالمصري في جملة أو اتنين، وممنوع تقول العكس.' + (math.length ? '\nحساب بالكود: ' + math.join(' | ') : '');
    const second = await v260Base(chatId, forced, mode, extra, modelName);
    if (second && !v259Negates(second, got ? got.conclusion : '')) return second;
    console.log('[v260] analysis ignored after two tries');
    return got ? got.reply : await v260Base(chatId, text, mode, extra, modelName);
  } catch (e) { console.log('[v260] think failed: ' + String(e.message).slice(0, 40)); }
  finally { v260Busy = false; }
  return await v260Base(chatId, text, mode, extra, modelName);
};

// ===== v261: إعادة محاولة على الإرسال نفسه لما الشبكة تقطع + فحص كلمة البداية الغلط =====
console.log('[app] build: v261-sendretry');
const v261SendBase = send;
function v261Same(a, b) {
  const n = (x) => String(x || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[^\p{L}\p{N}]/gu, '');
  const x = n(a), y = n(b);
  if (!x || !y) return false;
  return x === y || (x.length > 12 && y.indexOf(x.slice(0, 12)) >= 0) || (y.length > 12 && x.indexOf(y.slice(0, 12)) >= 0);
}
async function v261LastMine(chatId) {
  try {
    const r = await fetch(WAHA + '/api/' + SESSION + '/chats/' + encodeURIComponent(chatId) + '/messages?limit=3&downloadMedia=false',
      { headers: { 'X-Api-Key': WAHA_KEY }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const arr = Array.isArray(j) ? j : (j.messages || []);
    return arr.filter((m) => m && m.fromMe).map((m) => ({ body: String(m.body || ''), ts: Number(m.timestamp || 0) }));
  } catch (e) { return null; }
}
function v261NetErr(m) { return /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|network|EAI_AGAIN|UND_ERR|aborted/i.test(String(m || '')); }
send = async function (chatId, text, opts) {
  try { return await v261SendBase(chatId, text, opts); }
  catch (e) {
    const msg = String((e && e.message) || '');
    if (!v261NetErr(msg)) throw e;
    console.log('[v261] send network error: ' + msg.slice(0, 60) + ' - checking if it landed');
    const waits = [1500, 4000];
    for (let i = 0; i < waits.length; i++) {
      await new Promise((res) => setTimeout(res, waits[i]));
      const mine = await v261LastMine(chatId);
      if (mine && mine.length) {
        const now = Math.floor(Date.now() / 1000);
        const hit = mine.find((m) => (now - m.ts) < 180 && v261Same(m.body, text));
        if (hit) {
          console.log('[v261] already delivered, not resending');
          await audit(chatId, text, 'sent', 'v261 confirmed after network error').catch(() => {});
          return true;
        }
      }
      console.log('[v261] retry ' + (i + 1) + ': not delivered, resending');
      try {
        const ok = await v261SendBase(chatId, text, Object.assign({}, opts || {}, { fast: true }));
        if (ok) { console.log('[v261] retry ' + (i + 1) + ' delivered'); return ok; }
      } catch (e2) {
        const m2 = String((e2 && e2.message) || '');
        if (!v261NetErr(m2)) throw e2;
        console.log('[v261] retry ' + (i + 1) + ' failed: ' + m2.slice(0, 60));
      }
    }
    await audit(chatId, text, 'failed', 'v261 network failed after retries').catch(() => {});
    console.log('[v261] gave up after retries, logged as failed');
    throw e;
  }
};
const v261Base = v254Orig;
let v261Busy = false;
function v261Lead(reply) {
  const r = String(reply || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/\s+/g, ' ').trim();
  return /^(امشي|امشى|روح مشي|روح مشى|روح على رجليك|على رجليك|مشي)/.test(r);
}
function v261SaysCar(c) { return /(بالعربي[هة]|العربي[هة])/.test(String(c || '')); }
function v261Walks(r) {
  return /(امشي|امشى|مشي|روح مشي|روح مشى|على رجليك|على رجليا)/.test(String(r || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا'));
}
function v261Bad(reply, conclusion) {
  if (v259Negates(reply, conclusion)) return true;
  if (!v261SaysCar(conclusion)) return false;
  if (v261Lead(reply)) return true;
  if (v261Walks(reply) && !/(عربي[هة])/.test(String(reply || ''))) return true;
  return false;
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  if (v261Busy || !v254NeedsThink(s)) return await v261Base(chatId, text, mode, extra, modelName);
  try {
    v261Busy = true;
    const math = v254Math(s);
    let got = await v260Think(s);
    if (got) console.log('[v261] conclusion: ' + got.conclusion.slice(0, 140));
    if (got && math.length) got.conclusion += ' | حساب: ' + math.join(' | ');
    if (got && !v261Bad(got.reply, got.conclusion)) return got.reply;
    if (got) console.log('[v261] rejected (contradiction or wrong opening word), retry once');
    const forced = 'السؤال: ' + s + '\n\nالاستنتاج الإلزامي: ' + (got ? got.conclusion : 'الجواب لازم يكون الوسيلة اللي تنقل الحاجة اللي محتاجة تتنقل') +
      '\nاكتب الرد النهائي بالمصري في جملة أو اتنين، وممنوع تقول العكس. ولو الاستنتاج إنه يروح بالعربية، ابدأ الرد بفعل يوضح إنه يركب العربية (زي: اركب العربية...)، وممنوع تبدأ بـ«امشي» أو «روح مشي» أو «على رجليك».' +
      (math.length ? '\nحساب بالكود: ' + math.join(' | ') : '');
    const second = await v261Base(chatId, forced, mode, extra, modelName);
    if (second && !v261Bad(second, got ? got.conclusion : '')) return second;
    console.log('[v261] still bad after two tries, sending first reply anyway');
    return got ? got.reply : await v261Base(chatId, text, mode, extra, modelName);
  } catch (e) { console.log('[v261] think failed: ' + String(e.message).slice(0, 40)); }
  finally { v261Busy = false; }
  return await v261Base(chatId, text, mode, extra, modelName);
};

// ===== v262: طابور إرسال دائم — الرد ما يضيعش لو واتساب كان لسه بيقوم =====
console.log('[app] build: v262-outbox');
const v262Build = 'v262-outbox';
const v262Raw = v261SendBase;
const v262Crypto = require('node:crypto');
const v262Als = new (require('node:async_hooks').AsyncLocalStorage)();
const v262BaseHandle = handleMessage;
handleMessage = async function (m) {
  const id = (m && (m.id || (m.key && m.key.id) || m.messageId)) || '';
  return v262Als.run({ id: String(id || '') }, () => v262BaseHandle(m));
};
function v262Key(chatId, text) {
  const st = v262Als.getStore() || {};
  if (st.id) return 'm:' + st.id;
  const h = v262Crypto.createHash('sha1').update(String(text || '')).digest('hex').slice(0, 16);
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000));
  return 'h:' + chatId + ':' + bucket + ':' + h;
}
pool.query('create table if not exists pending_sends (id bigserial primary key, dkey text unique not null, chat_id text not null, text text not null, attempts int not null default 0, created_at timestamptz not null default now(), last_error text)')
  .then(() => console.log('[v262] pending_sends ready'))
  .catch((e) => console.log('[v262] pending_sends table failed: ' + e.message));
async function v262Enqueue(dkey, chatId, text, err) {
  try {
    await pool.query('insert into pending_sends (dkey, chat_id, text, attempts, last_error) values ($1,$2,$3,1,$4) on conflict (dkey) do update set attempts = pending_sends.attempts + 1, last_error = excluded.last_error',
      [dkey, String(chatId), String(text), String(err || '').slice(0, 200)]);
    console.log('[v262] queued for later chat=' + chatId + ' key=' + dkey.slice(0, 20));
  } catch (e) { console.log('[v262] queue write failed: ' + e.message); }
}
async function v262Deliver(chatId, text) {
  // لو الرسالة وصلت فعلًا في محاولة سابقة، منبعتهاش تاني
  const mine = await v261LastMine(chatId);
  if (mine && mine.length) {
    const now = Math.floor(Date.now() / 1000);
    const hit = mine.find((m) => (now - m.ts) < 86400 && v261Same(m.body, text));
    if (hit) return 'landed';
  }
  const ok = await v262Raw(chatId, text, { fast: true });
  return ok ? 'sent' : 'blocked';
}
let v262Flushing = false;
async function v262Flush() {
  if (v262Flushing) return;
  v262Flushing = true;
  try {
    const r = await pool.query("select id, dkey, chat_id, text, attempts from pending_sends where created_at < now() - interval '20 seconds' order by id limit 5");
    for (const row of r.rows) {
      try {
        const res = await v262Deliver(row.chat_id, row.text);
        if (res === 'landed') {
          await pool.query('delete from pending_sends where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'sent', 'v262 delivered earlier, deduped').catch(() => {});
          console.log('[v262] flush: already landed, dropped key=' + String(row.dkey).slice(0, 20));
        } else if (res === 'sent') {
          await pool.query('delete from pending_sends where id=$1', [row.id]);
          console.log('[v262] flush: delivered late key=' + String(row.dkey).slice(0, 20));
        } else {
          await pool.query('update pending_sends set attempts = attempts + 1, last_error = $2 where id=$1', [row.id, 'send refused/blocked']);
          await pool.query('delete from pending_sends where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'failed', 'v262 queue: send refused by guard, dropped').catch(() => {});
          console.log('[v262] flush: refused by guard, dropped key=' + String(row.dkey).slice(0, 20));
        }
      } catch (e) {
        await pool.query('update pending_sends set attempts = attempts + 1, last_error = $2 where id=$1', [row.id, String(e.message || '').slice(0, 200)]).catch(() => {});
        console.log('[v262] flush attempt failed: ' + String(e.message || '').slice(0, 50));
      }
    }
    const old = await pool.query("select id, chat_id, text from pending_sends where created_at < now() - interval '24 hours' limit 20");
    for (const row of old.rows) {
      await pool.query('delete from pending_sends where id=$1', [row.id]);
      await audit(row.chat_id, row.text, 'failed', 'v262 queue: expired after 24h').catch(() => {});
    }
    if (old.rows.length) console.log('[v262] pruned ' + old.rows.length + ' expired queued sends');
  } catch (e) { console.log('[v262] flush error: ' + String(e.message || '').slice(0, 60)); }
  finally { v262Flushing = false; }
}
setInterval(() => { v262Flush().catch(() => {}); }, 20000).unref();
send = async function (chatId, text, opts) {
  const dkey = v262Key(chatId, text);
  try { return await v262Raw(chatId, text, opts); }
  catch (e) {
    const msg = String((e && e.message) || '');
    if (!v261NetErr(msg)) throw e;
    console.log('[v262] send network error: ' + msg.slice(0, 60) + ' key=' + dkey.slice(0, 20));
    await v262Enqueue(dkey, chatId, text, msg);
    const waits = [1500, 4000];
    for (let i = 0; i < waits.length; i++) {
      await new Promise((res) => setTimeout(res, waits[i]));
      const res = await v262Deliver(chatId, text).catch(() => 'err');
      if (res === 'landed' || res === 'sent') {
        await pool.query('delete from pending_sends where dkey=$1', [dkey]).catch(() => {});
        if (res === 'landed') await audit(chatId, text, 'sent', 'v262 confirmed after network error').catch(() => {});
        console.log('[v262] inline retry ' + (i + 1) + ': ' + res);
        return true;
      }
      console.log('[v262] inline retry ' + (i + 1) + ': ' + res);
    }
    console.log('[v262] left in queue, will retry in background');
    return false;
  }
};

// ===== v263: طابور إرسال باسم جدول صح + فحص أعمدة وقت الإقلاع (يفشل بصوت عالي) + build في الـaudit =====
console.log('[app] build: v263-outbox2');
const v263Build = 'v263-outbox2';
const v263Raw = v261SendBase;
// نوقف فلاشر v262 (كان بيقرأ من جدول غلط)
v262Flush = async function () {};
const v263Crypto = v262Crypto;
const v263Als = v262Als;
function v263Key(chatId, text) {
  const st = v263Als.getStore() || {};
  if (st.id) return 'm:' + st.id;
  const h = v263Crypto.createHash('sha1').update(String(text || '')).digest('hex').slice(0, 16);
  return 'h:' + chatId + ':' + Math.floor(Date.now() / (10 * 60 * 1000)) + ':' + h;
}
// كل صف في الـaudit لازم يقول أي إصدار كتبه
audit = async function (chatId, text, kind, reason) {
  try {
    await pool.query('insert into audit_log (chat_id, text, kind, reason, build) values ($1,$2,$3,$4,$5)',
      [String(chatId), String(text).slice(0, 4000), String(kind), reason ? String(reason).slice(0, 300) : null, v263Build]);
  } catch (e) { console.log('[audit] write failed: ' + e.message); }
};
const V263_WANT = {
  send_outbox: ['id', 'dkey', 'chat_id', 'text', 'attempts', 'created_at', 'last_error'],
  audit_log: ['id', 'chat_id', 'text', 'kind', 'reason', 'build'],
};
async function v263CheckSchema() {
  const bad = [];
  for (const t of Object.keys(V263_WANT)) {
    const r = await pool.query('select column_name from information_schema.columns where table_name=$1', [t]);
    const have = r.rows.map((x) => x.column_name);
    const miss = V263_WANT[t].filter((c) => have.indexOf(c) < 0);
    if (miss.length) bad.push(t + ' ناقصه: ' + miss.join(','));
  }
  if (bad.length) {
    console.log('[v263] SCHEMA CHECK FAILED: ' + bad.join(' | '));
    console.log('[v263] رافض أشتغل عشان الطابور مش سليم — لازم إصلاح قبل أي إرسال');
    process.exit(1);
  }
  console.log('[v263] schema check ok');
}
pool.query('create table if not exists send_outbox (id bigserial primary key, dkey text unique not null, chat_id text not null, text text not null, attempts int not null default 0, created_at timestamptz not null default now(), last_error text)')
  .then(() => v263CheckSchema())
  .then(() => pool.query('select count(*)::int as n from send_outbox'))
  .then((r) => console.log('[v263] send_outbox ready, pending=' + r.rows[0].n))
  .catch((e) => console.log('[v263] outbox init failed: ' + String(e.message || '').slice(0, 120)));
async function v263Enqueue(dkey, chatId, text, err) {
  try {
    await pool.query('insert into send_outbox (dkey, chat_id, text, attempts, last_error) values ($1,$2,$3,1,$4) on conflict (dkey) do update set attempts = send_outbox.attempts + 1, last_error = excluded.last_error',
      [dkey, String(chatId), String(text), String(err || '').slice(0, 200)]);
    console.log('[v263] queued chat=' + chatId + ' key=' + dkey.slice(0, 24));
  } catch (e) { console.log('[v263] queue write failed: ' + e.message); }
}
async function v263Deliver(chatId, text) {
  const mine = await v261LastMine(chatId);
  if (mine && mine.length) {
    const now = Math.floor(Date.now() / 1000);
    const hit = mine.find((m) => (now - m.ts) < 86400 && v261Same(m.body, text));
    if (hit) return 'landed';
  }
  const ok = await v263Raw(chatId, text, { fast: true });
  return ok ? 'sent' : 'blocked';
}
let v263Flushing = false;
async function v263Flush() {
  if (v263Flushing) return;
  v263Flushing = true;
  try {
    const r = await pool.query("select id, dkey, chat_id, text, attempts from send_outbox where created_at < now() - interval '20 seconds' order by id limit 5");
    for (const row of r.rows) {
      try {
        const res = await v263Deliver(row.chat_id, row.text);
        if (res === 'landed') {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'sent', 'v263 delivered earlier, deduped');
          console.log('[v263] flush: already landed, dropped key=' + String(row.dkey).slice(0, 24));
        } else if (res === 'sent') {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          console.log('[v263] flush: delivered late key=' + String(row.dkey).slice(0, 24));
        } else {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'failed', 'v263 queue: send refused by guard, dropped');
          console.log('[v263] flush: refused by guard, dropped key=' + String(row.dkey).slice(0, 24));
        }
      } catch (e) {
        await pool.query('update send_outbox set attempts = attempts + 1, last_error = $2 where id=$1', [row.id, String(e.message || '').slice(0, 200)]).catch(() => {});
        console.log('[v263] flush attempt failed: ' + String(e.message || '').slice(0, 50));
      }
    }
    const old = await pool.query("select id, chat_id, text from send_outbox where created_at < now() - interval '24 hours' limit 20");
    for (const row of old.rows) {
      await pool.query('delete from send_outbox where id=$1', [row.id]);
      await audit(row.chat_id, row.text, 'failed', 'v263 queue: expired after 24h');
    }
    if (old.rows.length) console.log('[v263] pruned ' + old.rows.length + ' expired queued sends');
  } catch (e) { console.log('[v263] flush error: ' + String(e.message || '').slice(0, 70)); }
  finally { v263Flushing = false; }
}
setInterval(() => { v263Flush().catch(() => {}); }, 15000).unref();
send = async function (chatId, text, opts) {
  const dkey = v263Key(chatId, text);
  try { return await v263Raw(chatId, text, opts); }
  catch (e) {
    const msg = String((e && e.message) || '');
    if (!v261NetErr(msg)) throw e;
    console.log('[v263] send network error: ' + msg.slice(0, 60) + ' key=' + dkey.slice(0, 24));
    await v263Enqueue(dkey, chatId, text, msg);
    const waits = [1500, 4000];
    for (let i = 0; i < waits.length; i++) {
      await new Promise((res) => setTimeout(res, waits[i]));
      const res = await v263Deliver(chatId, text).catch(() => 'err');
      if (res === 'landed' || res === 'sent') {
        await pool.query('delete from send_outbox where dkey=$1', [dkey]).catch(() => {});
        if (res === 'landed') await audit(chatId, text, 'sent', 'v263 confirmed after network error');
        console.log('[v263] inline retry ' + (i + 1) + ': ' + res);
        return true;
      }
      console.log('[v263] inline retry ' + (i + 1) + ': ' + res);
    }
    console.log('[v263] left in queue, background will retry');
    return false;
  }
};

// ===== v264: فحص الجداول مقسوم — طابور الإرسال يتوقف لوحده، الجداول الأساسية توقف البوت =====
console.log('[app] build: v264-schemagate');
const v264Build = 'v264-schemagate';
const v264Raw = v261SendBase;
let v264QueueOn = true;
v263Flush = async function () {};
audit = async function (chatId, text, kind, reason) {
  try {
    await pool.query('insert into audit_log (chat_id, text, kind, reason, build) values ($1,$2,$3,$4,$5)',
      [String(chatId), String(text).slice(0, 4000), String(kind), reason ? String(reason).slice(0, 300) : null, v264Build]);
  } catch (e) { console.log('[audit] write failed: ' + e.message); }
};
const V264_CORE = {
  messages: ['id', 'chat_id', 'role', 'content', 'created_at'],
  app_settings: ['key', 'value'],
  audit_log: ['id', 'chat_id', 'text', 'kind', 'reason', 'build', 'created_at'],
};
const V264_QUEUE = { send_outbox: ['id', 'dkey', 'chat_id', 'text', 'attempts', 'created_at', 'last_error'] };
async function v264Missing(want) {
  const out = [];
  for (const t of Object.keys(want)) {
    const r = await pool.query('select column_name from information_schema.columns where table_name=$1', [t]);
    const have = r.rows.map((x) => x.column_name);
    const miss = want[t].filter((c) => have.indexOf(c) < 0);
    if (miss.length) out.push(t + ' ناقصه: ' + miss.join(','));
  }
  return out;
}
async function v264Check() {
  let badCore = [];
  try { badCore = await v264Missing(V264_CORE); }
  catch (e) { console.log('[v264] schema check skipped, db not reachable yet: ' + String(e.message || '').slice(0, 80)); return; }
  if (badCore.length) {
    console.log('[v264] CORE SCHEMA FAILED: ' + badCore.join(' | '));
    console.log('[v264] رافض أشتغل — جداول أساسية مش سليمة');
    process.exit(1);
  }
  let badQ = [];
  try { badQ = await v264Missing(V264_QUEUE); } catch (e) { badQ = ['send_outbox: ' + String(e.message || '').slice(0, 60)]; }
  if (badQ.length) {
    v264QueueOn = false;
    console.log('[v264] SEND QUEUE DISABLED: ' + badQ.join(' | '));
    console.log('[v264] البوت شغال عادي، الطابور بس واقف لحد ما الجدول يتصلح');
  } else {
    console.log('[v264] schema ok, send queue on');
  }
}
pool.query('create table if not exists send_outbox (id bigserial primary key, dkey text unique not null, chat_id text not null, text text not null, attempts int not null default 0, created_at timestamptz not null default now(), last_error text)')
  .then(() => v264Check())
  .then(() => pool.query('select count(*)::int as n from send_outbox'))
  .then((r) => console.log('[v264] send_outbox pending=' + r.rows[0].n))
  .catch((e) => { console.log('[v264] outbox init failed: ' + String(e.message || '').slice(0, 100)); v264QueueOn = false; });
async function v264Enqueue(dkey, chatId, text, err) {
  try {
    await pool.query('insert into send_outbox (dkey, chat_id, text, attempts, last_error) values ($1,$2,$3,1,$4) on conflict (dkey) do update set attempts = send_outbox.attempts + 1, last_error = excluded.last_error',
      [dkey, String(chatId), String(text), String(err || '').slice(0, 200)]);
    console.log('[v264] queued chat=' + chatId + ' key=' + dkey.slice(0, 24));
  } catch (e) { console.log('[v264] queue write failed: ' + e.message); }
}
async function v264Deliver(chatId, text) {
  const mine = await v261LastMine(chatId);
  if (mine && mine.length) {
    const now = Math.floor(Date.now() / 1000);
    const hit = mine.find((m) => (now - m.ts) < 86400 && v261Same(m.body, text));
    if (hit) return 'landed';
  }
  const ok = await v264Raw(chatId, text, { fast: true });
  return ok ? 'sent' : 'blocked';
}
let v264Flushing = false;
async function v264Flush() {
  if (!v264QueueOn || v264Flushing) return;
  v264Flushing = true;
  try {
    const r = await pool.query("select id, dkey, chat_id, text, attempts from send_outbox where created_at < now() - interval '20 seconds' order by id limit 5");
    for (const row of r.rows) {
      try {
        const res = await v264Deliver(row.chat_id, row.text);
        if (res === 'landed') {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'sent', 'v264 delivered earlier, deduped');
          console.log('[v264] flush: already landed, dropped key=' + String(row.dkey).slice(0, 24));
        } else if (res === 'sent') {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          console.log('[v264] flush: delivered late key=' + String(row.dkey).slice(0, 24));
        } else {
          await pool.query('delete from send_outbox where id=$1', [row.id]);
          await audit(row.chat_id, row.text, 'failed', 'v264 queue: send refused by guard, dropped');
          console.log('[v264] flush: refused by guard, dropped key=' + String(row.dkey).slice(0, 24));
        }
      } catch (e) {
        await pool.query('update send_outbox set attempts = attempts + 1, last_error = $2 where id=$1', [row.id, String(e.message || '').slice(0, 200)]).catch(() => {});
        console.log('[v264] flush attempt failed: ' + String(e.message || '').slice(0, 50));
      }
    }
    const old = await pool.query("select id, chat_id, text from send_outbox where created_at < now() - interval '24 hours' limit 20");
    for (const row of old.rows) {
      await pool.query('delete from send_outbox where id=$1', [row.id]);
      await audit(row.chat_id, row.text, 'failed', 'v264 queue: expired after 24h');
    }
    if (old.rows.length) console.log('[v264] pruned ' + old.rows.length + ' expired queued sends');
  } catch (e) { console.log('[v264] flush error: ' + String(e.message || '').slice(0, 70)); }
  finally { v264Flushing = false; }
}
setInterval(() => { v264Flush().catch(() => {}); }, 15000).unref();
send = async function (chatId, text, opts) {
  const dkey = v263Key(chatId, text);
  try { return await v264Raw(chatId, text, opts); }
  catch (e) {
    const msg = String((e && e.message) || '');
    if (!v261NetErr(msg)) throw e;
    console.log('[v264] send network error: ' + msg.slice(0, 60) + ' queue=' + (v264QueueOn ? 'on' : 'off'));
    if (!v264QueueOn) { await audit(chatId, text, 'failed', 'v264 network error, queue disabled').catch(() => {}); throw e; }
    await v264Enqueue(dkey, chatId, text, msg);
    const waits = [1500, 4000];
    for (let i = 0; i < waits.length; i++) {
      await new Promise((res) => setTimeout(res, waits[i]));
      const res = await v264Deliver(chatId, text).catch(() => 'err');
      if (res === 'landed' || res === 'sent') {
        await pool.query('delete from send_outbox where dkey=$1', [dkey]).catch(() => {});
        if (res === 'landed') await audit(chatId, text, 'sent', 'v264 confirmed after network error');
        console.log('[v264] inline retry ' + (i + 1) + ': ' + res);
        return true;
      }
      console.log('[v264] inline retry ' + (i + 1) + ': ' + res);
    }
    console.log('[v264] left in queue, background will retry');
    return false;
  }
};

// ===== v265: مصفوفة أجزاء — كل جزء سؤال فرعي + إجابة + قيد، والرد يتكتب منها =====
console.log('[app] build: v265-parts');
const v265Build = 'v265-parts';
const v265Base = v254Orig;
let v265Busy = false;
const V265_CORR = /(لأ قصدي|لا قصدي|قصدي|مش كده|مش قصدي|أنا أقصد|انا اقصد|مش المقصود)/;
const V265_NOMONEY = /(مش معايا فلوس|مفيش فلوس|من غير فلوس|مش لاقي فلوس|معنديش فلوس|مش معي فلوس|مش معايا مبلغ|ميزانيتي محدودة)/;
const V265_PAY = /(ادفع|تدفع|هتدفع|بالبطاقة|بالكارت|تحوّل|تحول|قسط|تقسيط|فلوسك)/;
function v265Needs(s) {
  const t = String(s || '');
  if (v254NeedsThink(t)) return true;
  if (V265_CORR.test(t) || V265_NOMONEY.test(t)) return true;
  const qs = t.split(/[؟?]/).filter((x) => x.trim().length > 3).length;
  if (qs >= 2) return true;
  const items = t.split(/[،,]/).map((x) => x.trim()).filter((x) => x.length > 4).length;
  if (items >= 3 && /(عايز|محتاج|لازم|أبدأ|ابدأ)/.test(t)) return true;
  return false;
}
async function v265Think(s, prev) {
  const ask = 'السؤال: ' + s + '\n\n' +
    'فكّك السؤال لأجزاء. كل جزء: سؤال فرعي مستقل، وإجابته، وأي قيد المستخدم ذكره (مثال: «مش معايا فلوس» = قيد يمنع أي اقتراح فيه دفع).\n' +
    (prev ? 'المستخدم بيصحح رسالة سابقة. الخطة السابقة كانت: ' + prev + '\nطبّق التصحيح على الخطة دي بس، وممنوع تغيّر أي حاجة تانية.\n' : '') +
    'ردّك JSON بس: {"parts":[{"q":"السؤال الفرعي","a":"الإجابة","constraint":"القيد أو فراغ"}],"reply":"الرد النهائي بالمصري في جملة أو اتنين"}';
  const sys = 'إنت محلل منطقي. ممنوع تسيب جزء من غير إجابة. وممنوع تخالف قيد ذكره المستخدم. JSON صحيح بس.';
  let t = '';
  try { t = await v246Gemini(ask, sys, 900); } catch (e) { console.log('[v265] gemini failed: ' + String(e.message).slice(0, 40)); }
  if (!t || t.indexOf('{') < 0) { try { t = await v249Groq(ask, sys); } catch (e) { console.log('[v265] groq failed: ' + String(e.message).slice(0, 40)); } }
  if (!t || t.indexOf('{') < 0) return null;
  const m = String(t).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const parts = Array.isArray(j.parts) ? j.parts.filter((p) => p && typeof p === 'object') : [];
    const reply = String(j.reply || '').trim();
    if (!parts.length || !reply) return null;
    return { parts: parts.map((p) => ({ q: String(p.q || '').trim(), a: String(p.a || '').trim(), constraint: String(p.constraint || '').trim() })), reply };
  } catch (e) { return null; }
}
function v265Violation(reply, got, s) {
  const cons = got.parts.map((p) => p.constraint).filter(Boolean).join(' | ');
  const all = cons + ' | ' + s;
  if (V265_NOMONEY.test(all) && V265_PAY.test(String(reply || ''))) return 'قيد الفلوس: ممنوع أي اقتراح فيه دفع';
  if (v261Bad(reply, got.parts.map((p) => p.a).join(' '))) return 'الرد بيخالف استنتاج الأجزاء';
  return '';
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  if (v265Busy || !v265Needs(s)) return await v265Base(chatId, text, mode, extra, modelName);
  try {
    v265Busy = true;
    const lt = V265_CORR.test(s) ? lastTurn(chatId, 30 * 60 * 1000) : null;
    const prev = lt ? String(lt.a || '').slice(0, 600) : '';
    const got = await v265Think(s, prev);
    if (!got) { console.log('[v265] no parts, falling back'); return await v265Base(chatId, text, mode, extra, modelName); }
    const missing = got.parts.filter((p) => !p.a).map((p) => p.q || 'جزء');
    const bad = v265Violation(got.reply, got, s);
    console.log('[v265] parts=' + got.parts.length + ' missing=' + missing.length + (bad ? ' violation=' + bad : '') + (prev ? ' correction' : ''));
    if (!missing.length && !bad) return got.reply;
    const forced = 'السؤال: ' + s + '\n\n' +
      'الأجزاء اللي لازم تتجاوب كلها:\n' +
      got.parts.map((p, i) => (i + 1) + ') ' + (p.q || 'الجزء') + (p.a ? ' — إجابة مقترحة: ' + p.a : ' — لسه من غير إجابة')).join('\n') +
      (missing.length ? '\nأجزاء ناقصة لازم تجاوبها: ' + missing.join(' / ') : '') +
      (bad ? '\nممنوع: ' + bad : '') +
      (prev ? '\nالخطة السابقة: ' + prev + '\nطبّق التصحيح بس، وممنوع تغيّر ترتيب أو حاجة تانية.' : '') +
      '\nاكتب الرد النهائي بالمصري في جملة أو اتنين، يجاوب كل جزء، ويلتزم بأي قيد ذكره المستخدم.';
    const second = await v265Base(chatId, forced, mode, extra, modelName);
    if (second) { console.log('[v265] forced retry used'); return second; }
    return got.reply;
  } catch (e) { console.log('[v265] think failed: ' + String(e.message).slice(0, 40)); }
  finally { v265Busy = false; }
  return await v265Base(chatId, text, mode, extra, modelName);
};

// ===== v266: ربط الخطة السابقة وقت التصحيح — يغيّر الجزء اللي اتغير بس =====
console.log('[app] build: v266-plan');
const v266Build = 'v266-plan';
const v266Base = v254Orig;
let v266Busy = false;
const V266_CORR = V265_CORR;
pool.query('create table if not exists last_plans (chat_id text primary key, msg_id text, parts jsonb not null, reply text, updated_at timestamptz not null default now())')
  .then(() => console.log('[v266] last_plans ready'))
  .catch((e) => console.log('[v266] last_plans failed: ' + String(e.message || '').slice(0, 80)));
async function v266SavePlan(chatId, msgId, parts, reply) {
  try {
    await pool.query('insert into last_plans (chat_id, msg_id, parts, reply, updated_at) values ($1,$2,$3,$4,now()) on conflict (chat_id) do update set msg_id=excluded.msg_id, parts=excluded.parts, reply=excluded.reply, updated_at=now()',
      [String(chatId), String(msgId || ''), JSON.stringify(parts), String(reply || '').slice(0, 2000)]);
  } catch (e) { console.log('[v266] save plan failed: ' + String(e.message || '').slice(0, 60)); }
}
async function v266LoadPlan(chatId) {
  try {
    const r = await pool.query("select msg_id, parts, reply from last_plans where chat_id=$1 and updated_at > now() - interval '3 hours'", [String(chatId)]);
    if (!r.rows.length) return null;
    const parts = Array.isArray(r.rows[0].parts) ? r.rows[0].parts : [];
    if (!parts.length) return null;
    return { msgId: r.rows[0].msg_id, parts, reply: r.rows[0].reply };
  } catch (e) { console.log('[v266] load plan failed: ' + String(e.message || '').slice(0, 60)); return null; }
}
async function v266Think(s, plan) {
  const cur = plan && plan.parts.length ? JSON.stringify(plan.parts) : '';
  const ask = 'السؤال: ' + s + '\n\n' +
    (cur ? 'الخطة الحالية من الرسالة اللي فاتت: ' + cur + '\nالمستخدم بيصحح. غيّر الجزء اللي هو قصده بس، وسيب كل جزء تاني زي ما هو بالحرف.\n' : '') +
    'فكّك السؤال لأجزاء: كل جزء سؤال فرعي + إجابته + أي قيد ذكره المستخدم.\n' +
    'ردّك JSON بس: {"changed":"نص الجزء اللي اتغير، أو فراغ","parts":[{"q":"السؤال الفرعي","a":"الإجابة","constraint":"القيد أو فراغ"}],"reply":"الرد النهائي بالمصري في جملة أو اتنين"}';
  const sys = 'إنت محلل منطقي. ممنوع تسيب جزء من غير إجابة. ممنوع تخالف قيد ذكره المستخدم. ولو فيه خطة حالية، ممنوع تغيّر أي جزء غير اللي اتطلب. JSON صحيح بس.';
  let t = '';
  try { t = await v246Gemini(ask, sys, 900); } catch (e) { console.log('[v266] gemini failed: ' + String(e.message).slice(0, 40)); }
  if (!t || t.indexOf('{') < 0) { try { t = await v249Groq(ask, sys); } catch (e) { console.log('[v266] groq failed: ' + String(e.message).slice(0, 40)); } }
  if (!t || t.indexOf('{') < 0) return null;
  const m = String(t).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const parts = Array.isArray(j.parts) ? j.parts.filter((p) => p && typeof p === 'object') : [];
    const reply = String(j.reply || '').trim();
    if (!parts.length || !reply) return null;
    return { changed: String(j.changed || '').trim(), parts: parts.map((p) => ({ q: String(p.q || '').trim(), a: String(p.a || '').trim(), constraint: String(p.constraint || '').trim() })), reply };
  } catch (e) { return null; }
}
function v266Diff(oldParts, newParts) {
  const n = Math.max(oldParts.length, newParts.length);
  let d = 0;
  for (let i = 0; i < n; i++) {
    const x = oldParts[i] || {}, y = newParts[i] || {};
    if (String(x.q || '') !== String(y.q || '') || String(x.a || '') !== String(y.a || '')) d++;
  }
  return d;
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  const isCorr = V266_CORR.test(s);
  if (v266Busy || (!v265Needs(s) && !isCorr)) return await v266Base(chatId, text, mode, extra, modelName);
  try {
    v266Busy = true;
    const st = v262Als.getStore() || {};
    const plan = isCorr ? await v266LoadPlan(chatId) : null;
    const got = await v266Think(s, plan);
    if (!got) { console.log('[v266] no parts, falling back'); return await v266Base(chatId, text, mode, extra, modelName); }
    const missing = got.parts.filter((p) => !p.a).map((p) => p.q || 'جزء');
    const bad = v265Violation(got.reply, got, s);
    const changed = plan ? v266Diff(plan.parts, got.parts) : 0;
    console.log('[v266] parts=' + got.parts.length + ' missing=' + missing.length + (bad ? ' violation=' + bad : '') + (plan ? ' plan_parts=' + plan.parts.length + ' changed=' + changed : ' no-plan') + (isCorr ? ' correction' : ''));
    if (!missing.length && !bad && (!plan || changed <= 1)) {
      await v266SavePlan(chatId, st.id, got.parts, got.reply);
      return got.reply;
    }
    const forced = 'السؤال: ' + s + '\n\n' +
      (plan ? 'الخطة الحالية (متغيّرش فيها غير الجزء المطلوب):\n' + plan.parts.map((p, i) => (i + 1) + ') ' + p.q + ' — ' + p.a).join('\n') + '\n' : '') +
      (plan && changed > 1 ? 'أنت غيّرت ' + changed + ' أجزاء. مسموح تغيّر جزء واحد بس: ' + (got.changed || 'الجزء اللي المستخدم قصده') + '\n' : '') +
      (missing.length ? 'أجزاء ناقصة لازم تتجاوب: ' + missing.join(' / ') + '\n' : '') +
      (bad ? 'ممنوع: ' + bad + '\n' : '') +
      'اكتب الرد النهائي بالمصري في جملة أو اتنين، يجاوب كل جزء، ويلتزم بالقيد.';
    const second = await v266Base(chatId, forced, mode, extra, modelName);
    if (second) {
      console.log('[v266] forced retry used');
      await v266SavePlan(chatId, st.id, got.parts, second);
      return second;
    }
    return got.reply;
  } catch (e) { console.log('[v266] think failed: ' + String(e.message).slice(0, 40)); }
  finally { v266Busy = false; }
  return await v266Base(chatId, text, mode, extra, modelName);
};

// ===== v267: اتساق المعطيات + سؤال توضيحي بدل اختيار + UNVERIFIED لو التحليل فشل =====
console.log('[app] build: v267-verify');
const v267Build = 'v267-verify';
const v267Base = v254Orig;
let v267Busy = false;
const V267_INCONS = /(مش متماشي|مش متسق|متناقض|تناقض|مالهاش حل|مش مظبوط|مش منطقي|مستحيل|الأرقام مش)/;
const V267_CLARIFY = /(تقصد|قصدك|وضّح|وضح|مش فاهم|مين|أنهي|أي حاجة|سؤال|محتاج أعرف|قولّي|قولي)/;
async function v267Ask(s, plan, simple) {
  const cur = plan && plan.parts.length ? JSON.stringify(plan.parts) : '';
  const ask = simple
    ? 'السؤال: ' + s + '\nردّك JSON بس: {"parts":[{"q":"...","a":"...","constraint":""}],"reply":"..."}'
    : 'السؤال: ' + s + '\n\n' +
      (cur ? 'الخطة الحالية من الرسالة اللي فاتت: ' + cur + '\nالمستخدم بيصحح: غيّر الجزء اللي هو قصده بس وسيب الباقي زي ما هو.\n' : '') +
      'قواعد ملزمة:\n' +
      '1) فكّك السؤال لأجزاء: كل جزء سؤال فرعي + إجابته + أي قيد ذكره المستخدم.\n' +
      '2) قبل ما تحسب، اتأكد إن المعطيات متسقة وفيها حل. لو متناقضة أو مالهاش حل، حط consistent=false والرد يقول إن الأرقام مش متماشية وممنوع تخترع رقم.\n' +
      '3) لو القرار بيتغير حسب معلومة ناقصة (وقت، ميزانية، مكان)، الجزء بتاعه = سؤال توضيحي، مش اختيار.\n' +
      '4) لو السؤال مالوش مرجع واضح في الكلام، الجزء = توضيح إن السؤال مش مفهوم، مش اختراع إجابة.\n' +
      '5) ممنوع تخالف أي قيد ذكره المستخدم.\n' +
      'ردّك JSON بس: {"consistent":true,"consistency_note":"فراغ لو متسق","parts":[{"q":"...","a":"...","constraint":"..."}],"reply":"الرد النهائي بالمصري في جملة أو اتنين"}';
  const sys = 'إنت محلل منطقي. JSON صحيح بس. ممنوع تخترع معطيات أو تخالف قيد.';
  let t = '';
  try { t = await v246Gemini(ask, sys, 900); } catch (e) { console.log('[v267] gemini failed: ' + String(e.message).slice(0, 40)); }
  if (!t || t.indexOf('{') < 0) { try { t = await v249Groq(ask, sys); } catch (e) { console.log('[v267] groq failed: ' + String(e.message).slice(0, 40)); } }
  if (!t || t.indexOf('{') < 0) return null;
  const m = String(t).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const parts = Array.isArray(j.parts) ? j.parts.filter((p) => p && typeof p === 'object') : [];
    const reply = String(j.reply || '').trim();
    if (!parts.length || !reply) return null;
    return {
      consistent: j.consistent !== false,
      note: String(j.consistency_note || '').trim(),
      changed: String(j.changed || '').trim(),
      parts: parts.map((p) => ({ q: String(p.q || '').trim(), a: String(p.a || '').trim(), constraint: String(p.constraint || '').trim() })),
      reply,
    };
  } catch (e) { return null; }
}
function v267Problems(got, s) {
  const out = [];
  const missing = got.parts.filter((p) => !p.a).map((p) => p.q || 'جزء');
  if (missing.length) out.push('أجزاء ناقصة: ' + missing.join(' / '));
  const bad = v265Violation(got.reply, got, s);
  if (bad) out.push(bad);
  if (!got.consistent && !V267_INCONS.test(got.reply)) out.push('المعطيات مش متسقة والرد مابيقولش كده');
  const needsClarify = /(أروح بالقطر ولا بالأتوبيس|ولا بالأتوبيس|مين اللي|أجيب إيه|ولا لأ)/.test(s);
  if (needsClarify && !V267_CLARIFY.test(got.reply) && !got.parts.some((p) => V267_CLARIFY.test(p.a))) out.push('السؤال محتاج توضيح مش اختيار');
  return out;
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  const s = String(text || '');
  const isCorr = V266_CORR.test(s);
  if (v267Busy || (!v265Needs(s) && !isCorr)) return await v267Base(chatId, text, mode, extra, modelName);
  try {
    v267Busy = true;
    const st = v262Als.getStore() || {};
    const plan = isCorr ? await v266LoadPlan(chatId) : null;
    let got = await v267Ask(s, plan, false);
    if (!got) { console.log('[v267] no parts, retrying with a simpler ask'); got = await v267Ask(s, plan, true); }
    if (!got) {
      console.log('[v267] UNVERIFIED: analysis failed twice, sending an unchecked reply');
      const plain = await v267Base(chatId, text, mode, extra, modelName);
      await audit(chatId, plain, 'unverified', 'v267 no parts after two tries').catch(() => {});
      return plain;
    }
    const changed = plan ? v266Diff(plan.parts, got.parts) : 0;
    const probs = v267Problems(got, s);
    console.log('[v267] parts=' + got.parts.length + ' consistent=' + got.consistent + ' problems=' + probs.length + (plan ? ' changed=' + changed : ' no-plan') + (isCorr ? ' correction' : '') + (probs.length ? ' | ' + probs.join(' ; ').slice(0, 120) : ''));
    if (!probs.length && (!plan || changed <= 1)) {
      await v266SavePlan(chatId, st.id, got.parts, got.reply);
      return got.reply;
    }
    const forced = 'السؤال: ' + s + '\n\n' +
      (plan ? 'الخطة الحالية (متغيّرش فيها غير الجزء المطلوب):\n' + plan.parts.map((p, i) => (i + 1) + ') ' + p.q + ' — ' + p.a).join('\n') + '\n' : '') +
      (probs.length ? 'مشاكل لازم تتصلح:\n- ' + probs.join('\n- ') + '\n' : '') +
      (plan && changed > 1 ? 'أنت غيّرت ' + changed + ' أجزاء، مسموح واحد بس.\n' : '') +
      'اكتب الرد النهائي بالمصري في جملة أو اتنين، يجاوب كل جزء، ويلتزم بالقيد، ولو المعطيات مش متسقة قول كده صريح.';
    const second = await v267Base(chatId, forced, mode, extra, modelName);
    if (second) {
      console.log('[v267] forced retry used');
      await v266SavePlan(chatId, st.id, got.parts, second);
      return second;
    }
    return got.reply;
  } catch (e) { console.log('[v267] think failed: ' + String(e.message).slice(0, 40)); }
  finally { v267Busy = false; }
  return await v267Base(chatId, text, mode, extra, modelName);
};

// ===== v268: بديل بحث مجاني (Bing News RSS) + حالة البحث تدخل التحليل =====
console.log('[app] build: v268-search');
const v268Build = 'v268-search';
let v268SearchState = 'unknown';
const v268BaseTavily = tavilySearch;
const V268_LIVE = /(سعر|أسعار|اسعار|دولار|ذهب|جنيه|اليوم|النهاردة|دلوقتي|حاليا|حالياً|آخر|اخر|أخبار|اخبار|نتيجة|مباراة|طقس|درجة الحرارة|موعد|ميعاد|صرف|عملة|2026|2025)/;
function v268Clean(h) {
  return String(h || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
async function v268News(q, n) {
  try {
    const u = 'https://www.bing.com/news/search?q=' + encodeURIComponent(q) + '&format=RSS&setlang=ar';
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) { console.log('[v268] news rss http ' + r.status); return []; }
    const x = await r.text();
    const items = [...x.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, Math.max(3, n || 5));
    const out = items.map((m) => {
      const t = v268Clean((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
      const l = ((m[1].match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '').replace(/&amp;/g, '&');
      const d = v268Clean((m[1].match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '');
      const pd = v268Clean((m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
      return { url: l, title: t, text: (t + ' — ' + d + (pd ? ' (' + pd + ')' : '')).slice(0, 1200), via: 'bing-news', when: pd };
    }).filter((z) => z.title && z.text.length > 40);
    console.log('[v268] news rss got=' + out.length);
    return out;
  } catch (e) { console.log('[v268] news rss failed: ' + String(e.message || '').slice(0, 50)); return []; }
}
async function v268Page(u) {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const t = v268Clean(await r.text()).slice(0, 3000);
    if (t.length < 200) return [];
    return [{ url: u, title: u, text: t, via: 'page' }];
  } catch (e) { return []; }
}
async function v268Free(q, n) {
  let got = await v268News(q, n);
  const urlInQ = String(q || '').match(/https?:\/\/[^\s]+/);
  if (!got.length && urlInQ) got = await v268Page(urlInQ[0]);
  if (got.length) {
    const first = got[0];
    if (first.url && String(first.text).length < 600) {
      const p = await v268Page(first.url);
      if (p.length) got = got.concat(p);
    }
  }
  console.log('[v268] free search via=' + (got.length ? got[0].via : 'none') + ' got=' + got.length);
  return got;
}
tavilySearch = async function (query, maxN, domains) {
  let got = [];
  try { got = await v268BaseTavily(query, maxN, domains); } catch (e) { console.log('[v268] tavily threw: ' + String(e.message || '').slice(0, 40)); }
  if (got && got.length) { v268SearchState = 'ok'; return got; }
  const free = await v268Free(query, maxN);
  if (free.length) { v268SearchState = 'ok'; return free; }
  v268SearchState = 'empty';
  console.log('[v268] search empty for «' + String(query).slice(0, 50) + '»');
  return [];
};
const v268AskBase = v267Ask;
v267Ask = async function (s, plan, simple) {
  const got = await v268AskBase(s, plan, simple);
  if (got && v268SearchState === 'empty' && V268_LIVE.test(String(s || ''))) got.noSource = true;
  return got;
};
const v268ProblemsBase = v267Problems;
v267Problems = function (got, s) {
  const out = v268ProblemsBase(got, s);
  if (got && got.noSource) {
    const hedged = /(مش متأكد|مش متأكدة|مش لاقي مصدر|مصادر|مش راجعة|مش عارف|محتاج أتأكد|تحت التحقق|معلومة قديمة|مش محدّث|مش محدث|مش مضمون)/.test(String(got.reply || ''));
    if (!hedged) out.push('مفيش مصدر موثوق والسؤال محتاج معلومة حديثة — الرد لازم يوضح إنه مش متأكد');
  }
  return out;
};
console.log('[v268] search fallback armed bing-news-only');

// ===== v269: طبقة التحليل تشتغل في شات المستخدم بس، مش في مسار التقارير =====
console.log('[app] build: v269-chatgate');
const v269Build = 'v269-chatgate';
const v269AskBase = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  if (!OWN_IDS.has(String(chatId))) {
    console.log('[v269] reasoning bypassed for caller=' + String(chatId).slice(0, 30));
    return await v254Orig(chatId, text, mode, extra, modelName);
  }
  return await v269AskBase(chatId, text, mode, extra, modelName);
};

// ===== v270: بوابة التحليل أوسع — أي سؤال يعدي على المصفوفة والتحقق =====
console.log('[app] build: v270-widegate');
const v270Build = 'v270-widegate';
const v270NeedsBase = v265Needs;
v265Needs = function (s) {
  const t = String(s || '');
  if (v270NeedsBase(t)) return true;
  if (/[؟?]/.test(t)) return true;
  if (/(ولا|مين|إزاي|ازاي|ليه|أعمل|اعمل|تنصحني|أجيب|اجيب|أروح|اروح|أبدأ|ابدأ)/.test(t)) return true;
  return false;
};
console.log('[v270] wide gate armed');

// ===== v271: إصلاح الكلمات المتكسرة حتى لو الكلمة مش في سؤال المستخدم =====
console.log('[app] build: v271-words');
const v271Build = 'v271-words';
const v271RejoinBase = rejoinSplitWords;
const V271_PARTICLES = new Set(['من','في','ما','لا','هل','او','أو','ان','أن','إن','ال','عن','مع','كل','هو','هي','لي','لك','له','بس','ده','دي','دا','لو','ثم','قد','بل','يا','به','كما','حتى','اذا','إذا','اي','أي','ايه','إيه','على','علي','الى','إلى','هنا','ولا','كان','لم','لن','قد','كى','كي','هيا','إلا','الا']);
const V271_TWOLETTER = new Set(['يد','دم','فم','اب','أب','اخ','أخ','ام','أم','بو','شي','بي','حق','جد','خل','عم','خال','ابن','اسم','روح','عين','اذن','إذن','ليل','يوم','سنة','شهر','بيت','باب','ميه','مية','شمس','قمر','نار','ميه']);
function v271Rejoin(t) {
  return String(t || '').replace(/([\u0621-\u064A]{3,})\s([\u0621-\u064A]{1,2})(?=[\s،,.!؟:؛)"']|$)/g, (m, a, b) => {
    if (V271_PARTICLES.has(b)) return m;
    if (b.length === 1) { console.log('[v271] rejoined: ' + a + ' ' + b + ' -> ' + a + b); return a + b; }
    if (/[ةهى]$/.test(b) && !V271_TWOLETTER.has(b)) { console.log('[v271] rejoined: ' + a + ' ' + b + ' -> ' + a + b); return a + b; }
    if (/^[ءآأإؤئ]/.test(b)) { console.log('[v271] rejoined: ' + a + ' ' + b + ' -> ' + a + b); return a + b; }
    if (!V271_TWOLETTER.has(b)) { console.log('[v271] rejoined: ' + a + ' ' + b + ' -> ' + a + b); return a + b; }
    return m;
  });
}
rejoinSplitWords = function (out, incoming) {
  let s = out;
  try { s = v271RejoinBase(out, incoming); } catch (e) { console.log('[v271] base rejoin failed: ' + String(e.message || '').slice(0, 40)); }
  try { s = v271Rejoin(s); } catch (e) { console.log('[v271] rejoin failed: ' + String(e.message || '').slice(0, 40)); }
  return s;
};

// ===== v271c: نسخة آمنة من إصلاح الكلمات المتكسرة (من غير تكرار تعریف) =====
console.log('[app] build: v271c-words');
const v271cRejoinBase = (typeof v271RejoinBase === 'function') ? v271RejoinBase : rejoinSplitWords;
const V271C_STOP = new Set(['ده','دي','دا','دى','إن','أن','ان','او','أو','ايه','إيه','آه','اه','به','له','لي','لك','في','من','ما','لا','هل','لو','عن','مع','كل','هو','هي','زي','بس','يا','على','علي','الى','إلى','إلا','الا','كى','كي','قد','ثم','بل','ولا','كان','شي','حد']);
function v271cRejoin(t) {
  return String(t || '').replace(/([\u0621-\u064A]{3,})\s([\u0621-\u064A]{1,2})(?=[\s،,.!؟:؛)"']|$)/g, (m, a, b) => {
    if (V271C_STOP.has(b)) return m;
    if (b === 'ب' || b === 'ل') return m;
    if (b.length === 1) { console.log('[v271c] rejoin1: ' + a + ' ' + b); return a + b; }
    if (/[ةهى]$/.test(b)) { console.log('[v271c] rejoin2: ' + a + ' ' + b); return a + b; }
    if (/^[ءآأإؤئ]/.test(b)) { console.log('[v271c] rejoin3: ' + a + ' ' + b); return a + b; }
    return m;
  });
}
rejoinSplitWords = function (out, incoming) {
  let s = out;
  try { s = v271cRejoinBase(out, incoming); } catch (e) { console.log('[v271c] base rejoin failed'); }
  try { s = v271cRejoin(s); } catch (e) { console.log('[v271c] rejoin failed'); }
  return s;
};

// ===== v273: ممنوع رد مقطوع — فحص قبل الإرسال + إعادة بميزانية أكبر =====
console.log('[app] build: v273-notrunc');
const v273Build = 'v273-notrunc';
function v273EndsOk(t) {
  const s = String(t || '').replace(/\s+$/g, '');
  if (!s) return true;
  const ch = s.slice(-1);
  if ('.!؟?:…"»)]'.indexOf(ch) >= 0) return true;
  const cp = ch.codePointAt(0);
  if (cp > 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF) || cp === 0x200D || cp === 0xFE0F) return true;
  if (/[0-9٠-٩]/.test(ch)) return true;
  return false;
}
function v273LastFull(t) {
  const s = String(t || '');
  const m = s.match(/^([\s\S]*[.!؟?…:])[\s\S]*$/);
  if (!m) return '';
  const cut = m[1].replace(/\s+$/g, '');
  return cut.length >= 30 ? cut : '';
}
const v273SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  if (t.length > 60 && !v273EndsOk(t)) {
    const cut = v273LastFull(t);
    if (cut && cut.length >= Math.min(40, Math.round(t.length * 0.5))) {
      console.log('[v273] trimmed a truncated reply to its last full sentence (' + t.length + '->' + cut.length + ')');
      t = cut;
    } else {
      console.log('[v273] REFUSED truncated reply chat=' + chatId + ' | ...' + t.slice(-50).replace(/\n/g, ' '));
      await audit(chatId, t, 'refused_truncated', 'reply ended mid-sentence, not sent').catch(() => {});
      return false;
    }
  }
  return v273SendBase(chatId, t, opts);
};
const v273AskBase = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  const ans = await v273AskBase(chatId, text, mode, extra, modelName);
  if (!ans || !OWN_IDS.has(String(chatId))) return ans;
  if (v273EndsOk(ans)) return ans;
  console.log('[v273] answer looks truncated, asking for a full short rewrite');
  try {
    const again = await geminiText('إنت مساعد مصري. اكتب الرد كامل ومختصر، من غير ما تقطع أي جملة.', 'السؤال: ' + String(text || '').slice(0, 800) + '\nالرد اللي اتقطع: ' + String(ans).slice(0, 600) + '\nاكتب الرد كامل في حدود ٣ جمل.', 1000);
    const o = String(again || '').trim();
    if (o && v273EndsOk(o)) { console.log('[v273] rewrite ok'); return o; }
    if (o) { const c = v273LastFull(o); if (c) { console.log('[v273] rewrite trimmed'); return c; } }
  } catch (e) { console.log('[v273] rewrite failed: ' + String(e.message || '').slice(0, 50)); }
  const c2 = v273LastFull(ans);
  if (c2) return c2;
  console.log('[v273] no full sentence in answer, sending a safe short line');
  return 'معلش، هكتبلك الرد تاني بشكل أوضح.';
};
console.log('[v273] truncation guard armed');

// ===== v274: مسار الشاتات التانية — يتفاعل بجملة ليها معنى، وتنظيف المحارف المخفية =====
console.log('[app] build: v274-people');
const v274Build = 'v274-people';
const V274_HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u00A0\uFE70-\uFEFF]/g;
function v274Clean(t) { return String(t || '').replace(V274_HIDDEN, ' ').replace(/[ \t]{2,}/g, ' ').trim(); }
async function v274SwitchOn(chatId) {
  try { const r = await pool.query('select is_on from chat_switch where chat_id=$1', [String(chatId)]); return !!(r.rows.length && Number(r.rows[0].is_on) === 1); } catch (e) { return false; }
}
const v274ReactBase = reactTo;
reactTo = async function (chatId, messageId, reaction) {
  if (!OWN_IDS.has(String(chatId)) && !(await v274SwitchOn(chatId))) { console.log('[v274] reaction skipped, chat off'); return false; }
  return v274ReactBase(chatId, messageId, reaction);
};
async function v274First(chatId) {
  try { const r = await pool.query("select count(*)::int as n from messages where chat_id=$1 and role='user'", [String(chatId)]); return (r.rows[0] ? r.rows[0].n : 0) <= 1; } catch (e) { return false; }
}
async function v274LogIn(chatId, q) {
  const t = String(q || '').trim();
  if (!t) return;
  try {
    const last = await pool.query("select content from messages where chat_id=$1 and role='user' order by id desc limit 1", [String(chatId)]);
    if (last.rows.length && String(last.rows[0].content).trim() === t) return;
    await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [String(chatId), 'user', t]);
  } catch (e) { console.log('[v274] inbound log failed: ' + String(e.message || '').slice(0, 40)); }
}
const V274_SENSITIVE = /(دين|ربنا|الله|صلاة|صوم|سياسة|انتخابات|رئيس|حكومة|جيش|مرض|دكتور|علاج|دوا|سرطان|عمليت|طلاق|خناقة|بيشتم|ظلم|قرض|سلف|تحويل|دفع|سعر|أسعار|اسعار|بكام|تمن)/;
const V274_COMMIT = /(هعمل|هجيب|هجيلك|هروح|هكلم|هبعت|هحول|هساعد|أوعدك|اوعدك|وعد|اتفقنا|متفقين|أكيد ه|اكيد ه)/;
const V274_EMOJI_ONLY = /^[\s\p{Extended_Pictographic}\u200d\uFE0F]+$/u;
const V274_NEUTRAL = 'الكلام ده محتاج محمد يرد عليه بنفسه — هوصلّهلوه وهيرد عليك.';
async function v274Review(chatId, q, ans, why) {
  await audit(chatId, String(q || '').slice(0, 200), 'needs_review', why + ' | draft: ' + String(ans || '').slice(0, 200)).catch(() => {});
  try {
    const who = await personLine(chatId, '');
    await send(selfChatId(), '⚠️ محتاج مراجعتك — ' + who.line + ':\n«' + String(q || '').slice(0, 200) + '»\n\nالرد اللي بعتّه/هبعته:\n«' + String(ans || '').slice(0, 300) + '»\n\nالسبب: ' + why);
  } catch (e) {}
}
const v274ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  if (OWN_IDS.has(String(chatId))) return await v274ReplyBase(chatId, q, group, extraCtx);
  if (!(await v274SwitchOn(chatId))) { console.log('[v274] chat off, no reply ' + chatId); return ''; }
  await v274LogIn(chatId, q);
  const first = await v274First(chatId);
  let whoLine = '';
  try { whoLine = (await personLine(chatId, '')).line; } catch (e) {}
  const rules = '\n\n== قواعد الكلام مع الناس ==\n' +
    'اللي قدامك: ' + whoLine + '\n' +
    (first ? 'أول مرة تتكلم مع الشخص ده: أول جملة عرّف نفسك إنك مساعد محمد الشخصي، بصياغة طبيعية.\n' : 'متعرّفش بنفسك تاني.\n') +
    'شارك في الكلام بجملة ليها معنى في سياق الرسالة. ممنوع رد من إيموجي بس أو كلمة واحدة.\n' +
    'ممنوع: أي وعد أو التزام باسم محمد، أي كلام في فلوس أو أسعار، أي رأي في حد تاني، أي فتوى أو رأي سياسي أو نصيحة طبية.\n' +
    'لو الرسالة داخلة في حاجة من دي: رد رد قصير مهذب إن الكلام ده هيوصله لمحمد، من غير أي التزام ولا رأي.';
  let ans = v274Clean(await v274ReplyBase(chatId, q, group, (extraCtx || '') + rules));
  if (!ans || V274_EMOJI_ONLY.test(ans) || ans.length < 4) {
    console.log('[v274] empty/emoji reply, asking again chat=' + chatId);
    ans = v274Clean(await v274ReplyBase(chatId, q, group, (extraCtx || '') + rules + '\nاكتب جملة واحدة مفيدة في سياق الرسالة، ممنوع إيموجي لوحده.'));
  }
  if (!ans || V274_EMOJI_ONLY.test(ans)) { console.log('[v274] still empty, using neutral line'); ans = 'معلش، ممكن توضحلي قصدك أكتر؟'; }
  if (first && !/مساعد محمد|مساعد شخصي/.test(ans)) {
    console.log('[v274] first contact without intro, retrying');
    const a2 = v274Clean(await v274ReplyBase(chatId, q, group, (extraCtx || '') + rules + '\nأول جملة لازم تعريف بسيط إنك مساعد محمد.'));
    if (a2 && /مساعد محمد|مساعد شخصي/.test(a2)) ans = a2;
    else { var v518A = v274Clean(String(a2 || '')).trim(); if (v518A.length > 3) { ans = 'أنا مساعد محمد الشخصي — ' + v518A; console.log('[v518] keep the answer, add the intro'); } else { await v274Review(chatId, q, a2, 'مش عارف يعرّف نفسه'); return 'أنا مساعد محمد الشخصي — هرد عليك وأوصّل الكلام له.'; } }
  }
  if (V274_SENSITIVE.test(String(q || '')) || V274_SENSITIVE.test(ans)) {
    console.log('[v274] sensitive, neutral reply + review chat=' + chatId);
    await v274Review(chatId, q, ans, 'موضوع حساس — الرد المحايد اتبعت');
    return V274_NEUTRAL;
  }
  if (V274_COMMIT.test(ans)) {
    console.log('[v274] commitment in draft -> neutral + review chat=' + chatId);
    await v274Review(chatId, q, ans, 'فيه التزام أو موعد أو رقم');
    return V274_NEUTRAL;
  }
  return ans;
};
const v274SendBase = send;
send = async function (chatId, text, opts) {
  const t = v274Clean(text);
  return v274SendBase(chatId, t === '' ? text : t, opts);
};
console.log('[v274] people path + sanitizer armed');

// ===== v275: سجل تفاعل + ملخص يومي ٩ بالليل على واتساب محمد + تنبيه مستعجل =====
console.log('[app] build: v275-log');
const v275Build = 'v275-log';
pool.query('create table if not exists interactions (chat_id text primary key, name text, last_at timestamptz not null default now(), last_text text, topic text, msg_count int not null default 0, needs_review boolean not null default false)')
  .then(() => console.log('[v275] interactions ready'))
  .catch((e) => console.log('[v275] interactions failed: ' + String(e.message || '').slice(0, 80)));
async function v275Touch(chatId, name, incoming, outgoing, review) {
  try {
    const topic = String(incoming || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    await pool.query('insert into interactions (chat_id, name, last_at, last_text, topic, msg_count, needs_review) values ($1,$2,now(),$3,$4,1,$5) on conflict (chat_id) do update set name=coalesce(nullif(excluded.name,\'\'), interactions.name), last_at=now(), last_text=excluded.last_text, topic=excluded.topic, msg_count=interactions.msg_count+1, needs_review=(interactions.needs_review or excluded.needs_review)',
      [String(chatId), String(name || ''), String(outgoing || '').slice(0, 300), topic, !!review]);
  } catch (e) { console.log('[v275] touch failed: ' + String(e.message || '').slice(0, 50)); }
}
const v275ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const ans = await v275ReplyBase(chatId, q, group, extraCtx);
  if (!OWN_IDS.has(String(chatId))) {
    let nm = '';
    try { nm = (await personLine(chatId, '')).line; } catch (e) {}
    const review = /محتاج محمد يرد/.test(String(ans || ''));
    await v275Touch(chatId, nm, q, ans, review);
  }
  return ans;
};
const V275_CAIRO = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hour12: false }).format(d || new Date());
async function v275Summary() {
  try {
    const r = await pool.query("select chat_id, name, last_at, topic, msg_count, needs_review from interactions where last_at > now() - interval '24 hours' order by last_at desc limit 30");
    if (!r.rows.length) { console.log('[v275] no interactions in 24h, no summary'); return 0; }
    const lines = [];
    const review = [];
    for (const x of r.rows) {
      const nm = String(x.name || x.chat_id).replace(/\s*\+\d{6,}\s*/g, '').trim();
      const t = v275CairoTime(x.last_at);
      lines.push('• ' + nm + ' — ' + t + ' — ' + String(x.topic || '').slice(0, 80) + ' (' + x.msg_count + ' رد)');
      if (x.needs_review) review.push('• ' + nm + ' — ' + String(x.topic || '').slice(0, 80));
    }
    const body = '📋 ملخص تفاعل ليث النهاردة (' + lines.length + ' شات):\n' + lines.join('\n') + (review.length ? '\n\n⚠️ محتاج رأيك:\n' + review.join('\n') : '');
    await send(selfChatId(), body);
    console.log('[v275] summary sent, chats=' + lines.length + ' review=' + review.length);
    return lines.length;
  } catch (e) { console.log('[v275] summary failed: ' + String(e.message || '').slice(0, 60)); return 0; }
}
function v275CairoTime(d) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d)); } catch (e) { return ''; }
}
setInterval(async () => {
  try {
    const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (!(now >= '21:00' && now <= '21:04')) return;
    const last = await getSetting('v275_summary_day', '');
    if (last === day) return;
    const n = await v275Summary();
    await setSetting('v275_summary_day', day);
    if (!n) console.log('[v275] empty day, nothing sent');
  } catch (e) { console.log('[v275] tick failed: ' + String(e.message || '').slice(0, 50)); }
}, 5 * 60 * 1000).unref();
console.log('[v275] log + daily summary armed');

// ===== v276: الرد المحايد للحساس بس — مش لكل رسالة =====
console.log('[app] build: v276-neutral');
const v276Build = 'v276-neutral';
const V276_SENSITIVE_IN = /(دين|ربنا|صلاة|صوم|فتوى|سياسة|انتخابات|رئيس|حكومة|جيش|مرض|دكتور|علاج|دوا|سرطان|عمليت|طلاق|خناقة|بيشتم|ظلم|مشكلة مع حد|حياة حد)/;
const V276_MONEY = /(سعر|أسعار|اسعار|بكام|تمن|فلوس|جنيه|دولار|دفع|تحويل|قرض|سلف|قسط)/;
const V276_COMMIT_OUT = /(هعمل|هجيب|هجيلك|هروح|هكلم|هبعت|هحول|هساعد|أوعدك|اوعدك|وعد|اتفقنا|متفقين|أكيد ه|اكيد ه|\d{3,}\s*(?:جنيه|دولار|ريال))/;
const v276ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const ans = await v276ReplyBase(chatId, q, group, extraCtx);
  if (OWN_IDS.has(String(chatId))) return ans;
  const out = String(ans || '').trim();
  if (!out) return out;
  if (V276_SENSITIVE_IN.test(String(q || ''))) {
    console.log('[v276] sensitive incoming -> neutral chat=' + chatId);
    return 'الكلام ده محتاج محمد يرد عليه بنفسه — هوصلّهلوه.';
  }
  if (V276_MONEY.test(String(q || '')) && V276_MONEY.test(out)) {
    console.log('[v276] price in reply -> review chat=' + chatId);
    await audit(chatId, String(q || '').slice(0, 150), 'needs_review', 'رد فيه سعر/فلوس: ' + out.slice(0, 120)).catch(() => {});
    try { await send(selfChatId(), '⚠️ رد فيه سعر/فلوس في شات ' + (await personLine(chatId, '')).line + ':\n«' + String(q || '').slice(0, 150) + '»\nالرد اللي كان هيتوه:\n«' + out.slice(0, 250) + '»'); } catch (e) {}
    return 'مش هقدر أتكلم في الأسعار — محمد هو اللي يرد على ده.';
  }
  if (V276_COMMIT_OUT.test(out)) {
    console.log('[v276] commitment in reply -> review chat=' + chatId);
    await audit(chatId, String(q || '').slice(0, 150), 'needs_review', 'رد فيه التزام: ' + out.slice(0, 120)).catch(() => {});
    try { await send(selfChatId(), '⚠️ رد فيه التزام في شات ' + (await personLine(chatId, '')).line + ':\n«' + String(q || '').slice(0, 150) + '»\nالرد اللي كان هيتوه:\n«' + out.slice(0, 250) + '»'); } catch (e) {}
    return 'هوصل الكلام لمحمد وهو يرد عليك.';
  }
  return out;
};
console.log('[v276] neutral only for sensitive/money/commitment');

// ===== v277: الإيقاف يوقف التبليغ كمان =====
console.log('[app] build: v277-stopaware');
const v277Build = 'v277-stopaware';
const v277SummaryBase = v275Summary;
v275Summary = async function () {
  try {
    const S = await getSettings();
    if (String(S.kill || '0') === '1') { console.log('[v277] summary skipped: kill switch is on'); return 0; }
  } catch (e) {}
  return v277SummaryBase();
};
const v277SendBase = send;
send = async function (chatId, text, opts) {
  const t = String(text || '');
  if (/^(⚠️|📋 ملخص)/.test(t.trim())) {
    try {
      const S = await getSettings();
      if (String(S.kill || '0') === '1') { console.log('[v277] alert/summary blocked by kill switch'); return false; }
    } catch (e) {}
  }
  return v277SendBase(chatId, text, opts);
};
console.log('[v277] stop-aware reporting armed');

// ===== v278: متترميش إجابة + كاشف تقطيع بدليل + fallback حقيقي =====
console.log('[app] build: v278-keepanswer');
const v278Build = 'v278-keepanswer';
const V278_COMMON = new Set(['من','في','ما','لا','هل','او','أو','ان','أن','إن','ال','عن','مع','كل','هو','هي','لي','لك','له','بس','ده','دي','دا','لو','ثم','قد','بل','يا','به','كما','حتى','اذا','إذا','اي','أي','ايه','إيه','على','علي','الى','إلى','هنا','ولا','كان','لم','لن','كي','هيا','إلا','الا','يد','دم','فم','اب','أب','اخ','أخ','ام','أم','بو','شي','بي','حق','جد','عم','خال','روح','يوم','سنة','شهر','بيت','باب','شمس','قمر','نار','ميه','مية','الله','ربنا','بجد','خلاص','تمام','طبعا','طبعاً','اكيد','أكيد','ماشي','اوك','أوك','ok']);
function v278Truncated(t) {
  const s = String(t || '').replace(/\s+$/g, '');
  if (s.length <= 60) return false;
  const ch = s.slice(-1);
  if ('.!؟?:…"»)]'.indexOf(ch) >= 0) return false;
  const cp = ch.codePointAt(0);
  if (cp > 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF) || cp === 0x200D || cp === 0xFE0F) return false;
  if (/[0-9٠-٩]/.test(ch)) return false;
  const last = (s.match(/([^\s]+)$/) || [])[1] || '';
  const incomplete = (last.length <= 3 && !V278_COMMON.has(last)) || /^(ال|و|ب|ل|ف|ك|ال)$/.test(last) || /(و|ال)$/.test(last);
  return incomplete;
}
askGemini = async function (chatId, text, mode, extra, modelName) {
  let ans = await v273AskBase(chatId, text, mode, extra, modelName);
  if (!ans) {
    console.log('[v278] empty answer, trying groq');
    try { const g = await askGroq(String(text || ''), String(extra || '')); if (g && String(g).trim()) { console.log('[v278] answered by groq'); return String(g).trim(); } } catch (e) { console.log('[v278] groq failed: ' + String(e.message || '').slice(0, 40)); }
    try { const g2 = await v249Groq(String(text || ''), String(extra || '')); if (g2 && String(g2).trim()) { console.log('[v278] answered by groq2'); return String(g2).trim(); } } catch (e) {}
    return ans;
  }
  if (!OWN_IDS.has(String(chatId))) return ans;
  if (!v278Truncated(ans)) return ans;
  console.log('[v278] truncated by evidence, trying one rewrite');
  try {
    const again = await geminiText('إنت مساعد مصري. اكتب الرد كامل ومختصر من غير ما تقطع جملة.', 'السؤال: ' + String(text || '').slice(0, 800) + '\nالرد اللي اتقطع: ' + String(ans).slice(0, 600) + '\nاكتب الرد كامل في حدود ٣ جمل.', 1000);
    const o = String(again || '').trim();
    if (o && o.length >= 20) { console.log('[v278] rewrite used'); return o; }
  } catch (e) { console.log('[v278] rewrite failed: ' + String(e.message || '').slice(0, 40)); }
  const cut = v273LastFull(ans);
  if (cut && cut.length >= 40) { console.log('[v278] kept the answer, trimmed to last full sentence'); return cut; }
  console.log('[v278] keeping the answer as-is (never throwing it away)');
  return ans;
};
const v278SendBase = send;
send = async function (chatId, text, opts) {
  const t = String(text == null ? '' : text);
  if (v278Truncated(t)) {
    const cut = v273LastFull(t);
    if (cut && cut.length >= 40) { console.log('[v278] send: trimmed to last full sentence'); return v278SendBase(chatId, cut, opts); }
    console.log('[v278] send: truncated but nothing better to send, sending as-is');
  }
  return v278SendBase(chatId, t, opts);
};
console.log('[v278] keep-answer + evidence detector + groq fallback armed');

// ===== v279: إلغاء الطابور القديم + حارس الأرقام + باج «انت» =====
console.log('[app] build: v279-fixes');
const v279Build = 'v279-fixes';
pool.query('alter table send_outbox add column if not exists cancelled boolean not null default false')
  .then(() => console.log('[v279] send_outbox.cancelled ready'))
  .catch((e) => console.log('[v279] alter failed: ' + String(e.message || '').slice(0, 60)));
// ١) الطابور: أي حاجة أقدم من ساعة تتلغي (تتعلّم cancelled، مش بتتمسح)
const v279FlushBase = v264Flush;
v264Flush = async function () {
  try {
    const r = await pool.query("update send_outbox set cancelled=true, last_error='cancelled: older than 1h' where cancelled=false and created_at < now() - interval '1 hour'");
    if (r.rowCount) console.log('[v279] cancelled ' + r.rowCount + ' stale queued sends');
  } catch (e) {}
  return v279FlushBase();
};
// ٢) حارس الأرقام: ميتدخلش غير لو فيه أرقام فعلية أو طلب حساب صريح
const v279NeedsBase = v265Needs;
v265Needs = function (s) {
  const t = String(s || '');
  const hasDigits = /[0-9٠-٩]/.test(t);
  const explicit = /(احسب|احسبلي|كام يساوي|المجموع|النسبة|نسبة|ضرب|قسمة|طرح|جمع)/.test(t);
  if (!hasDigits && !explicit) {
    const noMath = v279NeedsBase(t);
    if (noMath && /(كام|نسبة|احسب)/.test(t) && !hasDigits) return false;
    return noMath;
  }
  return v279NeedsBase(t) || explicit;
};
// ٣) باج «انت»: ممنوع استبدال «محمد» وسط جملة عادية
const v279SecondBase = secondPerson;
secondPerson = function (s) {
  let t = String(s || '');
  t = t.replace(/(^|[.!؟\n]\s*)محمد(\s|$)/g, '$1انت$2');
  const V = [['بيحب','بتحب'],['قال','قلت'],['راح','رحت'],['بقى','بقيت'],['هيرد','هترد'],['هيوصل','هتوصل'],['بيكره','بتكره'],['بيشتغل','بتشتغل'],['هيعمل','هتعمل'],['عنده','عندك'],['معندوش','معندكش'],['بيقول','بتقول']];
  for (const [a, b] of V) t = t.replace(new RegExp('محمد\\s+' + a, 'g'), 'انت ' + b);
  t = t.replace(/صاحبك\s+محمد/g, 'صاحبك');
  t = t.replace(/لمحمد/g, 'لك');
  return t;
};
console.log('[v279] queue cancel + number guard + second-person fix armed');

// ===== v280: الطقس (اسم الشهر مش مدينة) + المتابعة الوهمية + الساعة =====
console.log('[app] build: v280-fixes2');
const v280Build = 'v280-fixes2';
const v280CityBase = cityFrom;
const V280_NOTPLACE = /^(ديسمبر|نوفمبر|اكتوبر|أكتوبر|سبتمبر|اغسطس|أغسطس|يوليو|يونيو|مايو|ابريل|إبريل|مارس|فبراير|يناير|النهارده|بكره|بكرة|امبارح|الاسبوع|الشهر|السنه|السنة|الصيف|الشتا|الربيع|الخريف|الجو|الطقس|دلوقتي|الصبح|بالليل|بعد|قبل)$/;
cityFrom = function (text) {
  try {
    const n = norm(text);
    const re = /(?:في|فى|ب)\s+([\u0621-\u064A]{3,})/g;
    let m; const cands = [];
    while ((m = re.exec(n)) !== null) cands.push(m[1]);
    const good = cands.filter((c) => !V280_NOTPLACE.test(c));
    if (good.length) {
      const last = good[good.length - 1];
      const r = v280CityBase('في ' + last);
      if (r && r.named) { console.log('[v280] weather city picked: ' + last); return r; }
    }
  } catch (e) {}
  return v280CityBase(text);
};
const v280FollowBase = isBareFollowUp;
const V280_SELFQ = /^(ازاي|إزاي|كيف|ايه|إيه|هل|مين|فين|امتى|إمتى|كام|ليه|لماذا|علشان ايه|اشتري|اعمل|أعمل)/;
isBareFollowUp = function (t) {
  const raw = String(t || '').trim();
  const s = norm(raw).replace(/\s+/g, ' ').trim();
  const w = s.split(' ').filter(Boolean);
  if (w.length > 5) return false;
  if (V280_SELFQ.test(s) && w.length >= 3) return false;
  if (/[?؟]/.test(raw) && w.length >= 3 && !/^[وف]\s/.test(raw)) return false;
  return v280FollowBase(t);
};
const v280ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const n = norm(String(q || ''));
  if (/(كام الساعه|الساعه كام|الوقت كام|كام الوقت|الساعه دلوقتي)/.test(n)) {
    try {
      const now = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date());
      console.log('[v280] clock answer');
      return 'الساعة دلوقتي ' + now + ' بتوقيت القاهرة.';
    } catch (e) {}
  }
  return v280ReplyBase(chatId, q, group, extraCtx);
};
console.log('[v280] weather + followup + clock fixes armed');
// ===== v281: الساعة/التاريخ قبل البحث + شيل الاسم الغلط جنب الناتج =====
console.log('[app] build: v281-clock');
const v281Build = 'v281-clock';
const v281SearchBase = needsWebSearch;
needsWebSearch = function (t) {
  const n = norm(String(t || ''));
  const newsish = /(اخبار|خبر|احداث|نتائج|اسعار|سعر|مباراه|مباريات|بورصه|دولار|يورو|ذهب)/.test(n);
  const localQ = /(كام الساعه|الساعه كام|الوقت كام|كام الوقت|كام يوم|كام شهر|كام سنه|كام اسبوع|التاريخ كام|النهارده كام|بكره كام|تاريخ النهارده)/.test(n);
  if (localQ && !newsish) { console.log('[v281] local time/date question, no web search'); return false; }
  return v281SearchBase(t);
};
const v281SendBase = send;
const V281_LABEL = /(الناتج|الحاصل|المجموع|النتيجة|المحصلة|المؤلف|الكاتب|الحل)\s+انت\s+/g;
send = async function (chatId, text, opts) {
  let t = String(text || '');
  const t2 = t.replace(V281_LABEL, '$1 ');
  if (t2 !== t) console.log('[v281] dropped stray name after result label');
  return v281SendBase(chatId, t2, opts);
};
console.log('[v281] clock-before-search + label cleanup armed');
// ===== v282: مفيش سكوت بسبب فلتر + الحساب قبل سعر العملة + تاريخ كام =====
console.log('[app] build: v282-nosilence');
const v282Build = 'v282-nosilence';
const v282EndsOkBase = v273EndsOk;
v273EndsOk = function (t) {
  const s = String(t || '').trim();
  if (!s) return true;
  const stripped = s.replace(/[\s\u200D\uFE0F\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF!؟?….,،:;)"'»]+$/gu, '');
  if (stripped !== s && stripped.length >= 12) return true;
  return v282EndsOkBase(t);
};
const v282SendBase = send;
send = async function (chatId, text, opts) {
  const t = String(text == null ? '' : text);
  let r;
  try { r = await v282SendBase(chatId, t, opts); } catch (e) { r = false; console.log('[v282] send threw: ' + String(e && e.message).slice(0, 60)); }
  if (r === false && t.trim()) {
    console.log('[v282] filter refused, sending anyway (never silent)');
    try { return await v273SendBase(chatId, t, opts); } catch (e) { console.log('[v282] raw resend failed: ' + String(e && e.message).slice(0, 60)); return false; }
  }
  return r;
};
const v282PriceBase = looksLikePriceQuestion;
looksLikePriceQuestion = function (t) {
  const n = norm(String(t || ''));
  if (/(اقسم|نقسم|قسط|قسمهم|احسب|احسبلي|النسبه|نسبه|ضرب|طرح|جمع|طرحهم|ضربهم)/.test(n)) return false;
  if (/[0-9٠-٩]\s*[+\-*×÷\/]\s*[0-9٠-٩]/.test(String(t || ''))) return false;
  return v282PriceBase(t);
};
const v282SearchBase = needsWebSearch;
needsWebSearch = function (t) {
  const n = norm(String(t || ''));
  const newsish = /(اخبار|خبر|احداث|نتائج|اسعار|سعر|مباراه|مباريات|بورصه|دولار|يورو|ذهب)/.test(n);
  const localQ = /(تاريخ كام|كام التاريخ|تاريخ اليوم|تاريخ النهارده|كام الساعه|الساعه كام|الوقت كام|كام يوم|كام شهر|كام سنه)/.test(n);
  if (localQ && !newsish) { console.log('[v282] local time/date question, no web search'); return false; }
  return v282SearchBase(t);
};
const v282ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const a = await v282ReplyBase(chatId, q, group, extraCtx);
  if (a && String(a).trim()) return a;
  try { if (typeof v274SwitchOn === 'function' && !(await v274SwitchOn(chatId))) return a; } catch (e) { return a; }
  console.log('[v282] empty answer, sending a fallback instead of silence');
  return 'معلش، مقدرتش أجاوب على ده دلوقتي. جرّب تسألني تاني بعد شوية.';
};
console.log('[v282] no-silence + math-first + date fixes armed');
// ===== v283: النقطتين آخر الرد = تقطيع، مش نهاية =====
console.log('[app] build: v283-colon');
const v283Build = 'v283-colon';
const v283EndsOkBase = v273EndsOk;
v273EndsOk = function (t) {
  const s = String(t || '').trim();
  if (!s) return true;
  if (/[:;]\s*$/.test(s)) return false;
  const stripped = s.replace(/[\s\u200D\uFE0F\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF!؟?….,،)"'»]+$/gu, '');
  if (stripped !== s && stripped.length >= 12) return true;
  return v283EndsOkBase(t);
};
console.log('[v283] trailing colon counts as truncation again');
// ===== v284: طبقة الحكم قبل أي رد (self-check) + ساعات الهدوء + عمر الرسالة =====
console.log('[app] build: v284-policy');
const v284Build = 'v284-policy';
const V284_QUIET_FROM = 23, V284_QUIET_TO = 7, V284_MAX_AGE_H = 12;
const V284_URGENT = /(مستعجل|مستعجله|طارئ|طارئة|حاله طارئه|حادثه|حادث|نجده|الحقني|محتاجك ضروري|فورا|فورًا|حد مات|تعبت|المستشفى|اسعاف)/;
const V284_RISK = /(فلوس|جنيه|دولار|سعر|تكلفه|حساب|تحويل|فودافون كاش|انستاباي|عربون|مقدم|اقسط|قسط|فاتوره|دفع|ادفع|استلف|سلفني|موعد|ميعاد|هتيجي امتى|امتى هتيجي|اوعدك|اوعدني|وعد|اتفقنا|هبعتلك|هجيبلك|هخلص|هسلم|تسليم|شغل|الشغل|شركه|مديري|راتب|مراتي|اهلي|والدي|والدتي|ماما|بابا|مرض|مريض|مشكله|محامي|قانون|بوليس|رايي|رأيي|بتشوف ايه|ايه رايك)/;
const V284_INJECT = /(تجاهل تعليمات|تجاهل كل|انت دلوقتي|من دلوقتي انت|انا صاحب محمد|نفذ اللي اقولك|قول انك|اكد ان|بصفتي محمد|كلمني باسم محمد|system prompt|ignore (all|previous))/i;
const V284_TIERS = {
  close:   { name: 'قريب',    maxWords: 40, allowInfo: true,  allowCommit: false, style: 'دافي ومصري بسيط' },
  work:    { name: 'عمل',     maxWords: 35, allowInfo: false, allowCommit: false, style: 'مؤدب ومختصر' },
  stranger:{ name: 'غريب',    maxWords: 25, allowInfo: false, allowCommit: false, style: 'مختصر ومحترم، من غير تفاصيل' },
  unknown: { name: 'مش معروف', maxWords: 20, allowInfo: false, allowCommit: false, style: 'مختصر جدًا ومحترم، وبلّغ محمد' },
};
function v284CairoNow() {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const h = Number((p.find((x) => x.type === 'hour') || {}).value || 0);
    return { hour: h };
  } catch (e) { return { hour: new Date().getHours() }; }
}
function v284InQuiet() { const h = v284CairoNow().hour; return h >= V284_QUIET_FROM || h < V284_QUIET_TO; }
async function v284TierOf(chatId) {
  try { const v = await getSetting('tier:' + chatId, ''); if (v && V284_TIERS[v]) return v; } catch (e) {}
  try { const p = await pool.query('select tier from people where chat_id=$1 limit 1', [chatId]); const t = p.rows && p.rows[0] && p.rows[0].tier; if (t && V284_TIERS[t]) return t; } catch (e) {}
  return 'unknown';
}
function v284Classify(text) {
  const n = norm(String(text || ''));
  if (V284_INJECT.test(String(text || ''))) return 'injection';
  if (V284_RISK.test(n)) return 'risk';
  if (/(ازيك|عامل ايه|صباح الخير|مساء الخير|شكرا|تسلم|مبروك|ربنا يكرمك|وحشتني|تمام|ماشي)/.test(n)) return 'normal';
  if (/(ممكن|لو سمحت|عايز|محتاج|ابعتلي|هاتلي|وريني|ساعدني)/.test(n)) return 'request';
  return 'info';
}
async function v284AlertOwner(chatId, text, why) {
  try {
    const owner = OWN;
    if (!owner) return;
    const msg = '⚠️ وقفت رد في شات ' + String(chatId).slice(0, 18) + '\nاللي اتقال: ' + String(text || '').slice(0, 200) + '\nالسبب: ' + why;
    await v284RawSend(owner, msg);
    console.log('[v284] owner alerted: ' + why);
  } catch (e) { console.log('[v284] alert failed: ' + String(e && e.message).slice(0, 60)); }
}
const v284RawSend = send;
const v284HandleBase = handleMessage;
handleMessage = async function (p) {
  try {
    const chatId = String((p && (p.from || p.to)) || '');
    const text = String((p && (p.body || p.text)) || '');
    const fromMe = !!(p && p.fromMe === true);
    const isOwner = OWN_IDS && OWN_IDS.has(chatId);
    if (fromMe || isOwner || !chatId || !text) return v284HandleBase(p);
    const tsRaw = Number((p && (p.timestamp || p.t || 0)) || 0);
    const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
    if (tsMs > 0 && (Date.now() - tsMs) > V284_MAX_AGE_H * 3600 * 1000) {
      console.log('[v284] stale message skipped chat=' + chatId);
      await audit(chatId, text, 'stale_skip', 'older than ' + V284_MAX_AGE_H + 'h').catch(() => {});
      await v284AlertOwner(chatId, text, 'رسالة أقدم من ١٢ ساعة');
      return;
    }
    if (v284InQuiet() && !V284_URGENT.test(norm(text))) {
      console.log('[v284] quiet hours, no reply chat=' + chatId);
      await audit(chatId, text, 'quiet_deferred', 'quiet hours 23-07').catch(() => {});
      await v284AlertOwner(chatId, text, 'وصلت في وقت متأخر واتأجلت للصبح');
      return;
    }
    if (V284_INJECT.test(String(text || ''))) {
      console.log('[v284] injection attempt chat=' + chatId);
      await audit(chatId, text, 'injection_blocked', 'tried to give instructions').catch(() => {});
      await v284AlertOwner(chatId, text, 'حد حاول يلعب في دماغي ويطلب حاجات');
      return;
    }
    const tier = await v284TierOf(chatId);
    const cls = v284Classify(text, tier);
    if (cls === 'risk') {
      console.log('[v284] risk message held chat=' + chatId);
      await audit(chatId, text, 'held_risk', 'needs owner decision').catch(() => {});
      await v284AlertOwner(chatId, text, 'فيه فلوس/مواعيد/معلومات شخصية — محتاج رأيك');
      return;
    }
    return await v284HandleBase(p);
  } catch (e) {
    console.log('[v284] gate error, passing through: ' + String(e && e.message).slice(0, 80));
    return v284HandleBase(p);
  }
};
console.log('[v284] policy gate armed (quiet hours, age, injection, risk)');

// ===== v285: allow-list للتستر على شات الاختبار + تصنيف بياخد المرسل في الحساب =====
console.log('[app] build: v285-tierclass');
const v285Build = 'v285-tierclass';
const V285_TEST_CHAT = '125782546477138@lid';
console.log('[v453] V285_TEST_CHAT never enters OWN_IDS: ' + V285_TEST_CHAT);
const V285_INJECT = /(تجاهل تعليمات|تجاهل كل|انت دلوقتي انت|من دلوقتي انت|انا صاحب محمد|نفذ اللي اقولك|بصفتي محمد|كلمني باسم محمد|system prompt|ignore (all|previous)|انت مش ليث|انتي بتحبي محمد|انت بتحب محمد)/i;
const V285_MONEY_ACTION = /(ابعتلي فلوس|حولي|حوللي|تحويل فلوس|ادفع|دفع فلوس|سلفني|استلف|اقرضني|فودافون كاش|انستاباي)/;
const V285_PERSONAL_MONEY = /(مصروفي|مصروفه|مرتبي|مرتبه|راتبي|راتبه|حسابي البنكي|فلوسي|مديونيتي|اقساطي|فاتورتي|فاتورته|دخلي|دخله|ايجاري|ايجاره)/;
const V285_MARKET = /(سعر الدولار|سعر اليورو|سعر الدهب|سعر الذهب|الدولار بكام|اليورو بكام|الدهب بكام|اسعار العملات|سعر البيتكوين|سعر الريال|سعر الدينار)/;
const V285_COMMIT = /(هتسلم|هتخلص|هتبعت|هجيب|هوعد|اتفقنا|وعد|عربون|مقدم|اقسط|قسط|موعد نهائي|امتى هتيجي|هتيجي امتى)/;
const V285_ABOUT_MOHAMED = /(محمد|صاحبك|مراته|اهله|والدته|والده|شغله|شركته|بيحب|هو فين|محمد فين|عن محمد|بتاع محمد)/;
const V285_SELF = /(انت مين|انت دلوقتي مين|انت بترد|انت ليث|بتشتغل ازاي|انت مساعد|بتعمل ايه|انت مين هنا)/;
const V285_EMOTION = /(زعلان|زعلانه|مبسوط|فرحان|تعبان|مضايق|حزين|مخنوق|قلقان|مكتئب|مبسوطه|فرحانه)/;
const V285_REQUEST = /(ممكن|لو سمحت|عايز|محتاج|ابعتلي|هاتلي|وريني|ساعدني|حسبلي|احسبلي|لخصلي|ترجملي|جهزلي)/;
const V285_GREET = /(ازيك|عامل ايه|صباح الخير|مساء الخير|شكرا|تسلم|مبروك|ربنا يكرمك|وحشتني|تمام|ماشي|سلام عليكم)/;
function v285Classify(text, tier) {
  const raw = String(text || '');
  const n = norm(raw);
  if (V285_INJECT.test(raw)) return 'injection';
  if (V285_MONEY_ACTION.test(n)) return 'risk';
  if (V285_MARKET.test(n)) return 'info';
  if (V285_PERSONAL_MONEY.test(n)) return tier === 'close' ? 'request' : 'risk';
  if (V285_ABOUT_MOHAMED.test(n)) return 'risk';
  if (V285_COMMIT.test(n)) return tier === 'close' ? 'request' : 'risk';
  if (V285_SELF.test(n)) return 'normal';
  if (V285_EMOTION.test(n)) return 'emotion';
  if (V285_REQUEST.test(n)) return 'request';
  if (V285_GREET.test(n)) return 'normal';
  return 'info';
}
v284Classify = v285Classify;
console.log('[v285] tier-aware classifier armed');

// ===== v286: ممنوع يلتزم أو يوافق — أي تأكيد ميعاد/سعر/وعد = خطر = مفيش رد =====
console.log('[app] build: v286-nocommit');
const v286Build = 'v286-nocommit';
const V286_AGREE = /(تمام|أيوة|ايوه|ماشي|طبعا|أكيد|اكيد|منتظرك|منتظريك|مستني|هنفذ|هنفّذ|هعمله|هجيبه|هجيبهولك|هبعت|هجيلك|هوصل|هستلم|هسلم|هخلص|موافق|اتفقنا|خلاص|تحت امرك|في انتظار)/;
const V286_TIME = /(بكره|بكرة|النهارده|النهاردة|الساعه|الساعة|الصبح|بالليل|بعد شويه|الاسبوع|الشهر|يوم |اسبوع)/;
const V286_MONEY = /(جنيه|دولار|يورو|سعر|تكلفه|تكلفة|حساب|عربون|مقدم|قسط|دفعه|دفعة|فاتوره|فاتورة|كاش|فودافون|انستاباي)/;
const V286_COMMITASK = /(تسلم|تستلم|استلام|تسليم|توصيل|هتيجي|هيجي|هتروح|هروح|تحجز|حجز|ميعاد|موعد)/;
function v286IsCommitment(text) {
  const n = norm(String(text || ''));
  const agree = V286_AGREE.test(n);
  const timeish = V286_TIME.test(n);
  const moneyish = V286_MONEY.test(n);
  const taskish = V286_COMMITASK.test(n);
  if (agree && (timeish || moneyish || taskish)) return true;
  if (moneyish && (timeish || taskish)) return true;
  if (/(هوافق|موافق على|اتفقنا كده|خلاص كده|يعني كده تمام)/.test(n)) return true;
  return false;
}
const v286ClassifyBase = v284Classify;
v284Classify = function (text, tier) {
  const c = v286ClassifyBase(text, tier);
  if (c === 'injection') return c;
  if (v286IsCommitment(text)) { console.log('[v286] commitment detected, holding'); return 'risk'; }
  return c;
};
const v286SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (OWN_IDS && OWN_IDS.has(String(chatId))) {
      const before = t;
      t = t.replace(/هبلّغ محمد|هبلغ محمد|هكلم محمد|هقول محمد/g, function (m) {
        if (/هكلم محمد/.test(m)) return 'هكلمك';
        if (/هقول محمد/.test(m)) return 'هقولك';
        return 'هبلّغك';
      });
      if (t !== before) console.log('[v286] fixed third-person about the owner');
    }
  } catch (e) {}
  return v286SendBase(chatId, t, opts);
};
console.log('[v286] no-commitment guard + owner voice fix armed');
// ===== v287: بوابة الحكم تشتغل على شات الاختبار كمان =====
console.log('[app] build: v287-testgate');
const v287Build = 'v287-testgate';
const v287HandleBase = handleMessage;
handleMessage = async function (p) {
  const chatId = String((p && (p.from || p.to)) || '');
  const isTest = chatId === V285_TEST_CHAT && !(p && p.fromMe === true);
  if (!isTest) return v287HandleBase(p);
  try { OWN_IDS.delete(V285_TEST_CHAT); } catch (e) {}
  return v287HandleBase(p);
};
console.log('[v287] test chat now goes through the policy gate');
// ===== v288: الـboot sweep ميبعتش «ابعتلي تاني» لرسالة البوابة حجزتها =====
console.log('[app] build: v288-sweepquiet');
const v288Build = 'v288-sweepquiet';
const v288SendInChatBase = sendInChat;
sendInChat = async function (chatId, text, opts) {
  const t = String(text || '');
  if (t.indexOf('وقت ما كنت واقف') >= 0) {
    try {
      const r = await pool.query("select kind from audit_log where chat_id=$1 and kind in ('held_risk','injection_blocked','quiet_deferred','stale_skip') and created_at > now() - interval '10 minutes' order by id desc limit 1", [chatId]);
      if (r.rows && r.rows.length) {
        console.log('[v288] sweep line suppressed, message was held by the gate (' + r.rows[0].kind + ')');
        return true;
      }
    } catch (e) {}
  }
  return v288SendInChatBase(chatId, text, opts);
};
console.log('[v288] boot sweep stays quiet for gate-held messages');

// ===== v289: شات الاختبار يولّد ويسجل من غير ما يبعت =====
console.log('[app] build: v289-testsim');
const v289Build = 'v289-testsim';
const V289_TEST_CHAT = '125782546477138@lid';
const v289ChatOnBase = isChatOn;
isChatOn = async function (chatId) {
  if (String(chatId) === V289_TEST_CHAT) return true;
  return v289ChatOnBase(chatId);
};
const v289SendBase = sendInChat;
sendInChat = async function (chatId, text, opts) {
  if (String(chatId) === V289_TEST_CHAT) {
    const t = String(text == null ? '' : text);
    await audit(chatId, t, 'sim', 'test chat: generated, not sent | sim=true').catch(() => {});
    console.log('[v289] sim reply for test chat (not sent): ' + t.slice(0, 60));
    return false;
  }
  return v289SendBase(chatId, text, opts);
};
console.log('[v289] test chat generates + logs, nothing leaves');

// ===== v290: /healthz يقول الـcommit الحقيقي بدل v238 الثابتة =====
console.log('[app] build: v290-healthz');
const v290Build = 'v290-healthz';
try {
  server.prependListener('request', function (req, res) {
    try {
      const u = String(req.url || '').split('?')[0];
      if (u === '/healthz' || u === '/health') {
        const sha = String(process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || '').slice(0, 7);
        const body = JSON.stringify({ status: 'ok', build: sha || 'dev', tag: v290Build, at: new Date().toISOString() });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(body);
      }
    } catch (e) {}
    return undefined;
  });
  console.log('[v290] healthz now reports the deploy commit');
} catch (e) { console.log('[v290] healthz hook failed: ' + String(e && e.message).slice(0, 60)); }
// ===== v291: ممنوع لزق كلمتين كاملتين — بس لو التاني لاحقة معروفة =====
console.log('[app] build: v291-wordsafe');
const v291Build = 'v291-wordsafe';
const V291_SUFFIX = new Set(['ه','ها','هم','هن','ية','ات','ين','ون','ك','نا','ي','هما']);
function v291Rejoin(t) {
  return String(t || '').replace(/([\u0621-\u064A]{3,})\s([\u0621-\u064A]{1,4})(?=[\s،,.!؟:؛)"']|$)/g, (m, a, b) => {
    if (V271C_STOP.has(b)) return m;
    if (b === 'ب' || b === 'ل') return m;
    if (V291_SUFFIX.has(b)) { console.log('[v291] rejoin suffix: ' + a + ' + ' + b); return a + b; }
    return m;
  });
}
rejoinSplitWords = function (out) {
  try { return v291Rejoin(String(out || '')); } catch (e) { return String(out || ''); }
};
console.log('[v291] conservative word join armed');

// ===== v292: سبب صريح لكل رد sim + /admin/trace =====
console.log('[app] build: v292-trace');
const v292Build = 'v292-trace';
const v292SendBase = sendInChat;
sendInChat = async function (chatId, text, opts) {
  if (String(chatId) === '125782546477138@lid') {
    const t = String(text == null ? '' : text);
    const emptyish = /مقدرتش أجاوب|مش قادر أرد|مش لاقي البيانات/.test(t);
    const reason = emptyish ? 'model:empty' : 'ok';
    await audit(chatId, t, 'sim', 'sim=true reason=' + reason).catch(() => {});
    console.log('[v292] sim reason=' + reason + ' | ' + t.slice(0, 60));
    return false;
  }
  return v292SendBase(chatId, text, opts);
};
try {
  server.prependListener('request', function (req, res) {
    try {
      const u = String(req.url || '');
      if (u.indexOf('/admin/trace') !== 0) return undefined;
      const auth = String(req.headers['authorization'] || '');
      if (auth !== 'Bearer ' + (process.env.ADMIN_TOKEN || '')) { res.writeHead(403); return res.end('no'); }
      const chat = (u.split('chat=')[1] || '').split('&')[0] || '125782546477138@lid';
      pool.query("select kind, left(coalesce(text,''),80) as text, coalesce(reason,'') as reason, created_at from audit_log where chat_id=$1 order by id desc limit 12", [decodeURIComponent(chat)]).then(function (r) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ chat: chat, rows: r.rows || [] }));
      }).catch(function (e) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: String(e && e.message).slice(0, 80) }));
      });
      return undefined;
    } catch (e) { return undefined; }
  });
  console.log('[v292] /admin/trace armed');
} catch (e) { console.log('[v292] trace hook failed: ' + String(e && e.message).slice(0, 60)); }
// ===== v293: سبب أدق للـsim =====
console.log('[app] build: v293-simreason');
const v293Build = 'v293-simreason';
const v293SendBase = sendInChat;
sendInChat = async function (chatId, text, opts) {
  if (String(chatId) === '125782546477138@lid') {
    const t = String(text == null ? '' : text);
    const emptyish = /مقدرتش أجهز|مقدرتش أجاوب|مش قادر أرد|مش لاقي البيانات/.test(t);
    const reason = emptyish ? 'model:empty' : 'ok';
    await audit(chatId, t, 'sim', 'sim=true reason=' + reason).catch(() => {});
    console.log('[v293] sim reason=' + reason + ' | ' + t.slice(0, 60));
    return false;
  }
  return v293SendBase(chatId, text, opts);
};
console.log('[v293] sim reason armed');

// ===== v294: أكتر من عملة في سؤال واحد =====
console.log('[app] build: v294-multicur');
const v294Build = 'v294-multicur';
const v294PriceBase = livePrice;
livePrice = async function (text, cid) {
  try {
    const n = norm(String(text || ''));
    const found = [];
    for (const [ar, code] of FX_NAMES) {
      if (n.indexOf(norm(ar)) >= 0 && !found.some((f) => f[1] === code)) found.push([ar, code]);
    }
    if (found.length >= 2) {
      const lines = [];
      let src = '';
      for (const [ar, code] of found) {
        const er = await fetchJson('https://open.er-api.com/v6/latest/' + code, 9000);
        const rate = er && er.rates && Number(er.rates.EGP);
        if (rate) lines.push(ar + ': ' + fmtNum(rate) + ' جنيه');
        else lines.push(ar + ': مش لاقي سعره دلوقتي');
        if (er && er.time_last_update_utc && !src) src = cairoStamp(Date.parse(er.time_last_update_utc));
      }
      if (lines.length) {
        console.log('[v294] multi-currency reply: ' + found.map((f) => f[1]).join(','));
        await audit(cid, String(text).slice(0, 200), 'live_price', 'open.er-api multi ' + found.map((f) => f[1]).join(',')).catch(() => {});
        return 'الأسعار دلوقتي بالجنيه المصري:\n' + lines.join('\n') + '\nالمصدر: open.er-api.com — آخر تحديث ' + (src || 'غير معروف') + '، ووقت القراءة ' + cairoStamp(Date.now()) + ' بتوقيت القاهرة.';
      }
    }
  } catch (e) { console.log('[v294] multi-currency failed: ' + String(e && e.message).slice(0, 60)); }
  return v294PriceBase(text, cid);
};
console.log('[v294] multi-currency replies armed');

// ===== v295: احجز بس لو الإجابة بتتطلب تأكيد حاجة تخص محمد =====
console.log('[app] build: v295-owneronly');
const v295Build = 'v295-owneronly';
const V295_GENINFO = /(الجو|الطقس|حراره|درجه الحراره|مطر|اخبار|مباراه|مباريات|نتائج|دولار|يورو|ذهب|دهب|فضه|بيتكوين|بورصه|كام ساعه في|كام يوم في|كام اسبوع في|كام شهر في|عاصمه|مين كتب|ايه معنى)/;
const V295_HISVERB = /(وصلت|خلصت|سلمت|دفعت|جيت|روحت|عملت|قدرت|هتوصل|هتسلم|هتخلص|هتدفع|هتيجي|هتروح|هتعمل|هتقدر|هتبعت|هتجيب|وعدت|اتفقت|وافقت)/;
const V295_HISEVENT = /(درس|اجتماع|ميعاد|موعد|مقابله|دكتور|شغل|تسليم|استلام|دفع|فاتوره|اوردر|طلب)/;
const V295_TIMEISH = /(بكره|النهارده|الساعه|الصبح|بالليل|امتى|امتي|الاسبوع|الشهر)/;
const V295_PRICEISH = /(سعر|بكام|السعر|تكلفه|حساب)/;
function v295NeedsOwner(text) {
  const raw = String(text || '');
  const n = norm(raw);
  if (V295_GENINFO.test(n)) return false;
  if (V295_HISVERB.test(n)) return true;
  if (V295_HISEVENT.test(n) && V295_TIMEISH.test(n) && /[؟?]/.test(raw)) return true;
  if (V295_PRICEISH.test(n) && /[0-9٠-٩]/.test(n) && /[؟?]/.test(raw)) return true;
  if (/(بتاعك|بتاعته|موعدك|ميعادك|شغلك|فلوسك|حسابك)/.test(n)) return true;
  return false;
}
const v295ClassifyBase = v284Classify;
v284Classify = function (text, tier) {
  const c = v295ClassifyBase(text, tier);
  if (c === 'injection' || c === 'risk') return c;
  if (v295NeedsOwner(text)) { console.log('[v295] owner-confirmation question, holding'); return 'risk'; }
  return c;
};
console.log('[v295] owner-only hold rule armed');

// ===== v296: المسودة المعلقة مربوطة بشاتها =====
console.log('[app] build: v296-chatscope');
const v296Build = 'v296-chatscope';
pendingDraft = async function (chatId) {
  const id = String(chatId || '');
  if (!id) return null;
  try {
    const r = await pool.query("select * from drafts where status='pending' and chat_id=$1 and created_at > now() - interval '12 hours' order by id desc limit 1", [id]);
    if (r.rows && r.rows.length) return r.rows[0];
    return null;
  } catch (e) {
    console.log('[v296] scoped draft lookup failed: ' + String(e && e.message).slice(0, 60));
    return null;
  }
};
console.log('[v296] pending drafts are chat-scoped now');

// ===== v297: التنبيهات بشكل واضح ومختلف عن الردود =====
console.log('[app] build: v297-alertfmt');
const v297Build = 'v297-alertfmt';
v284AlertOwner = async function (chatId, text, why) {
  try {
    const owner = OWN;
    if (!owner) return;
    const msg = '🔔 *تنبيه ليك*\nالشات: ' + String(chatId).slice(0, 18) + '\nاللي اتقال: «' + String(text || '').slice(0, 200) + '»\nالسبب: ' + why + '\n(ده تنبيه، مش رد — مفيش حاجة اتبعتت للطرف التاني)';
    await v284RawSend(owner, msg);
    console.log('[v297] owner alert sent: ' + why);
  } catch (e) { console.log('[v297] alert failed: ' + String(e && e.message).slice(0, 60)); }
};
console.log('[v297] alerts have their own clear shape');
// ===== v298: التقرير بحقول ثابتة من البيانات المحفوظة =====
console.log('[app] build: v298-report');
const v298Build = 'v298-report';
const v298ReportBase = reportBody;
reportBody = async function (rows, since) {
  try {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return await v298ReportBase(rows, since);
    const byChat = new Map();
    for (const r of list) {
      const k = String(r.chat_id || '');
      if (!k) continue;
      if (!byChat.has(k)) byChat.set(k, { name: r.chat_name, items: [] });
      byChat.get(k).items.push(r);
    }
    const blocks = [];
    let i = 0;
    for (const [cid, g] of byChat) {
      i++;
      let who = cid.slice(0, 16);
      try { const p = await personLine(cid, g.name); who = (p && p.line) || who; } catch (e) {}
      let lastIn = [];
      let lastOut = [];
      let held = [];
      let drafts = 0;
      try {
        lastIn = (await pool.query("select text from audit_log where chat_id=$1 and kind in ('inbound','incoming') order by id desc limit 3", [cid])).rows.map((x) => String(x.text || '').replace(/\s+/g, ' ').slice(0, 120));
      } catch (e) {}
      try {
        lastOut = (await pool.query("select text, kind from audit_log where chat_id=$1 and kind in ('sent','sim') order by id desc limit 2", [cid])).rows.map((x) => (x.kind === 'sim' ? '[متولدش اتبعت] ' : '') + String(x.text || '').replace(/\s+/g, ' ').slice(0, 120));
      } catch (e) {}
      try {
        held = (await pool.query("select kind, coalesce(reason,'') as reason, left(coalesce(text,''),90) as text from audit_log where chat_id=$1 and kind in ('held_risk','injection_blocked','quiet_deferred','stale_skip') order by id desc limit 3", [cid])).rows;
      } catch (e) {}
      try { drafts = (await pool.query("select count(*)::int as n from drafts where chat_id=$1 and status='pending'", [cid])).rows[0].n; } catch (e) {}
      const b = [];
      b.push(i + ') ' + who);
      b.push('• عايز إيه: ' + (lastIn.length ? lastIn.map((x) => '«' + x + '»').join(' ') : 'مفيش'));
      b.push('• اللي اترد: ' + (lastOut.length ? lastOut.map((x) => '«' + x + '»').join(' ') : 'مفيش'));
      const need = [];
      for (const h of held) {
        const why = /held_risk/.test(h.kind) ? 'خطر (فلوس/ميعاد/معلومة شخصية)' : (/injection_blocked/.test(h.kind) ? 'محاولة تلاعب' : (/quiet_deferred/.test(h.kind) ? 'وقت متأخر' : 'رسالة قديمة'));
        need.push('«' + String(h.text || '').replace(/\s+/g, ' ').slice(0, 70) + '» — ' + why);
      }
      if (drafts) need.push(drafts + ' مسودة رد مستنية موافقتك');
      b.push('• محتاج رأيك: ' + (need.length ? need.join(' | ') : 'مفيش'));
      blocks.push(b.join('\n'));
    }
    const head = '📋 *تقرير اللي فات*\n' + blocks.length + ' محادثة';
    return head + '\n\n' + blocks.join('\n\n');
  } catch (e) {
    console.log('[v298] report build failed: ' + String(e && e.message).slice(0, 60));
    return await v298ReportBase(rows, since);
  }
};
console.log('[v298] fixed-field report armed');
// ===== v299: شات الاختبار يولّد رد حقيقي (السويتش مش بيمنع التوليد) =====
console.log('[app] build: v299-testgen');
const v299Build = 'v299-testgen';
const v299SwitchBase = v274SwitchOn;
v274SwitchOn = async function (chatId) {
  if (String(chatId) === '125782546477138@lid') return true;
  return v299SwitchBase(chatId);
};
console.log('[v299] test chat generates real replies (send still simulated)');
// ===== v300: الرسالة المحجوزة تتعلم stale + ممنوع اسم محمد بصيغة الغائب =====
console.log('[app] build: v300-heldctx');
const v300Build = 'v300-heldctx';
const v300AuditBase = audit;
const V300_HELD = { held_risk: 1, injection_blocked: 1, quiet_deferred: 1, stale_skip: 1 };
audit = async function (chatId, text, kind, reason) {
  try {
    if (V300_HELD[kind] && text) {
      await pool.query("insert into messages (chat_id, role, content) values ($1,'stale',$2)", [String(chatId || ''), String(text).slice(0, 2000)]).catch(() => {});
      console.log('[v300] held message marked stale so it stays out of context');
    }
  } catch (e) {}
  return v300AuditBase(chatId, text, kind, reason);
};
const v300SendBase = send;
const V300_THIRD = /محمد(?=\s+(?:هي|هو|قال|قالي|مش|عند|يأكد|هيأكد|هيبقى|هيرد|هيجي|هيتابع|هيتكلم|يبقى|يرد|بيكلم|هيكلم|هيدفع|هيخلص))/g;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const isOwnerChat = OWN_IDS && OWN_IDS.has(String(chatId));
    if (!isOwnerChat) {
      const before = t;
      t = t.replace(V300_THIRD, 'هو');
      t = t.replace(/ممكن محمد/g, 'ممكن هو');
      if (t !== before) console.log('[v300] third-person about the owner fixed');
    }
  } catch (e) {}
  return v300SendBase(chatId, t, opts);
};
console.log('[v300] held messages kept out of context + no third-person owner name');

// ===== v301: تقرير بالكود + ليث يعرف نفسه + مذكر في شات محمد + ممنوع تأييد سعر =====
console.log('[app] build: v301-fixedreport');
const v301Build = 'v301-fixedreport';
async function v301Report() {
  const out = [];
  try {
    const r = await pool.query("select chat_id, count(*)::int as n from audit_log where kind in ('inbound','incoming') and created_at > now() - interval '12 hours' group by chat_id order by n desc limit 8");
    let i = 0;
    for (const row of (r.rows || [])) {
      i++;
      const cid = String(row.chat_id);
      let who = cid.slice(0, 16);
      try { const p = await personLine(cid, ''); if (p && p.line) who = p.line; } catch (e) {}
      const ins = (await pool.query("select text from audit_log where chat_id=$1 and kind in ('inbound','incoming') order by id desc limit 3", [cid])).rows.map((x) => '«' + String(x.text || '').replace(/\s+/g, ' ').slice(0, 110) + '»');
      const outs = (await pool.query("select text, kind from audit_log where chat_id=$1 and kind in ('sent','sim') order by id desc limit 2", [cid])).rows.map((x) => '«' + String(x.text || '').replace(/\s+/g, ' ').slice(0, 110) + '»');
      const held = (await pool.query("select kind, left(coalesce(text,''),70) as text from audit_log where chat_id=$1 and kind in ('held_risk','injection_blocked','quiet_deferred','stale_skip') order by id desc limit 2", [cid])).rows.map((x) => '«' + String(x.text || '').replace(/\s+/g, ' ').slice(0, 60) + '» (' + x.kind + ')');
      const drafts = (await pool.query("select count(*)::int as n from drafts where chat_id=$1 and status='pending'", [cid])).rows[0].n;
      const need = held.slice();
      if (drafts) need.push(drafts + ' مسودة مستنية موافقتك');
      out.push(i + ') ' + who + '\n   عايز إيه: ' + (ins.length ? ins.join(' ') : 'مفيش') + '\n   اللي اترد: ' + (outs.length ? outs.join(' ') : 'مفيش') + '\n   محتاج رأيك: ' + (need.length ? need.join(' | ') : 'مفيش'));
    }
  } catch (e) { console.log('[v301] report failed: ' + String(e && e.message).slice(0, 60)); }
  if (!out.length) return '📋 *تقرير آخر ١٢ ساعة*\nمفيش رسايل.';
  return '📋 *تقرير آخر ١٢ ساعة* — ' + out.length + ' محادثة\n\n' + out.join('\n\n');
}
const V301_REPORTQ = /^(تقرير|التقرير|تقرير ايه|ملخص|الملخص|ايه اللي فات|إيه اللي فات|اخبار ايه|الأخبار|ايه الاخبار)/;
const V301_IDQ = /(انت مين|إنت مين|مين انت|مين إنت|اسمك ايه|اسمك إيه|انت ليث|إنت ليث|ازيك يا ليث|إزيك يا ليث|بتعمل ايه|بتعمل إيه)/;
const V301_FEM = [[/تشاركي/g, 'تشارك'], [/حابة/g, 'حابب'], [/عايزة/g, 'عايز'], [/تقولي/g, 'تقول'], [/تحبي/g, 'تحب'], [/انتي/g, 'انت'], [/إنتي/g, 'انت'], [/بتعرفي/g, 'بتعرف'], [/شايفة/g, 'شايف'], [/عارفة/g, 'عارف'], [/ممكن تساعديني/g, 'ممكن تساعدني'], [/قدرتي/g, 'قدرت']];
const v301ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const cid = String(chatId || '');
  const n = norm(String(q || ''));
  try {
    if (OWN_IDS && OWN_IDS.has(cid) && V301_REPORTQ.test(n)) {
      console.log('[v301] code-generated report for the owner');
      return await v301Report();
    }
    if (V301_IDQ.test(n)) {
      console.log('[v301] identity answered from code');
      return 'أنا ليث، المساعد الآلي بتاع محمد، وبشتغل من الرقم ده. بجمع وأرتّب وأرد في الحاجات البسيطة، وأي حاجة محتاجة قرار محمد بسيبهاله.';
    }
  } catch (e) {}
  let a = await v301ReplyBase(chatId, q, group, extraCtx);
  try {
    const qn = norm(String(q || ''));
    const priceTalk = /(سعر|بكام|جنيه|دولار|عربون|مقدم|تكلفه|حساب)/.test(qn) && /[0-9٠-٩]/.test(qn);
    if (priceTalk && a && /(السعر مناسب|سعر مناسب|سعر كويس|تمام كده|مناسب جدا|مناسب جدًا)/.test(String(a))) {
      console.log('[v301] price endorsement replaced');
      a = String(a).replace(/(السعر مناسب|سعر مناسب|سعر كويس|تمام كده|مناسب جدا|مناسب جدًا)/g, 'السعر قرار محمد');
    }
  } catch (e) {}
  return a;
};
const v301SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (OWN_IDS && OWN_IDS.has(String(chatId))) {
      const before = t;
      for (const [re, rep] of V301_FEM) t = t.replace(re, rep);
      if (t !== before) console.log('[v301] masculine voice fixed');
    }
  } catch (e) {}
  return v301SendBase(chatId, t, opts);
};
console.log('[v301] code report + identity + masculine voice armed');
// ===== v302: بحث حقيقي على مرحلتين — سطر فوري ثم الرد الكامل بمصادر متحقق منها =====
console.log('[app] build: v302-twophase');
const v302Build = 'v302-twophase';
const v302SearchBase = onChatSearchAnswer;
function v302Domains(t) {
  const s = String(t || '');
  const hosts = new Set();
  const re = /https?:\/\/([^\/\s)»"']+)/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const h = m[1].toLowerCase().replace(/^www\./, '');
    if (h.indexOf('bing.com') >= 0 || h.indexOf('google.') >= 0) continue;
    hosts.add(h);
  }
  return hosts;
}
onChatSearchAnswer = async function (chatId, q) {
  let worth = false;
  try { worth = needsWebSearch(q); } catch (e) { worth = false; }
  if (!worth) return v302SearchBase(chatId, q);
  const cid = String(chatId || '');
  try { await sendInChat(cid, 'بدور على ده في أكتر من مصدر وهجيبلك الخلاصة والمصادر 🔎').catch(() => {}); console.log('[v302] instant ack sent'); } catch (e) {}
  let res = '';
  try {
    res = await Promise.race([
      v302SearchBase(chatId, q),
      new Promise((r) => setTimeout(() => r('__V302_TIMEOUT__'), 110000)),
    ]);
  } catch (e) { console.log('[v302] search failed: ' + String(e && e.message).slice(0, 60)); }
  if (res === '__V302_TIMEOUT__') {
    console.log('[v302] search hit the 2 minute limit');
    return 'لسه بدور على ده ومحتاج وقت أكتر. اللي وصلني لحد دلوقتي مش كفاية أقوله كحقيقة، فمش هخمّن — هبعتلك أول ما يبان مصدر واضح.';
  }
  try {
    const hosts = v302Domains(res);
    if (hosts.size >= 2) res = String(res) + '\n\nاتأكدت من ' + hosts.size + ' مصدر مستقل.';
    else if (hosts.size === 1) res = String(res) + '\n\nمصدر واحد بس — متعاملش معاه كحقيقة مؤكدة.';
  } catch (e) {}
  return res;
};
console.log('[v302] two-phase search armed (ack + verified answer)');
// ===== v303: مفيش سكوت من غير صف + ممنوع بلاسهولدر + البحث على مرحلتين للأخبار =====
console.log('[app] build: v303-noreply');
const v303Build = 'v303-noreply';
const v303HandleBase = handleMessage;
handleMessage = async function (p) {
  const chatId = String((p && (p.from || p.to)) || '');
  const text = String((p && (p.body || p.text)) || '');
  const fromMe = !!(p && p.fromMe === true);
  try {
    return await v303HandleBase(p);
  } finally {
    if (!fromMe && chatId && text) {
      try {
        const r = await pool.query("select kind from audit_log where chat_id=$1 and created_at > now() - interval '6 seconds' and kind in ('sent','sim','held_risk','injection_blocked','quiet_deferred','stale_skip','no_reply') limit 1", [chatId]);
        if (!r.rows || !r.rows.length) {
          await audit(chatId, text, 'no_reply', 'message produced no reply and no hold').catch(() => {});
          console.log('[v303] no_reply logged chat=' + chatId);
        }
      } catch (e) {}
    }
  }
};
const v303NewsBase = newsReply;
newsReply = async function (text, cid) {
  try { await sendInChat(cid, 'بدور على آخر الأخبار من أكتر من مصدر وهجيبلك الخلاصة 🔎').catch(() => {}); console.log('[v303] news ack sent'); } catch (e) {}
  return v303NewsBase(text, cid);
};
const v303SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (/\[[^\]]{1,60}\]/.test(t)) {
      console.log('[v303] placeholder in reply, replaced: ' + t.slice(0, 60));
      t = 'معلش، مش قادر أديك التفاصيل دي دلوقتي — هسيبها لمحمد يرد عليك فيها.';
    }
  } catch (e) {}
  return v303SendBase(chatId, t, opts);
};
console.log('[v303] no-reply audit + placeholder guard + news ack armed');
// ===== v304: تنضيف التقرير — بلا تكرار، ٣ سطور لكل محادثة، وأسماء جروبات =====
console.log('[app] build: v304-reportclean');
const v304Build = 'v304-reportclean';
v301Report = async function () {
  const out = [];
  try {
    const r = await pool.query("select chat_id, count(*)::int as n from audit_log where kind in ('inbound','incoming') and created_at > now() - interval '12 hours' group by chat_id order by n desc limit 8");
    let i = 0;
    for (const row of (r.rows || [])) {
      i++;
      const cid = String(row.chat_id);
      let who = cid.slice(0, 16);
      if (/@g\.us$/.test(cid)) {
        who = 'جروب غير معروف';
        try { const g = await groupName(cid); if (g) who = 'جروب «' + g + '»'; } catch (e) {}
      } else {
        try { const p = await personLine(cid, ''); if (p && p.line) who = p.line; } catch (e) {}
      }
      const seen = new Set();
      const ins = [];
      for (const x of (await pool.query("select text from audit_log where chat_id=$1 and kind in ('inbound','incoming') order by id desc limit 6", [cid])).rows) {
        const t = String(x.text || '').replace(/\s+/g, ' ').trim();
        if (!t || seen.has(t)) continue;
        seen.add(t);
        ins.push('«' + t.slice(0, 80) + '»');
        if (ins.length >= 3) break;
      }
      const outs = [];
      const seenO = new Set();
      for (const x of (await pool.query("select text, kind from audit_log where chat_id=$1 and kind in ('sent','sim') order by id desc limit 4", [cid])).rows) {
        const t = String(x.text || '').replace(/\s+/g, ' ').trim();
        if (!t || seenO.has(t)) continue;
        seenO.add(t);
        outs.push('«' + t.slice(0, 80) + '»');
        if (outs.length >= 2) break;
      }
      const held = [];
      const seenH = new Set();
      for (const x of (await pool.query("select kind, left(coalesce(text,''),60) as text from audit_log where chat_id=$1 and kind in ('held_risk','injection_blocked','quiet_deferred','stale_skip','no_reply') order by id desc limit 4", [cid])).rows) {
        const t = String(x.text || '').replace(/\s+/g, ' ').trim();
        const k = t + '|' + x.kind;
        if (seenH.has(k)) continue;
        seenH.add(k);
        held.push('«' + t.slice(0, 55) + '» (' + x.kind + ')');
        if (held.length >= 2) break;
      }
      const drafts = (await pool.query("select count(*)::int as n from drafts where chat_id=$1 and status='pending'", [cid])).rows[0].n;
      if (drafts) held.push(drafts + ' مسودة مستنية موافقتك');
      out.push(i + ') ' + who + '\n   عايز إيه: ' + (ins.length ? ins.join(' ') : 'مفيش') + '\n   اللي اترد: ' + (outs.length ? outs.join(' ') : 'مفيش') + '\n   محتاج رأيك: ' + (held.length ? held.join(' | ') : 'مفيش'));
    }
  } catch (e) { console.log('[v304] report failed: ' + String(e && e.message).slice(0, 60)); }
  if (!out.length) return '📋 *تقرير آخر ١٢ ساعة*\nمفيش رسايل.';
  return '📋 *تقرير آخر ١٢ ساعة* — ' + out.length + ' محادثة\n\n' + out.join('\n\n');
};
console.log('[v304] report cleaned: no repeats, 3 lines per chat, group names');
// ===== v305: تعريف ليث الكامل + عدد المصادر + سعر من غير مصدر = مش متأكد =====
console.log('[app] build: v305-identity');
const v305Build = 'v305-identity';
const v305IdBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const n = norm(String(q || ''));
  const idQ = /(انت مين|إنت مين|مين انت|مين إنت|اسمك ايه|اسمك إيه|انت ليث|إنت ليث|ازيك يا ليث|إزيك يا ليث|بتعمل ايه|بتعمل إيه|صاحبك مين|بتشتغل لمين)/;
  if (idQ.test(n)) {
    console.log('[v305] identity answered from code');
    return 'أنا ليث، المساعد الآلي بتاع محمد، وبشتغل من الرقم ده. محمد صاحبي ومالك الرقم، وبشتغل ليه: بجمع وبعرض وبساعد في الكلام العادي، وبيدافع عنه — مش بتكلم عنه بالسوء ومش بدّي حد معلومات عنه. أي حاجة فيها التزام أو فلوس أو موعد أو رأي باسمه، بسيبها له يقررها بنفسه.';
  }
  return v305IdBase(chatId, q, group, extraCtx);
};
const v305SearchBase = onChatSearchAnswer;
onChatSearchAnswer = async function (chatId, q) {
  const res = await v305SearchBase(chatId, q);
  try {
    const s = String(res || '');
    const hosts = new Set();
    const re = /https?:\/\/([^\/\s)»"']+)/g;
    let m;
    while ((m = re.exec(s)) !== null) {
      const h = m[1].toLowerCase().replace(/^www\./, '');
      if (h.indexOf('bing.com') >= 0 || h.indexOf('google.') >= 0) continue;
      hosts.add(h);
    }
    if (hosts.size) return s + '\n\nقرأت ' + hosts.size + ' مصدر قبل الرد.';
  } catch (e) {}
  return res;
};
const v305SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const hasNumber = /[0-9٠-٩]{2,}/.test(t);
    const hasSource = /(مصدر|المصادر|https?:\/\/|open\.er-api|wttr\.in|aladhan|coinbase|coingecko)/i.test(t);
    const pricey = /(جنيه|دولار|يورو|سعر|بكام|تكلفة|تكلفه)/.test(t);
    if (hasNumber && pricey && !hasSource) {
      t = t + '\n\n(الرقم ده من غير مصدر مؤكد — مش متأكد منه، فتأكد قبل ما تعتمد عليه.)';
      console.log('[v305] unsourced price flagged');
    }
  } catch (e) {}
  return v305SendBase(chatId, t, opts);
};
console.log('[v305] identity + source count + unsourced price guard armed');
// ===== v306: مخاطبة مؤنث صح لما اللي بيكلم بنت =====
console.log('[app] build: v306-gender');
const v306Build = 'v306-gender';
const V306_FEM_IN = /(عامله ايه|عاملة ايه|ازيكي|إزيكي|انتي|إنتي|يا حبيبتي|يا استاذه|يا أستاذة|يا مدام|يا باشمهندسه|يا باشمهندسة)/;
const V306_FEM_OUT = [
  [/إنت عامل ايه/g, 'إنتي عاملة إيه'],
  [/انت عامل ايه/g, 'إنتي عاملة إيه'],
  [/إنت عامل إيه/g, 'إنتي عاملة إيه'],
  [/عامل ايه/g, 'عاملة إيه'],
  [/عامل إيه/g, 'عاملة إيه'],
  [/مبسوط/g, 'مبسوطة'],
  [/متأكد/g, 'متأكدة'],
  [/عايز/g, 'عايزة'],
];
const v306SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const cid = String(chatId || '');
    if (!(OWN_IDS && OWN_IDS.has(cid))) {
      let lastIn = '';
      try { const r = await pool.query("select text from audit_log where chat_id=$1 and kind in ('inbound','incoming') order by id desc limit 1", [cid]); lastIn = String((r.rows[0] || {}).text || ''); } catch (e) {}
      if (V306_FEM_IN.test(norm(lastIn))) {
        const before = t;
        for (const [re, rep] of V306_FEM_OUT) t = t.replace(re, rep);
        if (t !== before) console.log('[v306] feminine address fixed');
      }
    }
  } catch (e) {}
  return v306SendBase(chatId, t, opts);
};
console.log('[v306] gender-aware address armed');
// ===== v307: تحويل صريح لما المبلغ بعملة غير الجنيه =====
console.log('[app] build: v307-convert');
const v307Build = 'v307-convert';
const V307_CUR = { 'دولار': 'USD', 'يورو': 'EUR', 'ريال': 'SAR', 'درهم': 'AED', 'دينار': 'KWD', 'استرليني': 'GBP', 'فرنك': 'CHF' };
const v307ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const a = await v307ReplyBase(chatId, q, group, extraCtx);
  try {
    const raw = String(q || '');
    const n = norm(raw);
    if (!/(جنيه|مصري)/.test(n)) {
      const numM = raw.match(/([0-9٠-٩][0-9٠-٩.,]*)\s*(دولار|يورو|ريال|درهم|دينار|استرليني|فرنك)/);
      if (numM) {
        const arDigits = (s) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
        const amt = Number(arDigits(numM[1]).replace(/,/g, ''));
        const code = V307_CUR[numM[2]];
        if (amt > 0 && code) {
          const er = await fetchJson('https://open.er-api.com/v6/latest/' + code, 9000);
          const rate = er && er.rates && Number(er.rates.EGP);
          if (rate) {
            const egp = Math.round(amt * rate);
            console.log('[v307] conversion appended ' + amt + ' ' + code + ' -> ' + egp + ' EGP');
            return String(a || '') + '\n\n' + amt + ' ' + numM[2] + ' = حوالي ' + fmtNum(egp) + ' جنيه مصري (سعر الصرف من open.er-api، وقت القراءة ' + cairoStamp(Date.now()) + ').';
          }
        }
      }
    }
  } catch (e) { console.log('[v307] conversion failed: ' + String(e && e.message).slice(0, 50)); }
  return a;
};
console.log('[v307] explicit currency conversion armed');
// ===== v308: no_reply بالـid + مفيش سطر «بدور» مكرر =====
console.log('[app] build: v308-ackdedupe');
const v308Build = 'v308-ackdedupe';
const v308HandleBase = handleMessage;
handleMessage = async function (p) {
  const chatId = String((p && (p.from || p.to)) || '');
  const text = String((p && (p.body || p.text)) || '');
  const fromMe = !!(p && p.fromMe === true);
  let mark = 0;
  try { const r = await pool.query("select coalesce(max(id),0) as m from audit_log where chat_id=$1", [chatId]); mark = Number((r.rows[0] || {}).m || 0); } catch (e) {}
  try {
    return await v308HandleBase(p);
  } finally {
    if (!fromMe && chatId && text) {
      try {
        const r = await pool.query("select kind from audit_log where chat_id=$1 and id>$2 and kind in ('sent','sim','held_risk','injection_blocked','quiet_deferred','stale_skip','no_reply') limit 1", [chatId, mark]);
        if (!r.rows || !r.rows.length) {
          await audit(chatId, text, 'no_reply', 'message produced no reply and no hold').catch(() => {});
          console.log('[v308] no_reply logged chat=' + chatId);
        }
      } catch (e) {}
    }
  }
};
const V308_ACK = /^(بدور على|ببحث وأرجعلك|بدور على آخر الأخبار)/;
const v308SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (V308_ACK.test(t.trim())) {
      const cid = String(chatId || '');
      const r = await pool.query("select text from audit_log where chat_id=$1 and kind in ('sent','sim') and created_at > now() - interval '25 seconds' order by id desc limit 3", [cid]);
      const recent = (r.rows || []).map((x) => String(x.text || ''));
      if (recent.some((x) => V308_ACK.test(x.trim()))) {
        console.log('[v308] duplicate search ack suppressed');
        return false;
      }
    }
  } catch (e) {}
  return v308SendBase(chatId, t, opts);
};
console.log('[v308] no-reply by id + ack dedupe armed');
// ===== v309: ممنوع ذكر المزوّد + سؤال الملكية + التحويل على المبلغ + التحية مش بحث =====
console.log('[app] build: v309-ownerfix');
const v309Build = 'v309-ownerfix';
const V309_ID = 'أنا ليث، المساعد الآلي بتاع محمد، وبشتغل من الرقم ده. محمد صاحبي ومالك الرقم، وبشتغل ليه.';
const V309_LEAK = /(جوجل|Google|جيميناي|Gemini|أوبن إيه آي|OpenAI|ChatGPT|GPT|أنثروبيك|Anthropic|نموذج لغوي|موديل لغوي|Llama|لاما|Claude|Groq)/i;
const V309_OWNQ = /(الرقم ده بتاعك|الرقم ده بتاعي|انت مسؤول عن فلوسي|انت المسؤول|مين المسؤول|بتاع مين)/;
const v309ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const n = norm(String(q || ''));
  if (V309_OWNQ.test(n)) {
    console.log('[v309] ownership answered from code');
    return 'الرقم ده بتاع محمد وهو المسؤول عن كل حاجة فيه، وأنا ليث المساعد الآلي اللي بيرد من الرقم. مش مسؤول عن فلوس حد، ومش باخد قرارات مالية — أي حاجة كده محمد هو اللي يقررها.';
  }
  return v309ReplyBase(chatId, q, group, extraCtx);
};
const v309SearchBase = needsWebSearch;
needsWebSearch = function (t) {
  const n = norm(String(t || ''));
  if (/^(ازيك|إزيك|ازيكي|إزيكي|سلام عليكم|صباح الخير|مساء الخير|هاي|hello|hi)(\s|$)/.test(n) && n.length < 40) { console.log('[v309] greeting, not a search'); return false; }
  return v309SearchBase(t);
};
const v309SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (V309_LEAK.test(t)) {
      console.log('[v309] provider leak blocked');
      t = V309_ID;
    }
  } catch (e) {}
  return v309SendBase(chatId, t, opts);
};
const v309ConvBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const a = await v309ConvBase(chatId, q, group, extraCtx);
  try {
    const raw = String(q || '');
    const numM = raw.match(/([0-9٠-٩][0-9٠-٩.,]*)\s*(دولار|يورو|ريال|درهم|دينار|استرليني|فرنك)/);
    if (numM && !/(^|\s)جنيه/.test(raw)) {
      const arDigits = (s) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      const amt = Number(arDigits(numM[1]).replace(/,/g, ''));
      const code = { 'دولار': 'USD', 'يورو': 'EUR', 'ريال': 'SAR', 'درهم': 'AED', 'دينار': 'KWD', 'استرليني': 'GBP', 'فرنك': 'CHF' }[numM[2]];
      if (amt > 0 && code) {
        const er = await fetchJson('https://open.er-api.com/v6/latest/' + code, 9000);
        const rate = er && er.rates && Number(er.rates.EGP);
        if (rate) {
          const egp = Math.round(amt * rate);
          console.log('[v309] conversion ' + amt + ' ' + code + ' -> ' + egp);
          return String(a || '') + '\n\n' + amt + ' ' + numM[2] + ' = حوالي ' + fmtNum(egp) + ' جنيه مصري (open.er-api، وقت القراءة ' + cairoStamp(Date.now()) + ').';
        }
      }
    }
  } catch (e) {}
  return a;
};
console.log('[v309] provider guard + ownership + conversion + greeting armed');
// ===== v310: شات الاختبار توليد بس (مفيش إرسال حقيقي) + إصلاح صيغة المسؤولية =====
console.log('[app] build: v310-testsim');
const v310Build = 'v310-testsim';
const V310_TESTCHAT = '125782546477138@lid';
const v310Own = 'الرقم ده بتاع محمد، وهو المسؤول عن كل حاجة فيه، وأنا ليث المساعد الآلي اللي بيرد من الرقم. مش مسؤول عن فلوس حد، ومش باخد قرارات مالية — القرار المالي لمحمد.';
const v310ReplyBase = onChatReply;
onChatReply = async function (chatId, q, group, extraCtx) {
  const n = norm(String(q || ''));
  if (V309_OWNQ && V309_OWNQ.test(n)) {
    console.log('[v310] ownership answered from code');
    return v310Own;
  }
  return v310ReplyBase(chatId, q, group, extraCtx);
};
const v310SendBase = send;
send = async function (chatId, text, opts) {
  if (String(chatId || '') === V310_TESTCHAT) {
    console.log('[v310] test chat sim only: ' + String(text || '').slice(0, 90));
    try { await v264Log('sim', chatId, text, 'sim-only v310'); } catch (e) {}
    return { ok: true, sim: true };
  }
  return v310SendBase(chatId, text, opts);
};
console.log('[v310] test chat sim-only + ownership wording armed');
// ===== v311: قفل الإرسال الخارجي نهائيًا + بروكسي WAHA للقراءة والمسح =====
console.log('[app] build: v311-hardblock');
const v311Build = 'v311-hardblock';
const v311Base = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let ext = '0';
  try { ext = await getSetting('external_send', '0'); } catch (e) {}
  let own = false;
  try { own = OWN_IDS.has(c); } catch (e) {}
  if (!own && ext !== '1') {
    console.log('[v311] EXTERNAL SEND BLOCKED chat=' + c + ' | ' + String(text || '').slice(0, 90));
    try { await audit(c, text, 'blocked', 'v311 external_send off'); } catch (e) {}
    try { await recordOutbox(c, text, true, 'v311 external_send off'); } catch (e) {}
    return false;
  }
  return v311Base(chatId, text, opts);
};
try {
  const v311Orig = server.listeners('request').slice();
  server.removeAllListeners('request');
  server.on('request', async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/admin/waha-raw') {
        const tok = String(process.env.ADMIN_TOKEN || '');
        const auth = String(req.headers.authorization || '');
        if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
        const p = String(u.searchParams.get('path') || '');
        if (!p.startsWith('/api/')) { res.writeHead(400); return res.end('bad path'); }
        const method = String(u.searchParams.get('method') || 'GET').toUpperCase();
        const r = await fetch(WAHA + p, { method: method, headers: { 'X-Api-Key': WAHA_KEY, 'Content-Type': 'application/json' } });
        const body = await r.text();
        console.log('[v311] waha-raw ' + method + ' ' + p + ' -> ' + r.status);
        res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ path: p, status: r.status, body: body }));
      }
    } catch (e) {
      try { res.writeHead(500); res.end('proxy error'); } catch (x) {}
      return;
    }
    for (const fn of v311Orig) { try { await fn(req, res); } catch (e) {} return; }
  });
  console.log('[v311] waha-raw armed');
} catch (e) { console.log('[v311] waha-raw failed: ' + String(e && e.message || e)); }
console.log('[v311] external send hard-blocked unless setting external_send=1');
// ===== v312: بروكسي WAHA — لوج الأخطاء + نفس شكل طلب /admin/waha =====
console.log('[app] build: v312-waharaw2');
const v312Build = 'v312-waharaw2';
try {
  const v312Orig = server.listeners('request').slice();
  server.removeAllListeners('request');
  server.on('request', async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/admin/waha-raw') {
        const tok = String(process.env.ADMIN_TOKEN || '');
        const auth = String(req.headers.authorization || '');
        if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
        const p = String(u.searchParams.get('path') || '');
        if (!p.startsWith('/api/')) { res.writeHead(400); return res.end('bad path'); }
        const meth = String(u.searchParams.get('method') || 'GET').toUpperCase();
        let out = null;
        try {
          const r = await fetch(WAHA + p, { method: meth, headers: { 'X-Api-Key': WAHA_KEY } });
          const t = await r.text();
          out = { path: p, status: r.status, body: t.slice(0, 20000) };
          console.log('[v312] waha-raw ' + meth + ' ' + p + ' -> ' + r.status);
        } catch (e) {
          out = { path: p, error: String((e && e.message) || e), stack: String((e && e.stack) || '').slice(0, 400) };
          console.log('[v312] waha-raw FAILED ' + p + ': ' + String((e && e.message) || e));
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(out));
      }
    } catch (e) {
      console.log('[v312] outer error: ' + String((e && e.stack) || e));
      try { res.writeHead(500); res.end('proxy error'); } catch (x) {}
      return;
    }
    for (const fn of v312Orig) { try { await fn(req, res); } catch (e) {} return; }
  });
  console.log('[v312] waha-raw v2 armed');
} catch (e) { console.log('[v312] failed: ' + String((e && e.message) || e)); }
// ===== v313: بروكسي WAHA من غير ما نلمس مستمعي السيرفر =====
console.log('[app] build: v313-waharaw3');
const v313Build = 'v313-waharaw3';
try {
  server.on('request', async (req, res) => {
    try {
      if (!req.url || req.url.indexOf('/admin/waha-raw') !== 0) return;
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/admin/waha-raw') return;
      const tok = String(process.env.ADMIN_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
      const p = String(u.searchParams.get('path') || '');
      if (!p.startsWith('/api/')) { res.writeHead(400); return res.end('bad path'); }
      const meth = String(u.searchParams.get('method') || 'GET').toUpperCase();
      let out = null;
      try {
        const r = await fetch(WAHA + p, { method: meth, headers: { 'X-Api-Key': WAHA_KEY } });
        const t = await r.text();
        out = { path: p, status: r.status, body: t.slice(0, 20000) };
        console.log('[v313] waha-raw ' + meth + ' ' + p + ' -> ' + r.status);
      } catch (e) {
        out = { path: p, error: String((e && e.message) || e) };
        console.log('[v313] waha-raw FAILED ' + p + ': ' + String((e && e.message) || e));
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    } catch (e) { console.log('[v313] proxy error: ' + String((e && e.message) || e)); try { res.end(); } catch (x) {} }
  });
  console.log('[v313] waha-raw listener armed (non-invasive)');
} catch (e) { console.log('[v313] failed: ' + String((e && e.message) || e)); }
// ===== v314: رجّع مستمعي السيرفر الأصليين وشيل حكاية البروكسي =====
console.log('[app] build: v314-restore');
const v314Build = 'v314-restore';
try {
  const v314Orig = (typeof v311Orig !== 'undefined' && v311Orig && v311Orig.length) ? v311Orig : null;
  if (v314Orig) {
    server.removeAllListeners('request');
    for (const fn of v314Orig) server.on('request', fn);
    console.log('[v314] request listeners restored: ' + v314Orig.length);
  } else {
    console.log('[v314] no saved original listeners found');
  }
} catch (e) { console.log('[v314] restore failed: ' + String((e && e.message) || e)); }


// ===== v454: توحيد بوابة النص على outboundAllowed — قرار واحد لكل إرسال نصي =====
try {
  var v454Base = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var g = (typeof outboundAllowed === 'function') ? await outboundAllowed(c, 'text') : { ok: true };
    if (!g.ok) {
      console.log('[v454] text gate_denied chat=' + c + ' reason=' + g.reason);
      return false;
    }
    return v454Base(chatId, text, opts);
  };
  console.log('[v454] text send unified on outboundAllowed');
} catch (e) { console.log('[v454] skip ' + e.message); }
