#!/usr/bin/env python3
# تعديلات جراحية على /srv/app/server.js وقت البناء، مع فشل البناء لو أي تعديل مالوش أثر.
import sys, io, os

F = '/srv/app/server.js'
if not os.path.exists(F):
    print('[ps] FAIL: %s missing' % F); sys.exit(1)

src = io.open(F, encoding='utf-8').read()
orig = src
edits = []

def rep(old, new, label):
    global src
    n = src.count(old)
    if n != 1:
        print('[ps] FAIL: %s -> found %d matches (need 1)' % (label, n)); sys.exit(1)
    src = src.replace(old, new)
    edits.append(label)

# ١) شيل سطر «لازم تكون واضح إنك مساعد آلي»
rep('من أول رسالة لازم تكون واضح إنك مساعد آلي (بوت) بيشتغل بالنيابة عنه. متقولش أبدًا إنك هو، ومتدّعيش إنك إنسان.',
    'اتكلم بشكل طبيعي زي أي حد بيرد على واتساب.\\n'
    'حقائق تعرفها وتستخدمها فقط لو حد سألك صراحة: اسمك ليث، وانت مساعد آلي بيرد على الرقم ده، ومحمد هو صاحب الرقم واللي شغال عليه. لو حد سأل «مين صاحبك» أو «بتشتغل لمين» أو «مين عملك» قول: أنا مساعد آلي برد على الرقم ده لصالح محمد.\\n'
    'في أي رد تاني: متعرّفش عن نفسك من نفسك، ومفيش أي ذكر لصاحبك ولا إنك شغال لحد، ومتقولش إنك بوت أو مساعد آلي أو موديل أو برنامج إلا لو حد سأل «انت مين» أو «بتعمل ايه». ومتقولش أبدًا إنك محمد.',
    'prompt: no self-intro as bot')

# ٢) ذاكرة أطول
rep("const HISTORY = Number(process.env.HISTORY || 10);",
    "const HISTORY = Number(process.env.HISTORY || 24);",
    'memory: HISTORY 10 -> 24')

# ٢ب) متخليش الردود الجاهزة تتكرر في التاريخ (الموديل كان بينسخها)
rep("select role, content from messages where chat_id=$1 and role <> 'stale' order by id desc limit $2",
    "select role, content from messages where chat_id=$1 and role <> 'stale' and content not like 'معلش، خليني أساعدك%' order by id desc limit $2",
    'memory: drop canned lines from history')


# ٣) شيل سطر بدء البحث (البحث) — رد واحد لكل رسالة
rep("try { await sendInChat(cid, 'بدور على ده في أكتر من مصدر وهجيبلك الخلاصة والمصادر \U0001F50E').catch(() => {}); console.log('[v302] instant ack sent'); } catch (e) {}",
    "console.log('[ps] search ack removed (one reply per message)');",
    'ack: search start line removed')

# ٤) شيل سطر بدء الأخبار
rep("try { await sendInChat(cid, 'بدور على آخر الأخبار من أكتر من مصدر وهجيبلك الخلاصة \U0001F50E').catch(() => {}); console.log('[v303] news ack sent'); } catch (e) {}",
    "console.log('[ps] news ack removed');",
    'ack: news start line removed')

# ٥) نص استبدال فلتر التسريب: سطر قصير من غير ذكر المالك
rep("const V309_ID = 'أنا ليث، المساعد الآلي بتاع محمد، وبشتغل من الرقم ده. محمد صاحبي ومالك الرقم، وبشتغل ليه.';",
    "const V309_ID = 'معلش، خليني أساعدك في حاجة تانية — عايز إيه؟';",
    'leak replacement: no owner mention')


# ٧) سلسلة الموديلات: مزوّد أساسي + مهلة + تحويل عند أي فشل
rep('''  const tryModel = modelName || MODEL;
  let res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + tryModel + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sysFull }] }, contents, generationConfig: { maxOutputTokens: 500, temperature: 0.6 } }),
  });
  if (!res.ok && modelName) {''',
    '''  const tryModel = modelName || MODEL;
  try {
    const v334Prim = String(await getSetting('llm_primary', 'gemini'));
    if (v334Prim === 'groq' && GROQ_KEY && !modelName) {
      const gq = await askGroq(text, sysFull);
      if (gq) { console.log('[model] primary=groq answered'); return scrubOwnerName(fixArabicSpacing(fixScript(gq)), text); }
      console.log('[model] primary=groq empty -> gemini');
    }
  } catch (e) { console.log('[model] primary check failed: ' + String((e && e.message) || e)); }
  let res;
  try {
    res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + tryModel + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sysFull }] }, contents, generationConfig: { maxOutputTokens: 500, temperature: 0.6 } }),
      signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined),
    });
  } catch (netErr) {
    console.log('[model] gemini network/timeout: ' + String((netErr && netErr.message) || netErr));
    const fbNet = await askFallbacks(text, sysFull, 'network');
    if (fbNet) return scrubOwnerName(fixArabicSpacing(fixScript(fbNet)), text);
    throw netErr;
  }
  if (!res.ok && modelName) {''',
    'model: primary provider + timeout + network fallback')

rep('''  if (res.status === 429 || res.status === 500 || res.status === 503) {''',
    '''  if (res.status === 429 || res.status >= 500) {''',
    'model: widen fallback to 5xx')

rep('''  if (!out) { if (j && j.error && j.error.code === 429) { MODEL_DOWN_UNTIL = Date.now() + 60000; console.log('[model] quota 429 -> cooling down 60s'); } throw new Error('gemini empty: ' + JSON.stringify(j).slice(0, 300)); }''',
    '''  if (!out) {
    if (j && j.error && j.error.code === 429) { MODEL_DOWN_UNTIL = Date.now() + 60000; console.log('[model] quota 429 -> cooling down 60s'); }
    const fbEmpty = await askFallbacks(text, sysFull, 'empty');
    if (fbEmpty) return scrubOwnerName(fixArabicSpacing(fixScript(fbEmpty)), text);
    throw new Error('gemini empty: ' + JSON.stringify(j).slice(0, 300));
  }''',
    'model: empty reply falls back')


# ٨) فلتر التسريب: يشيل الجملة المسرّبة بس، ويرد تحية طبيعية على التحية
rep('''    if (V309_LEAK.test(t)) {
      console.log('[v309] provider leak blocked');
      t = V309_ID;
    }''',
    r'''    if (V309_LEAK.test(t)) {
      let parts0 = t.split(/(?<=[.!؟\n])\s+/).filter((s) => s && !V309_LEAK.test(s));
      let j0 = parts0.join(' ').trim();
      if (V309_LEAK.test(j0)) j0 = '';
      if (j0.length < 12) {
        let q0 = '';
        try { q0 = String(((v335LastUser.get(String(chatId || '')) || {}).t) || ''); } catch (e) { q0 = ''; }
        j0 = (q0 && V335_GREET.test(norm(q0))) ? V335_GREET_REPLY : V309_ID;
      }
      console.log('[ps] provider leak filtered -> ' + j0.length + ' chars');
      t = j0;
    }
    if (t.indexOf('معلش، خليني أساعدك') === 0) {
      let q1 = '';
      try { q1 = String(((v335LastUser.get(String(chatId || '')) || {}).t) || ''); } catch (e) { q1 = ''; }
      const greet1 = q1 && V335_GREET.test(norm(q1));
      t = greet1 ? V335_GREET_REPLY : 'معاك يا غالي، قولي إيه اللي محتاجه وأنا أساعدك. 🙂';
      console.log('[ps] canned line replaced (greet=' + !!greet1 + ')');
    }''',
    'leak filter: sentence strip + greeting fallback')

# ٩) برومبت: منع ذكر أي شركة أو مزوّد أو موديل
rep('ومتقولش أبدًا إنك محمد.',
    'ومتقولش أبدًا إنك محمد. ومتذكرش اسم أي شركة أو مزوّد أو موديل ذكاء اصطناعي (Google, Gemini, Groq, OpenAI, GPT, ChatGPT, Claude, Llama) في أي رد.',
    'prompt: no provider names')


# ١٠) تحية بدل السطر الجاف لما v324 يستبدل تعريف الهوية
rep('''        t = V324_SHORT;''',
    '''        t = (q && typeof V335_GREET !== 'undefined' && V335_GREET.test(norm(q))) ? V335_GREET_REPLY : V324_SHORT;''',
    'v324: greeting reply instead of canned line')


# ١١) عدّاد الاستهلاك: احسب كل رد فعلي من مسار الشات
rep('''  const out = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map((p) => p.text).filter(Boolean).join(' ').trim();''',
    '''  const out = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map((p) => p.text).filter(Boolean).join(' ').trim();
  try { await v342Bump('gemini'); } catch (e) {}''',
    'usage: count chat-path model calls')


# ١٢) عدّاد: احسب كل محاولة نداء للمزوّد الأساسي
rep('''async function askGemini(chatId, text, mode, extra, modelName) {''',
    '''async function askGemini(chatId, text, mode, extra, modelName) {
  try { await v342Bump('gemini'); } catch (e) {}''',
    'usage: count gemini attempts')



# 13) اسمح بأرقام التليفون في رد البحث
rep(r'''  const pM = out.match(PROMISE_RE), nM = out.match(/\d{7,}/), bM = out.match(OUT_BAD_RE);''',
    r'''  const numScan = out.replace(/(?:\+?20|0)?1[0125]\d{8}|0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g, ' ');
  const pM = out.match(PROMISE_RE), nM = numScan.match(/\d{7,}/), bM = out.match(OUT_BAD_RE);''',
    'search: allow phone-shaped numbers')


# 14) أسئلة الأرقام والعناوين والمواعيد = بحث
rep(r'''  if (SEARCH_VERB.test(n) || HARD_FACT.test(n)) return true;''',
    r'''  if (SEARCH_VERB.test(n) || HARD_FACT.test(n)) return true;
  if (/(رقم|تليفون|تلفون|موبايل|عنوان|مواعيد|فرع)/.test(n) && n.length < 90 && !/(رقمك|رقمي|عنوانك|عنواني)/.test(n)) return true;''',
    'search: phone/address/hours questions')

# ٦) endpoint تشخيص الموديلات
PROBE = """
// ===== probe: /admin/model-probe =====
try {
  server.prependListener('request', async (req, res) => {
    try {
      if (!req.url || req.url.indexOf('/admin/model-probe') !== 0) return;
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/admin/model-probe') return;
      const tok = String(process.env.ADMIN_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
      const model = String(u.searchParams.get('model') || 'gemini-3.8-flash');
      const q = String(u.searchParams.get('q') || 'قول تمام بس');
      const key = String(process.env.GEMINI_API_KEY || '');
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: q }] }], generationConfig: { maxOutputTokens: 40 } }),
      });
      let body = await r.text();
      body = String(body).split(key).join('***').slice(0, 1500);
      console.log('[probe] ' + model + ' -> ' + r.status);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ model: model, status: r.status, body: body }));
    } catch (e) {
      try { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: String((e && e.message) || e) })); } catch (x) {}
    }
  });
  console.log('[probe] /admin/model-probe armed');
} catch (e) { console.log('[probe] failed: ' + String((e && e.message) || e)); }
"""
src = src + PROBE

ROUTES = """
      const rows = (await pool.query('select id, created_at, chat_id, kind, reason, text, build from audit_log order by id desc limit 150')).rows;
      const total = (await pool.query('select count(*)::int as n from audit_log')).rows[0].n;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ total, count: rows.length, rows }));
    }
    if (url.pathname === '/admin/summaries') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const only = String(url.searchParams.get('chat') || '');
      const rows = (await pool.query('select chat_id, msg_count, updated_at, summary from chat_summaries order by updated_at desc limit 30')).rows.filter((x) => !only || x.chat_id === only);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rows }, null, 1));
    }
    if (url.pathname === '/admin/model-probe') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const model = String(url.searchParams.get('model') || 'gemini-3.8-flash');
      const q = String(url.searchParams.get('q') || 'قول تمام بس');
      const key = String(process.env.GEMINI_API_KEY || '');
      let status = 0, body = '';
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: q }] }], generationConfig: { maxOutputTokens: 40 } }) });
        status = r.status;
        body = String(await r.text()).split(key).join('***').slice(0, 700);
      } catch (e) { body = 'ERR ' + String((e && e.message) || e); }
      console.log('[probe] ' + model + ' -> ' + status);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ model, status, body }));
    }
    if (url.pathname === '/admin/set-primary') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const to = String(url.searchParams.get('to') || '');
      if (to !== 'gemini' && to !== 'groq') { res.writeHead(400); return res.end('to must be gemini or groq'); }
      await setSetting('llm_primary', to);
      await audit('system', to, 'llm_primary', 'primary set to ' + to);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ llm_primary: String(await getSetting('llm_primary', 'gemini')) }));
    }
    if (url.pathname === '/admin/chain-test') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const t0 = Date.now();
      let out = '', err = '';
      try { out = String(await askFallbacks('قول تمام بس', 'إنت مساعد، رد بكلمة واحدة.', 'manual-chain-test') || ''); } catch (e) { err = String((e && e.message) || e); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ answered: out ? true : false, text: out.slice(0, 200), error: err, ms: Date.now() - t0, groq_configured: !!GROQ_KEY, openrouter_configured: !!OPENROUTER_KEY }));
    }
    if (url.pathname === '/admin/service-set') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const on = String(url.searchParams.get('on') || '');
      if (on !== '0' && on !== '1') { res.writeHead(400); return res.end('on must be 0 or 1'); }
      await setSetting('service_on', on);
      await audit('system', 'service ' + on, on === '1' ? 'service_on' : 'service_off', 'v359 admin set service_on=' + on);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ service_on: String(await getSetting('service_on', '0')) }));
    }
    if (url.pathname === '/admin/chats-reset') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const r = await pool.query("update app_settings set value='0' where key like 'chat_active:%'");
      await audit('system', 'reset', 'chats_reset', 'v356 set ' + r.rowCount + ' chats inactive');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ reset: r.rowCount }));
    }
    if (url.pathname === '/admin/usage') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const rows = (await pool.query('select day, provider, n from llm_usage order by day desc, provider')).rows.slice(0, 30);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ rows }));
    }
    if (url.pathname === '/admin/keyless') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const q = String(url.searchParams.get('q') || '');
      const out = await v338Keyless(q, 5);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ q, count: out.length, rows: out.map((x) => ({ url: x.url, title: x.title, via: x.via, chars: String(x.text || '').length, head: String(x.text || '').slice(0, 160) })) }));
    }
    if (url.pathname === '/admin/sumtest') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const cid = String(url.searchParams.get('chat') || 'simA@test');
      const topic = String(url.searchParams.get('topic') || 'food');
      const n = Number(url.searchParams.get('n') || 20);
      const out = await v333SumTest(cid, topic, n);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/admin/service-state') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const out = { service_on: String(await getSetting('service_on', '0')), service_pending_at: String(await getSetting('service_pending_at', '')), service_last_msg_at: String(await getSetting('service_last_msg_at', '')) };
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
"""
try:
    assert src.count('''      const rows = (await pool.query('select id, created_at, chat_id, kind, reason, text, build from audit_log order by id desc limit 150')).rows;\n      const total = (await pool.query('select count(*)::int as n from audit_log')).rows[0].n;\n      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });\n      return res.end(JSON.stringify({ total, count: rows.length, rows }));\n    }''') == 1
except AssertionError:
    raise SystemExit('[ps] admin routes anchor not found exactly once')
src = src.replace('''      const rows = (await pool.query('select id, created_at, chat_id, kind, reason, text, build from audit_log order by id desc limit 150')).rows;
      const total = (await pool.query('select count(*)::int as n from audit_log')).rows[0].n;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ total, count: rows.length, rows }));
    }''', ROUTES)
edits.append('admin summaries + service-state routes')
edits.append('probe endpoint appended')

io.open(F, 'w', encoding='utf-8').write(src)
import subprocess
try:
    chk = subprocess.run(['node', '--check', F], capture_output=True, text=True)
    if chk.returncode != 0:
        print('[ps] FAIL: node --check -> ' + (chk.stderr or '')[:600]); sys.exit(1)
    print('[ps] node --check OK')
except FileNotFoundError:
    print('[ps] node not found, syntax check skipped')
print('[ps] applied %d edits: %s' % (len(edits), ', '.join(edits)))
print('[ps] size %d -> %d bytes' % (len(orig.encode('utf-8')), len(src.encode('utf-8'))))
