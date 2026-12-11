// ===== v347: سجّل المصادر من مسار الإجابة نفسه =====
console.log('[app] build: v347-sourcetrack');
const v347ComposeBase = composeFromSource;
composeFromSource = async function (incoming, sources, cid) {
  try {
    const arr = Array.isArray(sources) ? sources : [sources];
    const urls = arr.map((s) => s && s.url).filter(Boolean);
    if (urls.length) {
      v344Search.set('last', {
        q: String(incoming || ''),
        urls: urls,
        texts: arr.slice(0, 4).map((s) => ({ text: String((s && s.text) || '').slice(0, 6000), host: String(((s && s.url) || '').split('/')[2] || '') })),
        at: Date.now(),
      });
      console.log('[v347] compose sources recorded ' + urls.length + ' for ' + String(cid || ''));
    }
  } catch (e) { console.log('[v347] record failed: ' + String((e && e.message) || e)); }
  return v347ComposeBase(incoming, sources, cid);
};
console.log('[v347] compose source tracking armed');
