'use strict';
const http = require('http');
const { Pool } = require('pg');

const PORT = Number(process.env.PORT || 10000);
const DB = process.env.DATABASE_URL || (process.env.DB_POSTGRESDB_HOST
  ? 'postgresql://' + encodeURIComponent(process.env.DB_POSTGRESDB_USER || '') + ':' + encodeURIComponent(process.env.DB_POSTGRESDB_PASSWORD || '') +
    '@' + process.env.DB_POSTGRESDB_HOST + ':' + (process.env.DB_POSTGRESDB_PORT || '5432') + '/' + (process.env.DB_POSTGRESDB_DATABASE || 'neondb')
  : '');
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const WAHA = process.env.WAHA_BASE_URL || 'http://127.0.0.1:3000';
const WAHA_KEY = process.env.WAHA_API_KEY || '';
const SESSION = process.env.WAHA_SESSION || 'default';
const OWN = (process.env.OWN_NUMBER || '').replace(/\D/g, '') + '@c.us';
const DEBOUNCE_MS = Number(process.env.DEBOUNCE_MS || 8000);
const HISTORY = Number(process.env.HISTORY || 10);
// أي رسالة أقدم من كده بتتسجل ومش بيترد عليها (رسايل الاوفلاين اللي بتوصل بعد ما الخدمة تصحى)
const STALE_MS = Number(process.env.STALE_MS || 10 * 60 * 1000);
// لو فيه أرقام هنا، البوت بيرد على الشاتات دي بس (فاضي = يرد على الكل)
const ALLOW_CHATS = (process.env.ALLOW_CHATS || '').split(',').map((x) => x.trim()).filter(Boolean);
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 90);
// وضع التجربة: الردود الذكية على «رسائل لنفسه» بس، وباقي الشاتات تتسجل وتتخطى
const SELF_CHAT_ONLY = String(process.env.SELF_CHAT_ONLY || '').trim() === '1';

// هويات محمد على واتساب: الرقم (@c.us) والـLID (@lid) اللي واتساب بيستخدمه في النسخ الجديدة
const OWN_IDS = new Set([OWN]);
async function loadOwnIds() {
  for (let i = 0; i < 20; i++) {
    try {
      const r = await wahaJson('/api/sessions/' + SESSION);
      const me = (r.body && r.body.me) || {};
      let added = false;
      for (const v of [me.id, me.lid]) {
        if (v && !OWN_IDS.has(String(v))) { OWN_IDS.add(String(v)); added = true; }
      }
      if (added) console.log('[app] own ids: ' + [...OWN_IDS].join(','));
      if (me.id) return;
    } catch (e) {}
    await new Promise((r) => setTimeout(r, 15000));
  }
}
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const BUILD = 'v6-ownids';

const pool = new Pool({ connectionString: DB, max: 4, ssl: { rejectUnauthorized: false } });
pool.on('error', (e) => console.error('[db] idle error', e.message));

async function init() {
  console.log('[db] connecting, DATABASE_URL length ' + DB.length + ', ssl=require');
  await pool.query('create table if not exists messages (id bigserial primary key, chat_id text not null, role text not null, content text not null, created_at timestamptz default now())');
  await pool.query('create index if not exists messages_chat_idx on messages (chat_id, id desc)');
  await pool.query('create table if not exists wa_seen (wa_id text primary key, seen_at timestamptz default now())');
  await pool.query('create table if not exists rules (id bigserial primary key, rule text not null, created_at timestamptz default now())');
  await pool.query('create table if not exists settings (key text primary key, value text not null)');
  await pool.query("insert into settings (key, value) values ('paused','0') on conflict (key) do nothing");
  console.log('[db] tables ready');
  await prune();
  setInterval(() => { prune().catch((e) => console.error('[prune]', e.message)); }, 24 * 60 * 60 * 1000).unref();
}

async function prune() {
  const r = await pool.query("delete from messages where created_at < now() - ($1 || ' days')::interval", [String(RETENTION_DAYS)]);
  console.log('[prune] removed ' + r.rowCount + ' messages older than ' + RETENTION_DAYS + ' days');
}

async function getSetting(k, d) {
  const r = await pool.query('select value from settings where key=$1', [k]);
  return r.rows.length ? r.rows[0].value : d;
}
async function setSetting(k, v) {
  await pool.query('insert into settings (key, value) values ($1,$2) on conflict (key) do update set value=excluded.value', [k, v]);
}
async function seen(waId) {
  const r = await pool.query('insert into wa_seen (wa_id) values ($1) on conflict do nothing returning wa_id', [waId]);
  return r.rowCount === 1;
}
// آخر نص بعتناه لكل شات - حماية من اللفة اللانهائية لو رسالتنا رجعت كأنها داخلة
const sentRecent = new Map();
async function send(chatId, text) {
  const r = await fetch(WAHA + '/api/sendText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY },
    body: JSON.stringify({ session: SESSION, chatId, text }),
  });
  if (!r.ok) throw new Error('sendText ' + r.status + ' ' + (await r.text()).slice(0, 200));
  sentRecent.set(chatId, { text, ts: Date.now() });
}
async function rulesList() {
  const r = await pool.query('select rule from rules order by id');
  return r.rows.map((x) => x.rule);
}
async function askGemini(chatId, text) {
  const rules = (await rulesList()).join('\n') || '(مفيش)';
  const sys = [
    'انت المساعد الشخصي لصاحب هذا الرقم على واتساب، وبترد بالنيابة عنه.',
    'من أول رسالة لازم تكون واضح إنك مساعد آلي (بوت) بيشتغل بالنيابة عنه. متقولش أبدًا إنك هو، ومتدّعيش إنك إنسان.',
    'أي حاجة فيها التزام أو فلوس أو دفع أو وعود أو مواعيد ملزمة أو بيانات شخصية: متردّيش عليها بنفسك، قول إنك هتنقلها له وهو هيرد بنفسه.',
    'بترد بس على اللي وصلك، مبتدأش كلام مع حد. رد بالمصري، جملة أو اتنين قصار، ودود ومحترم.',
    'لو الرسالة مش واضحة اسأل سؤال توضيحي واحد بس.',
    'قواعد إضافية من صاحب الرقم (نفّذها زي ما هي، واللي فوق أهم):',
    rules,
  ].join('\n');
  const hist = (await pool.query("select role, content from messages where chat_id=$1 and role <> 'stale' order by id desc limit $2", [chatId, HISTORY])).rows.reverse();
  const contents = hist.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  contents.push({ role: 'user', parts: [{ text }] });
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { maxOutputTokens: 500, temperature: 0.6 } }),
  });
  const j = await res.json();
  const out = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map((p) => p.text).filter(Boolean).join(' ').trim();
  if (!out) throw new Error('gemini empty: ' + JSON.stringify(j).slice(0, 300));
  return out;
}

const timers = new Map();
const latest = new Map();
function schedule(chatId, text) {
  latest.set(chatId, text);
  clearTimeout(timers.get(chatId));
  timers.set(chatId, setTimeout(() => { run(chatId).catch((e) => console.error('[run]', e.message)); }, DEBOUNCE_MS));
}
async function run(chatId) {
  const text = latest.get(chatId);
  if (!text) return;
  timers.delete(chatId);
  if ((await getSetting('paused', '0')) === '1') { console.log('[run] paused, skipping'); return; }
  const reply = await askGemini(chatId, text);
  await send(chatId, reply);
  await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3),($1,$4,$5)', [chatId, 'user', text, 'assistant', reply]);
  console.log('[run] replied to ' + chatId);
}

const ACK = ['القواعد الحالية', 'مفيش قواعد مسجلة', 'مسحت كل القواعد', 'تمام، سجلت القاعدة', 'وقفت الردود', 'شغلت الردود', 'معلش، حصلت مشكلة'];
// بيرجع null لو الرسالة مش أمر (يعني كلام عادي)
function parseCommand(text) {
  const t = (text || '').trim();
  const low = t.toLowerCase();
  if (/^(القواعد|قواعدي|rules|list)$/.test(low)) return { kind: 'list' };
  if (/^(امسح القواعد|مسح القواعد|clear rules|reset)$/.test(low)) return { kind: 'clear' };
  if (/^(ايقاف|إيقاف|وقف|pause)$/.test(low)) return { kind: 'pause' };
  if (/^(تشغيل|كمل|resume|start)$/.test(low)) return { kind: 'resume' };
  const m = t.match(/^(?:اضف|أضف|add)\s+([\s\S]+)$/i);
  if (m && m[1].trim()) return { kind: 'add', arg: m[1].trim() };
  return null;
}

async function rulesCommand(cmd) {
  if (cmd.kind === 'list') {
    const rs = await rulesList();
    return rs.length ? 'القواعد الحالية:\n' + rs.map((x, i) => (i + 1) + '. ' + x).join('\n') : 'مفيش قواعد مسجلة لحد دلوقتي.';
  }
  if (cmd.kind === 'clear') { await pool.query('delete from rules'); return 'مسحت كل القواعد.'; }
  if (cmd.kind === 'pause') { await setSetting('paused', '1'); return 'وقفت الردود.'; }
  if (cmd.kind === 'resume') { await setSetting('paused', '0'); return 'شغلت الردود.'; }
  if (cmd.kind === 'add') { await pool.query('insert into rules (rule) values ($1)', [cmd.arg]); return 'تمام، سجلت القاعدة: ' + cmd.arg; }
  return 'معلش، حصلت مشكلة.';
}

async function rulesCommandLegacy(text) {
  const t = (text || '').trim();
  const low = t.toLowerCase();
  if (/^(القواعد|قواعدي|rules|list)$/.test(low)) {
    const rs = await rulesList();
    return rs.length ? 'القواعد الحالية:\n' + rs.map((x, i) => (i + 1) + '. ' + x).join('\n') : 'مفيش قواعد مسجلة لحد دلوقتي.';
  }
  if (/^(امسح القواعد|مسح القواعد|clear rules|reset)$/.test(low)) { await pool.query('delete from rules'); return 'مسحت كل القواعد.'; }
  if (/^(ايقاف|إيقاف|وقف|pause)$/.test(low)) { await setSetting('paused', '1'); return 'وقفت الردود.'; }
  if (/^(تشغيل|كمل|resume|start)$/.test(low)) { await setSetting('paused', '0'); return 'شغلت الردود.'; }
  const m = t.match(/^(?:اضف|أضف|add)\s+([\s\S]+)$/i);
  const rule = m ? m[1].trim() : t;
  if (!rule) return 'مفيش قاعدة أضيفها.';
  await pool.query('insert into rules (rule) values ($1)', [rule]);
  return 'تمام، سجلت القاعدة: ' + rule;
}

async function handleMessage(p) {
  const chatId = p.from, text = (p.body || '').trim(), waId = p.id, fromMe = !!p.fromMe, source = p.source;
  if (!chatId || !waId || !text) return;
  if (!(await seen(waId))) return;
  if (chatId.endsWith('@g.us')) return;
  const isSelf = fromMe && OWN_IDS.has(chatId);
  if (fromMe && !isSelf) { console.log('[skip] fromMe in non-self chat: ' + chatId); return; }
  if (source === 'api') return;
  const tsRaw = Number(p.timestamp || 0);
  const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
  const ageMs = tsMs ? Date.now() - tsMs : 0;
  if (ageMs > STALE_MS) {
    await pool.query("insert into messages (chat_id, role, content) values ($1,'stale',$2)", [chatId, text]);
    console.log('[skip] stale message age=' + Math.round(ageMs / 1000) + 's chat=' + chatId + ' limit=' + Math.round(STALE_MS / 1000) + 's');
    return;
  }
  if (isSelf) {
    const lastSent = sentRecent.get(chatId);
    if (lastSent && lastSent.text === text && Date.now() - lastSent.ts < 120000) {
      console.log('[skip] echo of our own message');
      return;
    }
    if (ACK.some((a) => text.startsWith(a))) return;
    const cmd = parseCommand(text);
    if (cmd) {
      const reply = await rulesCommand(cmd);
      await send(chatId, reply);
      console.log('[self] command ' + cmd.kind + ' handled');
      return;
    }
    if (!SELF_CHAT_ONLY) {
      const reply = await rulesCommandLegacy(text);
      await send(chatId, reply);
      return;
    }
    console.log('[self] not a command -> AI reply');
    schedule(chatId, text);
    return;
  }
  if (SELF_CHAT_ONLY) {
    console.log('[skip] self-chat-only mode, ignoring chat: ' + chatId);
    return;
  }
  if (ALLOW_CHATS.length && !ALLOW_CHATS.includes(chatId)) {
    console.log('[skip] chat not in allow list: ' + chatId);
    return;
  }
  schedule(chatId, text);
}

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
      const r = await fetch(u, { headers: { 'X-Api-Key': WAHA_KEY } });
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
    const K = ADMIN_TOKEN ? '?k=' + encodeURIComponent(ADMIN_TOKEN) : '';
    const ok = !ADMIN_TOKEN || url.searchParams.get('k') === ADMIN_TOKEN;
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
      return res.end(JSON.stringify({ app: 'ok', build: BUILD, own_ids: [...OWN_IDS], waha_status_code: s.status, waha: s.body }));
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/admin')) {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      const html = await adminPage();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }
    if (req.method === 'POST' && url.pathname === '/admin/waha') {
      if (!ok) { res.writeHead(404); return res.end('not found'); }
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let spec = {};
      try { spec = JSON.parse(raw || '{}'); } catch (e) {}
      const path = String(spec.path || '');
      if (!path.startsWith('/api/')) { res.writeHead(400); return res.end('{"error":"path must start with /api/"}'); }
      const method = String(spec.method || 'GET').toUpperCase();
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
      let raw = '';
      for await (const chunk of req) raw += chunk;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      let body = {};
      try { body = JSON.parse(raw); } catch (e) { return; }
      const p = body.payload || {};
      console.log('[hook] event=' + (body.event || '?') + ' from=' + (p.from || '?') + ' fromMe=' + (p.fromMe === true) + ' source=' + (p.source || '-') + ' type=' + (p.type || '-'));
      if (!p.from || !p.id) return;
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

init()
  .then(() => server.listen(PORT, '0.0.0.0', () => {
    console.log('[app] listening on ' + PORT);
    console.log('[app] mode: ' + (SELF_CHAT_ONLY ? 'SELF_CHAT_ONLY (self-chat only)' : 'normal'));
    console.log('[app] allow list: ' + (ALLOW_CHATS.length ? ALLOW_CHATS.join(',') : 'ALL chats'));
    console.log('[app] retention: ' + RETENTION_DAYS + ' days');
    console.log('[app] build: ' + BUILD);
    loadOwnIds().catch(() => {});
    setInterval(() => { loadOwnIds().catch(() => {}); }, 10 * 60 * 1000);
  }))
  .catch((e) => { console.error('[app] startup failed', (e && (e.stack || e.message)) || String(e)); process.exit(1); });
