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
    if (url.pathname === '/admin/chain-test') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const t0 = Date.now();
      let out = '', err = '';
      try { out = String(await askFallbacks('قول تمام بس', 'إنت مساعد، رد بكلمة واحدة.', 'manual-chain-test') || ''); } catch (e) { err = String((e && e.message) || e); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ answered: out ? true : false, text: out.slice(0, 200), error: err, ms: Date.now() - t0, groq_configured: !!GROQ_KEY, openrouter_configured: !!OPENROUTER_KEY }));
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
print('[ps] applied %d edits: %s' % (len(edits), ', '.join(edits)))
print('[ps] size %d -> %d bytes' % (len(orig.encode('utf-8')), len(src.encode('utf-8'))))
