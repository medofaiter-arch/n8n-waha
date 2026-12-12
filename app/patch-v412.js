// v412: سيربر بيشتغل بالتوازي مع البحث البطيء، والرد بيلحق مهلة الـ7 ثواني
try {
  var v412Base = gatherSources;
  gatherSources = async function (q, maxN) {
    var fastP = (typeof v340Serper === 'function')
      ? v340Serper(q, maxN || 5).catch(function () { return null; })
      : Promise.resolve(null);
    var baseP = v412Base(q, maxN).catch(function () { return null; });
    var r = await Promise.race([
      baseP,
      new Promise(function (res) { setTimeout(function () { res(null); }, 4000); })
    ]);
    if (r && r.sources && r.sources.length) return r;
    var fast = null;
    try {
      fast = await Promise.race([
        fastP,
        new Promise(function (res) { setTimeout(function () { res(null); }, 2200); })
      ]);
    } catch (e) {}
    if (fast && fast.length) {
      console.log('[v412] parallel serper answered first n=' + fast.length);
      audit('search', String(q).slice(0, 120), 'search_fast_fallback', 'v412 parallel snippets, n=' + fast.length).catch(function () {});
      return { query: q, sources: fast.slice(0, 5), debug: { provider: 'serper-parallel' }, weakTop: false };
    }
    return r || { query: q, sources: [], debug: null };
  };
  console.log('[v412] parallel search armed');
} catch (e) { console.log('[v412] skip ' + e.message); }
