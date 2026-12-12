// v397: watchdog auto-resume (3 tries, 10 min apart) + a search counter in llm_usage
var V397_TRIES = 0;
var V397_MAX = 3;
var V397_TIMER = null;
async function v397Loop() {
  try {
    var paused = String(await getSetting('paused', '0'));
    if (paused !== '1') { if (V397_TRIES) { V397_TRIES = 0; console.log('[v397] running again, tries reset'); } return; }
    if (V397_TRIES >= V397_MAX) {
      if (V397_TIMER) { clearInterval(V397_TIMER); V397_TIMER = null; }
      await audit('watchdog', 'auto-resume gave up', 'resume_giveup', V397_TRIES + ' tries').catch(function () {});
      try { await send('201030703861@c.us', 'ليث واقف. حاولت أرجّعه ' + V397_TRIES + ' مرات وفضل واقف. محتاج تدخل.', { fast: true }); } catch (e) {}
      console.log('[v397] auto-resume gave up after ' + V397_TRIES);
      return;
    }
    V397_TRIES++;
    watchdogTripped = null;
    await setSetting('paused', '0');
    await setSetting('watchdog', '');
    await audit('watchdog', 'auto-resume try ' + V397_TRIES, 'resume_try', 'cleared pause').catch(function () {});
    console.log('[v397] auto-resume try ' + V397_TRIES);
  } catch (e) { console.log('[v397] loop error: ' + e.message); }
}
try {
  V397_TIMER = setInterval(function () { v397Loop(); }, 10 * 60 * 1000);
  console.log('[v397] watchdog auto-resume armed (10 min, max 3)');
} catch (e) { console.log('[v397] arm skip ' + e.message); }
try {
  var v397G = gatherSources;
  gatherSources = async function (q, n) {
    var r = await v397G(q, n);
    try {
      var srcs = (r && r.sources) || [];
      var prov = 'search:none';
      for (var i = 0; i < srcs.length; i++) {
        var via = String(srcs[i].via || '');
        if (via.indexOf('tavily') === 0) { prov = 'search:tavily'; break; }
        if (via.indexOf('wikipedia') === 0) prov = 'search:wikipedia';
        else if (via.indexOf('duckduckgo') === 0 && prov === 'search:none') prov = 'search:ddg';
      }
      if (typeof v342Bump === 'function') await v342Bump(prov);
      else await pool.query('insert into llm_usage (day, provider, n) values (current_date, $1, 1) on conflict (day, provider) do update set n = llm_usage.n + 1', [prov]).catch(function () {});
    } catch (e) { console.log('[v397] search count skip: ' + e.message); }
    return r;
  };
  console.log('[v397] search counter armed');
} catch (e) { console.log('[v397] search counter skip ' + e.message); }
