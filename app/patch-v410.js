// v410: البحث ميتجاوزش 6.5 ثانية — لو فتح الصفحات اتأخر، بنرد من ملخصات سيربر على طول
try {
  var v410Base = gatherSources;
  gatherSources = async function (q, maxN) {
    var r = null;
    try {
      r = await Promise.race([
        v410Base(q, maxN),
        new Promise(function (res) { setTimeout(function () { res(null); }, 6500); })
      ]);
    } catch (e) { console.log('[v410] gather failed: ' + e.message); r = null; }
    if (r && r.sources && r.sources.length) return r;
    try {
      if (typeof v340Serper === 'function') {
        var sr = await v340Serper(q, maxN || 5);
        if (sr && sr.length) {
          console.log('[v410] fast serper fallback n=' + sr.length);
          audit('search', String(q).slice(0, 120), 'search_fast_fallback', 'v410 snippets only, n=' + sr.length).catch(function () {});
          return { query: q, sources: sr.slice(0, 5), debug: { provider: 'serper-fast' }, weakTop: false };
        }
      }
    } catch (e) { console.log('[v410] fallback failed: ' + e.message); }
    return r || { query: q, sources: [], debug: null };
  };
  console.log('[v410] search time cap armed');
} catch (e) { console.log('[v410] skip ' + e.message); }
