// ===== v342: عدّاد استهلاك يومي لكل مزوّد + تنبيه 80% =====
console.log('[app] build: v342-usage');
const V342_LIMIT = { gemini: 500, groq: 1000, openrouter: 200 };
async function v342Init() {
  await pool.query('create table if not exists llm_usage (day date not null, provider text not null, n int not null default 0, primary key (day, provider))');
  console.log('[v342] llm_usage ready');
}
v342Init().catch((e) => console.log('[v342] init failed: ' + String((e && e.message) || e)));
async function v342Bump(prov) {
  try {
    const r = await pool.query('insert into llm_usage (day, provider, n) values (current_date, $1, 1) on conflict (day, provider) do update set n = llm_usage.n + 1 returning n', [prov]);
    const n = (r.rows[0] && r.rows[0].n) || 0;
    const lim = V342_LIMIT[prov] || 0;
    if (lim && n === Math.floor(lim * 0.8)) {
      const key = 'usage_warned:' + prov + ':' + new Date().toISOString().slice(0, 10);
      const done = String(await getSetting(key, '0'));
      if (done !== '1') {
        await setSetting(key, '1');
        await audit('system', prov + ' ' + n + '/' + lim, 'usage_warn', 'v342 80% of daily limit');
        console.log('[v342] WARN ' + prov + ' ' + n + '/' + lim);
        try { await send('201030703861@c.us', 'تنبيه: استهلاك ' + prov + ' وصل ' + n + ' من ' + lim + ' النهاردة (٨٠٪).', { fast: true }); } catch (e) {}
      }
    }
    return n;
  } catch (e) { return 0; }
}
const v342GroqBase = askGroq;
askGroq = async function (userText, systemText) { await v342Bump('groq'); return v342GroqBase(userText, systemText); };
const v342OrBase = askOpenRouter;
askOpenRouter = async function (userText, systemText) { await v342Bump('openrouter'); return v342OrBase(userText, systemText); };
const v342GemBase = geminiCall;
geminiCall = async function (sys, user, maxTok, tag) { await v342Bump('gemini'); return v342GemBase(sys, user, maxTok, tag); };
console.log('[v342] usage counter armed');
