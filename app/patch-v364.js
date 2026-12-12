
// ===== v364b: استعلام بحث نظيف + فلتر نوع المنتج + شيل «اتأكد إنت بنفسك» =====
console.log('[app] build: v364-searchclean');
const V364_TYPES = [
  ['سماع', ['سماع', 'headphone', 'earbud', 'freebuds', 'buds', 'airpods']],
  ['موبايل', ['موبايل', 'هاتف', 'phone', 'smartphone', 'redmi', 'galaxy', 'iphone']],
  ['لابتوب', ['لابتوب', 'laptop', 'notebook', 'macbook']],
  ['تكييف', ['تكييف', 'مكيف', 'air conditioner']],
  ['تلفزيون', ['تلفزيون', 'شاشه', 'tv', 'television']],
  ['ساعه', ['ساعه', 'smartwatch', 'watch']],
  ['تابلت', ['تابلت', 'tablet', 'ipad']],
];
function v364TypeOf(t) {
  const n = norm(String(t || ''));
  for (const row of V364_TYPES) {
    for (const w of row[1]) { if (n.indexOf(norm(w)) >= 0) return { ar: row[0], words: row[1] }; }
  }
  return null;
}
function v364Clean(q) {
  let s = String(q || '');
  s = s.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  s = s.replace(/(?:تقدر|تقدرى|ممكن|يا ليث)\s+/g, ' ');
  s = s.replace(/(?:تبحث عن|تبحث|ابحث عن|ابحث|دور عن|دور|هات لي|هاتلي|جيب لي|جيبلي|قولي|عايز اعرف|عايز أعرف)\s*/g, ' ');
  s = s.replace(/(?:مواصفاتها|و ?اسعارها|و ?مواصفاتها|اسعارها|سعرها|في فئة|فى فئة|حدود)\s*/g, ' ');
  s = s.replace(/ال(?=\d)/g, '');
  s = s.replace(/^(?:عن|لي|فى|في)\s+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}
try {
  const v364G = gatherSources;
  gatherSources = async function (q, n) {
    let qq = String(q || '');
    try {
      const base = v364Clean(qq);
      if (base && base.length >= 4) qq = base;
      await audit('search', qq.slice(0, 160), 'search_q', 'v364 query sent').catch(() => {});
    } catch (e) { console.log('[v364] query build failed: ' + String((e && e.message) || e)); qq = String(q || ''); }
    let res = await v364G(qq, n);
    try {
      const ty = v364TypeOf(String(q || ''));
      const srcs = (res && res.sources) || [];
      if (ty && srcs.length) {
        const keep = srcs.filter((s) => {
          const hay = norm(String((s && s.title) || '') + ' ' + String((s && (s.text || s.snippet || s.desc || '')) || ''));
          return ty.words.some((w) => hay.indexOf(norm(w)) >= 0);
        });
        if (keep.length) {
          res.sources = keep;
          await audit('search', qq.slice(0, 160), 'search_filter', 'kept ' + keep.length + ' of ' + srcs.length).catch(() => {});
        } else {
          await audit('search', qq.slice(0, 160), 'search_filter', 'no type match, kept all ' + srcs.length).catch(() => {});
        }
      }
    } catch (e) { console.log('[v364] filter failed: ' + String((e && e.message) || e)); }
    return res;
  };
  console.log('[v364] search query clean + type filter armed');
} catch (e) { console.log('[v364] gather wrap failed: ' + String((e && e.message) || e)); }
try {
  const v364Send = send;
  send = async function (chat, text, opts) {
    let t2 = String(text == null ? '' : text);
    const lines = t2.split('\n');
    const bad = /(اتأكد إنت|اتأكد انت|تتأكد من موقع|تواصل مع محمد|يفضّل تتأكد|يفضل تتأكد|اتأكد بنفسك)/;
    const kept = lines.filter((ln) => !bad.test(ln));
    if (kept.length !== lines.length) {
      t2 = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!t2) t2 = 'مش لاقي المعلومة دي في المصادر اللي عندي.';
      console.log('[v364] dropped handoff lines');
    }
    return v364Send(chat, t2, opts);
  };
  console.log('[v364] handoff phrase filter armed');
} catch (e) { console.log('[v364] send wrap failed: ' + String((e && e.message) || e)); }
