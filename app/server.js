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
// وضع «التغطية»: البوت يقترح عليه في «رسائله لنفسه» الأول، ويبعت للناس بس لو سكت.
// مقفول افتراضيًا، وبيتفعّل بأمر منه: «أنا مشغول». بيقفل بـ«أنا رجعت».
// نافذة النشاط: طول ما هو بيبعت أي رسالة في أي شات، مفيش رد تلقائي خالص.
const WINDOW_MS = Number(process.env.ACTIVITY_WINDOW_MS || 8 * 60 * 1000);
const IDENTITY = 'السلام عليكم، أنا خالد، المساعد الشخصي لمحمد شريف إسماعيل.';

// هويات محمد على واتساب: الرقم (@c.us) والـLID (@lid) اللي واتساب بيستخدمه في النسخ الجديدة
const OWN_IDS = new Set([OWN]);
if (process.env.OWN_LID) OWN_IDS.add(String(process.env.OWN_LID).trim());
async function loadOwnIds() {
  for (let i = 0; i < 80; i++) {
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
    await new Promise((r) => setTimeout(r, 3000));
  }
}
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const BUILD = 'v18-intent';

const pool = new Pool({ connectionString: DB, max: 4, ssl: { rejectUnauthorized: false } });
pool.on('error', (e) => console.error('[db] idle error', e.message));

async function init() {
  console.log('[db] connecting, DATABASE_URL length ' + DB.length + ', ssl=require');
  await pool.query('create table if not exists messages (id bigserial primary key, chat_id text not null, role text not null, content text not null, created_at timestamptz default now())');
  await pool.query('create index if not exists messages_chat_idx on messages (chat_id, id desc)');
  await pool.query('create table if not exists wa_seen (wa_id text primary key, seen_at timestamptz default now())');
  await pool.query('create table if not exists rules (id bigserial primary key, rule text not null, created_at timestamptz default now())');
  await pool.query('create table if not exists app_settings (key text primary key, value text not null)');
  await pool.query('create table if not exists contacts (wa_id text primary key, name text not null, source text not null default \'learned\', updated_at timestamptz default now())');
  await pool.query('create table if not exists cover_intro (chat_id text primary key, sent_at timestamptz default now())');
  await pool.query('create table if not exists chat_activity (chat_id text primary key, last_me_at timestamptz, updated_at timestamptz default now())');
  await pool.query('create table if not exists pending_sends (chat_id text primary key, stage text not null, wa_id text, name text, draft text not null, candidates jsonb, created_at timestamptz default now())');
  await pool.query("insert into app_settings (key, value) values ('paused','0') on conflict (key) do nothing");
  console.log('[db] tables ready');
  await prune();
  setInterval(() => { prune().catch((e) => console.error('[prune]', e.message)); }, 24 * 60 * 60 * 1000).unref();
}

async function prune() {
  const r = await pool.query("delete from messages where created_at < now() - ($1 || ' days')::interval", [String(RETENTION_DAYS)]);
  console.log('[prune] removed ' + r.rowCount + ' messages older than ' + RETENTION_DAYS + ' days');
}

async function getSetting(k, d) {
  const r = await pool.query('select value from app_settings where key=$1', [k]);
  return r.rows.length ? r.rows[0].value : d;
}
async function setSetting(k, v) {
  await pool.query('insert into app_settings (key, value) values ($1,$2) on conflict (key) do update set value=excluded.value', [k, v]);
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

// ================= إرسال لحد تاني بأمر من «رسائل لنفسه» =================
function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
function digitsOf(s) { return String(s || '').replace(/\D/g, ''); }

let wahaContactsCache = { ts: 0, list: [] };
async function wahaContacts() {
  if (Date.now() - wahaContactsCache.ts < 5 * 60 * 1000) return wahaContactsCache.list;
  let list = [];
  try {
    const r = await wahaJson('/api/' + SESSION + '/contacts/all?limit=2000&session=' + SESSION);
    if (r.status === 200 && Array.isArray(r.body)) {
      list = r.body
        .filter((c) => c && c.id && (c.name || c.shortName || c.pushname))
        .map((c) => ({ wa_id: String(c.id), name: String(c.name || c.shortName || c.pushname), source: 'waha' }));
      console.log('[contacts] waha contacts: ' + list.length);
    } else {
      console.log('[contacts] waha contacts unavailable status=' + r.status + ' ' + String((r.body && r.body.message) || '').slice(0, 90));
    }
  } catch (e) {
    console.log('[contacts] waha contacts error: ' + e.message);
  }
  wahaContactsCache = { ts: Date.now(), list };
  return list;
}
function nameParts(c) { return String((c && c.name) || '').split('|').map(norm).filter(Boolean); }
function displayName(c) { return String((c && c.name) || '').split('|')[0]; }
async function allContacts() {
  const local = (await pool.query('select wa_id, name, source from contacts')).rows;
  const map = new Map();
  for (const c of local) map.set(c.wa_id, c);
  for (const c of await wahaContacts()) if (!map.has(c.wa_id)) map.set(c.wa_id, c);
  return [...map.values()];
}
async function learnContact(waId, name) {
  if (!waId || !name) return;
  await pool.query("insert into contacts (wa_id, name, source) values ($1,$2,'learned') on conflict (wa_id) do update set name=excluded.name, updated_at=now() where contacts.source='learned'", [waId, name]);
}
async function resolveContact(query) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const d = digitsOf(raw);
  if (d.length >= 10 && /^[+\d\s-]+$/.test(raw)) return [{ wa_id: d + '@c.us', name: raw, source: 'number' }];
  const q = norm(raw);
  const list = await allContacts();
  const uniq = (arr) => { const seen = new Set(); return arr.filter((c) => (seen.has(c.wa_id) ? false : (seen.add(c.wa_id), true))); };
  const exact = uniq(list.filter((c) => nameParts(c).includes(q)));
  if (exact.length) return exact;
  if (q.length < 2) return [];
  return uniq(list.filter((c) => nameParts(c).some((n) => n.length > 1 && (n.includes(q) || q.includes(n)))));
}
function splitNameDraft(arg, list) {
  const parts = arg.split(/\s+/).filter(Boolean);
  for (let i = parts.length - 1; i >= 1; i--) {
    const cand = parts.slice(0, i).join(' ');
    const n = norm(cand);
    if (list.some((c) => nameParts(c).includes(n))) return { name: cand, draft: parts.slice(i).join(' ') };
  }
  const d = parts.slice(1).join(' ').replace(/^(?:و?قول|و?قل)\s+ل(?:ه|ها|هم)\s+/, '');
  return { name: parts[0] || '', draft: d };
}
async function getPending(chatId) {
  const r = await pool.query("select * from pending_sends where chat_id=$1 and created_at > now() - interval '15 minutes'", [chatId]);
  return r.rows[0] || null;
}
async function setPending(chatId, stage, waId, name, draft, candidates) {
  await pool.query(
    "insert into pending_sends (chat_id, stage, wa_id, name, draft, candidates, created_at) values ($1,$2,$3,$4,$5,$6,now()) on conflict (chat_id) do update set stage=excluded.stage, wa_id=excluded.wa_id, name=excluded.name, draft=excluded.draft, candidates=excluded.candidates, created_at=now()",
    [chatId, stage, waId || null, name || null, draft || '', candidates ? JSON.stringify(candidates) : null]
  );
}
async function clearPending(chatId) { await pool.query('delete from pending_sends where chat_id=$1', [chatId]); }
function waLabel(waId) { return String(waId || '').split('@')[0]; }

async function sendToCommand(chatId, arg) {
  const list = await allContacts();
  const { name, draft } = splitNameDraft(arg, list);
  if (!name) return 'اكتب اسم الشخص بعد «ابعت لـ»، مثال: ابعت لفاطمة ابعتلها السلام.';
  const matches = await resolveContact(name);
  if (matches.length === 0) {
    return 'مش لاقي حد اسمه «' + name + '» في الجهات اللي عندي. ابعتلي الرقم وأنا أحفظه: «احفظ رقم ' + name + ' 2010xxxxxxxx».';
  }
  if (matches.length > 1) {
    const lines = matches.slice(0, 8).map((c, i) => (i + 1) + ') ' + displayName(c) + ' — ' + waLabel(c.wa_id));
    await setPending(chatId, 'choose', null, name, draft, matches.slice(0, 8).map((c) => ({ wa_id: c.wa_id, name: c.name })));
    return 'لقيت أكتر من واحد بالاسم ده:\n' + lines.join('\n') + '\nقولي رقم الكام (1 أو 2...) ومش هبعت لحد قبل ما توافق.';
  }
  const c = matches[0];
  if (!draft) {
    await setPending(chatId, 'confirm', c.wa_id, c.name, '');
    return 'عايز أبعت لـ ' + displayName(c) + ' (' + waLabel(c.wa_id) + ') إيه بالظبط؟';
  }
  await setPending(chatId, 'confirm', c.wa_id, c.name, draft);
  return 'هبعت لـ ' + displayName(c) + ' (' + waLabel(c.wa_id) + ') النص ده:\n\n«' + draft + '»\n\nأيوه أبعته؟';
}
async function confirmSend(chatId) {
  const p = await getPending(chatId);
  if (!p) return 'مفيش حاجة مستنية الإرسال.';
  if (!p.draft) return 'مفيش نص محدد. اكتب: ابعت لـ' + (p.name || '') + ' النص.';
  try {
    await send(p.wa_id, p.draft);
    await clearPending(chatId);
    console.log('[sendto] sent to ' + p.wa_id + ' after confirmation');
    return 'اتبعت لـ ' + (p.name || waLabel(p.wa_id)) + ' (' + waLabel(p.wa_id) + ').';
  } catch (e) {
    console.log('[sendto] failed ' + p.wa_id + ': ' + e.message);
    return 'محاولة الإرسال فشلت: ' + String(e.message).slice(0, 120);
  }
}
async function chooseCandidate(chatId, text) {
  const p = await getPending(chatId);
  const idx = Number(digitsOf(text));
  const cands = (p && p.candidates) || [];
  if (!p || p.stage !== 'choose' || !cands.length) return null;
  if (!idx || idx < 1 || idx > cands.length) return 'اختار رقم من 1 لـ' + cands.length + '.';
  const c = cands[idx - 1];
  if (!p.draft) { await setPending(chatId, 'confirm', c.wa_id, c.name, ''); return 'تمام، ' + c.name + ' (' + waLabel(c.wa_id) + '). عايز أبعتله إيه؟'; }
  await setPending(chatId, 'confirm', c.wa_id, c.name, p.draft);
  return 'هبعت لـ ' + c.name + ' (' + waLabel(c.wa_id) + ') النص ده:\n\n«' + p.draft + '»\n\nأيوه أبعته؟';
}
const YES_WORDS = ['ايوه', 'تمام', 'ابعت', 'ابعتها', 'ابعتو', 'اكيد', 'ok', 'yes', 'confirm'];
const NO_WORDS = ['لا', 'لاء', 'الغاء', 'استني', 'استنى', 'بلاش', 'cancel', 'no'];

async function rulesList() {
  const r = await pool.query('select rule from rules order by id');
  return r.rows.map((x) => x.rule);
}
async function askGemini(chatId, text, autoMode) {
  const rules = (await rulesList()).join('\n') || '(مفيش)';
  const autoSys = [
    'إنت خالد، المساعد الشخصي لمحمد شريف إسماعيل، وبترد على واتساب بالنيابة عنه.',
    'مهمتك ترد على اللي بيكلمه رد مفيد ومختصر، زي مساعد شخصي محترم بيعرف شغله. رد على السؤال نفسه.',
    'سطر الترحيب بيتكتب تلقائيًا قبلك في أول رسالة، فمتكتبش تحية ولا تعرّف بنفسك تاني، كمّل على طول.',
    'لو الرسالة فيها فلوس أو دفع أو التزام أو وعد أو موعد ملزم أو بيانات شخصية، متوافقش ومتقولش إنك هتبعت: قول إن ده محمد هو اللي هيرد عليه بنفسه.',
    'متقولش أبدًا إنك بعتت أو بلّغت حد حاجة. إنت بترد في الشات ده بس.',
    'متقولش إنك مش قادر تبعت رسايل ولا تحكي عن نفسك كبوت — إنت بتساعد هنا وخلاص.',
    'رد بالمصري، جملة أو اتنين، من غير مقدمات.',
    'قواعد إضافية من محمد (نفّذها زي ما هي، واللي فوق أهم):',
    rules,
  ].filter(Boolean).join('\n');
  const sys = autoMode ? autoSys : [
    'انت المساعد الشخصي لصاحب هذا الرقم على واتساب، وبترد بالنيابة عنه.',
    'إسمك خالد. إنت المساعد الشخصي لمحمد شريف إسماعيل. متقولش إنك محمد أبدًا، ومتتصرفش كأنك هو.',
    'من أول رسالة لازم تكون واضح إنك مساعد آلي (بوت) بيشتغل بالنيابة عنه. متقولش أبدًا إنك هو، ومتدّعيش إنك إنسان.',
    'أي حاجة فيها التزام أو فلوس أو دفع أو وعود أو مواعيد ملزمة أو بيانات شخصية: متردّيش عليها بنفسك، قول إنك هتنقلها له وهو هيرد بنفسه.',
    'بترد بس على اللي وصلك، مبتدأش كلام مع حد. رد بالمصري، جملة أو اتنين قصار، ودود ومحترم.',
    'مهم جدًا: متقولش أبدًا إنك بعتت أو بلّغت أو وصلت رسالة لحد، ومتقولش «هبلغه» أو «بلغته» أو «هيتابع معاك». إنت مش بتقدر تبعت لحد تاني خالص. لو حد طلب منك تبعت رسالة، قول بصراحة إنك مش بتقدر تبعت لحد، وإن صاحب الرقم هو اللي يبعت بنفسه.',
    'لو اللي بيكلمك هو صاحب الرقم نفسه وطلب يبعت لحد، قول له يكتب: ابعت لـ<الاسم> <النص>.',
    'لو الرسالة مش واضحة اسأل سؤال توضيحي واحد بس.',
    'قواعد إضافية من صاحب الرقم (نفّذها زي ما هي، واللي فوق أهم):',
    rules,
  ].filter(Boolean).join('\n');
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

const ACK = ['مش متأكد إنك قصدك', 'تمام، شغلت الخدمة', 'تمام، قفلت الخدمة', 'الخدمة', 'اكتب اسم الشخص', 'هبعت لـ', 'مش لاقي حد', 'لقيت أكتر من واحد', 'اتبعت لـ', 'لغيت الإرسال', 'مفيش حاجة مستنية', 'محاولة الإرسال فشلت', 'القواعد الحالية', 'مفيش قواعد مسجلة', 'مسحت كل القواعد', 'تمام، سجلت القاعدة', 'وقفت الردود', 'شغلت الردود', 'معلش، حصلت مشكلة'];
// بيرجع null لو الرسالة مش أمر (يعني كلام عادي)
function parseCommand(text) {
  const t = (text || '').trim();
  const low = t.toLowerCase();
  if (/^(القواعد|قواعدي|rules|list)$/.test(low)) return { kind: 'list' };
  if (/^(امسح القواعد|مسح القواعد|clear rules|reset)$/.test(low)) return { kind: 'clear' };
  const nt = norm(t);
  if (/^(الحاله|حالتك|status)$/.test(nt)) return { kind: 'status' };

  const t2 = t.replace(/^(?:بص|طيب|تمام|ممكن|لو سمحت|بليز|please|يا سيدي|يا باشا)[\s،,]+/i, '').trim();
  const sendM = t2.match(/^(?:[اأإ]?بعت|[اأإ]?رسل|[اأإ]?بعتل)\s*ل\s*(?:ـ)?\s*([\s\S]+)$/);
  if (sendM && sendM[1].trim()) return { kind: 'send', arg: sendM[1].trim() };
  const saveM = t.match(/^(?:احفظ|سجل)\s*(?:رقم)?\s+([\s\S]+?)\s+([+\d][\d\s+-]{7,})$/);
  if (saveM) return { kind: 'save', name: saveM[1].trim(), number: saveM[2].trim() };
  if (/^(?:[اأإ]?بعتل(?:ه|ها|هم))\s*([\s\S]*)$/.test(t2)) return { kind: 'needsname' };
  if (/^(جهاتي|جهات الاتصال|contacts)$/.test(norm(t))) return { kind: 'contacts' };
  const m = t.match(/^(?:اضف|أضف|add)\s+([\s\S]+)$/i);
  if (m && m[1].trim()) return { kind: 'add', arg: m[1].trim() };
  return null;
}

// تصنيف نية رسايل «رسائله لنفسه»: بالموديل أولًا، وبكلمات مفتاحية لو الموديل فشل
const START_STEMS = /^(شغل|اشغل|أشغل|شغلي|ابدأ|ابدا|فعل|فعّل|غطي|غطّي|خد بالك|اتولى|تولى|ركب|انزل)/;
const STOP_STEMS = /^(قفل|اقفل|أقفل|اقفلي|وقف|بطّل|بطل|رجعت|خلصت|سيبها|الغي|ألغي|انهي|انتهي)/;
function keywordIntent(nt) {
  const words = nt.split(' ').filter(Boolean).length;
  if (words > 6) return null;
  if (START_STEMS.test(nt)) return 'start';
  if (STOP_STEMS.test(nt)) return 'stop';
  return null;
}
async function classifyIntent(text) {
  const nt = norm(text);
  const kw = keywordIntent(nt);
  if (kw) return { intent: kw, confidence: 1, via: 'keyword' };
  try {
    const sys = 'إنت بتصنّف رسالة كتبها صاحب الرقم في «رسائله لنفسه» (شات مع نفسه) للبوت بتاعه. الصنف واحد من: '
      + 'start (بيطلب منك ترد عنه على الناس / تبدأ تغطي عنه)، '
      + 'stop (بيطلب منك تبطّل ترد عنه / رجع هو بنفسه)، '
      + 'status (بيسأل عن حالة الخدمة شغالة ولا لأ)، '
      + 'chat (أي كلام تاني: سؤال، طلب، كلام عادي). '
      + 'رجّع JSON بس بالشكل ده: {"intent":"start|stop|status|chat","confidence":0.0} — من غير أي كلام تاني.';
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { maxOutputTokens: 40, temperature: 0 } }),
    });
    const j = await r.json();
    const out = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((p) => p.text).join(' ').trim();
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('no json: ' + out.slice(0, 80));
    const d = JSON.parse(m[0]);
    const intent = ['start', 'stop', 'status', 'chat'].includes(d.intent) ? d.intent : 'chat';
    const confidence = Math.max(0, Math.min(1, Number(d.confidence) || 0));
    return { intent, confidence, via: 'model' };
  } catch (e) {
    console.log('[intent] classifier failed: ' + e.message);
    return { intent: 'chat', confidence: 0, via: 'error' };
  }
}

async function rulesCommand(cmd, chatId) {
  if (cmd.kind === 'list') {
    const rs = await rulesList();
    return rs.length ? 'القواعد الحالية:\n' + rs.map((x, i) => (i + 1) + '. ' + x).join('\n') : 'مفيش قواعد مسجلة لحد دلوقتي.';
  }
  if (cmd.kind === 'clear') { await pool.query('delete from rules'); return 'مسحت كل القواعد.'; }
  if (cmd.kind === 'busy_on') {
    await setSetting('cover', '1');
    await pool.query('delete from cover_intro');
    console.log('[cover] on');
    return 'تمام، شغلت الخدمة. هبعتلك هنا كل واحد يكتبلك، وإيه اللي هرد بيه، وبعدها هبعته له على طول. لو بعتت أي رسالة في آخر ' + Math.round(WINDOW_MS / 60000) + ' دقايق مش هرد عنك. تقفلها بـ«اقفل الخدمة».';
  }
  if (cmd.kind === 'busy_off') {
    await setSetting('cover', '0');
    const n = pendingChats.size;
    pendingChats.clear();
    console.log('[cover] off, cleared ' + n + ' pending');
    return 'تمام، قفلت الخدمة. مش برد عنك على حد.' + (n ? ' ولغيت ' + n + ' رد كان مستني.' : '');
  }
  if (cmd.kind === 'status') {
    const b = await coverOn();
    return b ? 'الخدمة شغالة. أي رسالة جاية هبعتلك هنا اللي كتبها والرد، وبعدها هبعته له.' : 'الخدمة مقفولة. مش برد عنك على حد. تشغلها بـ«شغل الخدمة».';
  }
  if (cmd.kind === 'pause') {
    await setSetting('paused', '1');
    const n = pendingChats.size;
    pendingChats.clear();
    console.log('[pause] cleared ' + n + ' pending');
    return 'وقفت الردود.' + (n ? ' ولغيت ' + n + ' رد كان مستني.' : '');
  }
  if (cmd.kind === 'resume') { await setSetting('paused', '0'); return 'شغلت الردود.'; }
  if (cmd.kind === 'add') { await pool.query('insert into rules (rule) values ($1)', [cmd.arg]); return 'تمام، سجلت القاعدة: ' + cmd.arg; }
  if (cmd.kind === 'send') return await sendToCommand(chatId, cmd.arg);
  if (cmd.kind === 'needsname') return 'اكتب اسم الشخص: «ابعت لـ<الاسم> <النص>»، أو «احفظ رقم <الاسم> 2010xxxxxxxx» الأول.';
  if (cmd.kind === 'contacts') {
    const list = await allContacts();
    if (!list.length) return 'مفيش جهات اتصال عندي لسه. سجل واحدة: «احفظ رقم ماما 2010xxxxxxxx».';
    return 'الجهات اللي عندي (' + list.length + '):\n' + list.slice(0, 40).map((c) => '• ' + displayName(c) + ' — ' + waLabel(c.wa_id)).join('\n');
  }
  if (cmd.kind === 'save') {
    const d = digitsOf(cmd.number);
    if (d.length < 10) return 'الرقم ده مش كامل. اكتبه بالكود الدولي، مثال: 201012345678.';
    await pool.query("insert into contacts (wa_id, name, source) values ($1,$2,'saved') on conflict (wa_id) do update set name=excluded.name, source='saved', updated_at=now()", [d + '@c.us', cmd.name]);
    return 'حفظت: ' + cmd.name + ' — ' + d;
  }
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

async function markMe(chatId) {
  await pool.query('insert into chat_activity (chat_id, last_me_at) values ($1, now()) on conflict (chat_id) do update set last_me_at=now()', [chatId]);
}
function selfChatId() { for (const id of OWN_IDS) if (String(id).endsWith('@lid')) return String(id); return OWN; }
// آخر لحظة بعت فيها هو أي رسالة في أي شات (أي fromMe)
let activityAt = Date.now();
const pendingChats = new Map();
async function coverOn() { return (await getSetting('cover', '0')) === '1'; }

function queueIncoming(chatId, text, kind, name) {
  if (pendingChats.has(chatId)) console.log('[cover] replaced pending for ' + chatId);
  pendingChats.set(chatId, { text, kind, name, incomingAt: Date.now() });
  console.log('[cover] queued ' + chatId + ' | quiet ' + Math.round((Date.now() - activityAt) / 1000) + 's of ' + Math.round(WINDOW_MS / 1000) + 's');
}

async function coverTick() {
  try {
    if (!(await coverOn())) return;
    if (pendingChats.size === 0) return;
    if (Date.now() - activityAt < WINDOW_MS) return;
    for (const [chatId, job] of [...pendingChats.entries()]) {
      pendingChats.delete(chatId);
      await handlePending(chatId, job).catch((e) => console.error('[cover]', e.message));
    }
  } catch (e) {
    console.error('[cover] tick', e.message);
  }
}

async function handlePending(chatId, job) {
  if (!(await coverOn())) { console.log('[cover] off, dropping ' + chatId); return; }
  const r = await pool.query('select last_me_at from chat_activity where chat_id=$1', [chatId]);
  const lastMe = r.rows.length && r.rows[0].last_me_at ? new Date(r.rows[0].last_me_at).getTime() : 0;
  if (lastMe > job.incomingAt) { console.log('[cover] he answered himself, staying silent ' + chatId); return; }
  let body;
  if (!job.text) body = 'معلش، مش بقدر أفتح المرفقات أو الستيكرز، فمش هقدر أرد على المحتوى ده.';
  else body = await askGemini(chatId, job.text, true);
  const label = (job.name || waLabel(chatId)) + ' (' + waLabel(chatId) + ')';
  await send(selfChatId(), '📩 من ' + label + ':\n«' + (job.text || '(مرفق)') + '»\n\nهرد عليه بـ:\n«' + body + '»');
  const first = await pool.query('insert into cover_intro (chat_id) values ($1) on conflict do nothing returning chat_id', [chatId]);
  const withIntro = first.rowCount === 1;
  const reply = withIntro ? IDENTITY + '\n' + body : body;
  await send(chatId, reply);
  await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [chatId, 'assistant', reply]);
  console.log('[cover] sent to ' + chatId + ' | quiet ' + Math.round((Date.now() - activityAt) / 1000) + 's | intro=' + withIntro);
}

async function handleMessage(p) {
  const chatId = p.from, text = (p.body || '').trim(), waId = p.id, fromMe = !!p.fromMe, source = p.source;
  if (!chatId || !waId) return;
  if (!(await seen(waId))) return;
  if (chatId.endsWith('@g.us')) return;
  const pushName = p.pushName || (p._data && (p._data.pushName || p._data.notify)) || '';
  if (!fromMe && pushName && !chatId.endsWith('@broadcast') && !chatId.endsWith('@newsletter')) await learnContact(chatId, pushName).catch(() => {});
  const isSelf = fromMe && OWN_IDS.has(chatId);

  if (fromMe && !isSelf) {
    activityAt = Date.now();
    await markMe(chatId).catch(() => {});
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
    const pend = await getPending(chatId);
    if (pend) {
      const n = norm(text);
      if (YES_WORDS.includes(n)) { await send(chatId, await confirmSend(chatId)); return; }
      if (NO_WORDS.includes(n)) { await clearPending(chatId); await send(chatId, 'لغيت الإرسال.'); return; }
      if (pend.stage === 'choose' && /^[\d\s]+$/.test(text.trim())) {
        const r = await chooseCandidate(chatId, text);
        if (r) { await send(chatId, r); return; }
      }
    }
    const cmd = parseCommand(text);
    if (cmd) {
      const reply = await rulesCommand(cmd, chatId);
      await send(chatId, reply);
      console.log('[self] command ' + cmd.kind + ' handled');
      return;
    }
    const cls = await classifyIntent(text);
    console.log('[self] intent=' + cls.intent + ' conf=' + cls.confidence + ' via=' + cls.via);
    if (cls.intent !== 'chat' && cls.confidence >= 0.7) {
      const reply = await rulesCommand({ kind: cls.intent === 'start' ? 'busy_on' : (cls.intent === 'stop' ? 'busy_off' : 'status') }, chatId);
      await send(chatId, reply);
      console.log('[self] intent handled: ' + cls.intent);
      return;
    }
    if (cls.intent !== 'chat') {
      await send(chatId, 'مش متأكد إنك قصدك أشغّل الرد عنك ولا لأ. لو أيوه اكتب «شغل الخدمة»، ولو قصدك تبطّله اكتب «اقفل الخدمة».');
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

  // رسالة داخلة من حد تاني (مش هو، مش جروب، مش قناة)
  if (OWN_IDS.has(chatId)) return;
  if (chatId.endsWith('@broadcast') || chatId.endsWith('@newsletter')) return;
  const kind = String(p.type || '');
  const isMedia = !text && ['image', 'video', 'ptt', 'audio', 'document', 'sticker', 'location', 'vcard'].includes(kind);
  if (!text && !isMedia) return;
  if (ALLOW_CHATS.length && !ALLOW_CHATS.includes(chatId)) { console.log('[skip] chat not in allow list: ' + chatId); return; }
  if (await coverOn()) {
    if (text) await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3)', [chatId, 'user', text]);
    queueIncoming(chatId, text, kind, pushName);
    return;
  }
  console.log('[skip] busy mode off, not replying to ' + chatId);
  if (SELF_CHAT_ONLY) { console.log('[skip] self-chat-only mode, ignoring chat: ' + chatId); return; }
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
    getSetting('cover', '0').then((b) => console.log('[app] cover mode: ' + b + ' | activity window ' + Math.round(WINDOW_MS / 1000) + 's')).catch(() => {});
    setInterval(() => { coverTick(); }, 30000);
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
    loadOwnIds().catch(() => {});
    setInterval(() => { loadOwnIds().catch(() => {}); }, 10 * 60 * 1000);
  }))
  .catch((e) => { console.error('[app] startup failed', (e && (e.stack || e.message)) || String(e)); process.exit(1); });
