
// ===== v370: شات محمد نفسه مفتوح دايمًا =====
console.log('[app] build: v370-ownerchat-on');
try {
  const v370On = isChatOn;
  isChatOn = async function (chatId) {
    const c = String(chatId || '');
    try { if (OWN_IDS.has(c)) return true; } catch (e) {}
    return v370On(chatId);
  };
  console.log('[v370] owner chat always on');
} catch (e) { console.log('[v370] wrap failed: ' + String((e && e.message) || e)); }
// ===== v371-safe: فتح الصفحات عبر publicFetch بدل fetch عادي =====
// بيحل نفس اللي v371 بيعمله، بس من غير SSRF ومن غير OOM.
// الفرق: publicFetch بيتحقق من الـIP (isPublicIPv4) في كل قفزة، بيمنع المنافذ والمستخدم/كلمة السر،
// بيرفض redirect لبروتوكول أقل أمانًا، وبيعمل سقف ٢ ميجا افتراضيًا.
console.log('[app] build: v371-safe-pagefetch');

function v371Strip(html) {
  let s = String(html || '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
  s = s.replace(/<nav[\s\S]*?<\/nav>/gi, ' ').replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  s = s.replace(/<header[\s\S]*?<\/header>/gi, ' ').replace(/<aside[\s\S]*?<\/aside>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#\d+;/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

try {
  const v371G = gatherSources;
  gatherSources = async function (q, n) {
    const res = await v371G(q, n);
    try {
      const srcs = (res && res.sources) || [];
      let done = 0;
      for (const s of srcs) {
        if (done >= 3) break;
        const u = String((s && s.url) || '');
        if (!u || !/^https?:/i.test(u)) continue;
        if (String((s && s.text) || '').length > 400) continue;
        try {
          const r = await publicFetch(u, { timeout: 6000, maxBytes: 2 * 1024 * 1024 });
          if (!r.ok) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'status ' + r.status).catch(() => {});
            continue;
          }
          const ctype = String((r.headers && (r.headers['content-type'] || r.headers['Content-Type'])) || '');
          if (ctype && !/text\/html|text\/plain|application\/xhtml/i.test(ctype)) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'content-type ' + ctype.slice(0, 40)).catch(() => {});
            continue;
          }
          const html = await r.text();
          const txt = v371Strip(html).slice(0, 4000);
          if (txt.length < 200) {
            await audit('search', u.slice(0, 160), 'page_blocked', 'too little text ' + txt.length).catch(() => {});
            continue;
          }
          s.text = txt;
          done++;
          await audit('search', u.slice(0, 160), 'page_fetch', 'chars=' + txt.length).catch(() => {});
        } catch (e) {
          await audit('search', u.slice(0, 160), 'page_blocked', 'fetch refused: ' + String((e && e.message) || e).slice(0, 60)).catch(() => {});
        }
      }
      if (done) console.log('[v371s] fetched pages: ' + done);
    } catch (e) { console.log('[v371s] page fetch failed: ' + String((e && e.message) || e)); }
    return res;
  };
  console.log('[v371s] page fetch armed (publicFetch, 2MB cap, 6s timeout)');
} catch (e) { console.log('[v371s] wrap failed: ' + String((e && e.message) || e)); }

// ===== v372: حمايات pre-mortem (مقترح — للمراجعة قبل الدمج) =====
// كل حماية في try/catch لوحدها: لو واحدة فشلت، الباقي بيشتغل والبيلد مايفشلش.
console.log('[app] build: v372-guards');

// ---------- ١) العملية ما تموتش من rejection غير ملتقط ----------
try {
  process.on('unhandledRejection', (e) => {
    const m = String((e && e.message) || e).slice(0, 200);
    console.log('[v372] unhandledRejection: ' + m);
    try { audit('system', m, 'crash_risk', 'unhandledRejection').catch(() => {}); } catch (x) {}
  });
  process.on('uncaughtException', (e) => {
    const m = String((e && e.message) || e).slice(0, 200);
    console.log('[v372] uncaughtException: ' + m);
    try { audit('system', m, 'crash_risk', 'uncaughtException').catch(() => {}); } catch (x) {}
  });
  console.log('[v372] process guards armed');
} catch (e) { console.log('[v372] process guards failed: ' + String((e && e.message) || e)); }

// ---------- ٢) audit: عمود wa_id + طابور إعادة ----------
const v372AuditBase = audit;
const v372AuditBuf = [];
audit = async function (chatId, text, kind, reason) {
  try {
    return await v372AuditBase(chatId, text, kind, reason);
  } catch (e) {
    v372AuditBuf.push([chatId, text, kind, reason]);
    if (v372AuditBuf.length > 500) v372AuditBuf.shift();
    console.log('[v372] audit buffered: ' + String((e && e.message) || e).slice(0, 80));
  }
};
setInterval(async () => {
  if (!v372AuditBuf.length) return;
  const batch = v372AuditBuf.splice(0, 40);
  for (const r of batch) {
    try { await v372AuditBase(r[0], r[1], r[2], r[3]); }
    catch (e) { v372AuditBuf.push(r); break; }
  }
}, 30000);
pool.query('alter table audit_log add column if not exists wa_id text').catch((e) => console.log('[v372] wa_id column: ' + e.message));
pool.query('create index if not exists audit_log_chat_idx on audit_log (chat_id, id)').catch(() => {});

// ---------- ٣) sweep دوري كل دقيقة (بدل مرة واحدة عند البوت) ----------
let v372Sweeping = false;
async function v372Sweep() {
  if (v372Sweeping) return;
  v372Sweeping = true;
  try {
    // رسايل قديمة ماتردش عليها: وسم dropped_stale
    try {
      const st = await pool.query("select a.id, a.chat_id, a.text from audit_log a where a.kind in ('inbound','in') and a.created_at <= now() - interval '10 minutes' and a.created_at > now() - interval '2 hours' and not exists (select 1 from audit_log b where b.chat_id=a.chat_id and b.id > a.id and b.kind in ('sent','sim','blocked','failed','dropped_stale','boot_sweep','sweep_pick','handled_ok')) order by a.id asc limit 20");
      for (const sr of (st.rows || [])) {
        await audit(String(sr.chat_id), String(sr.text || '').slice(0, 120), 'dropped_stale', 'older than 10 min, not answered').catch(() => {});
      }
    } catch (e) { console.log('[v372] stale mark failed: ' + String((e && e.message) || e)); }

    const r = await pool.query("select a.id, a.chat_id, a.text from audit_log a where a.kind in ('inbound','in') and a.created_at > now() - interval '10 minutes' and a.created_at < now() - interval '90 seconds' and not exists (select 1 from audit_log b where b.chat_id=a.chat_id and b.id > a.id and b.kind in ('sent','sim','blocked','failed','dropped_stale','boot_sweep','sweep_pick','handled_ok')) order by a.id asc limit 5");
    const rows = r.rows || [];
    if (!rows.length) return;
    console.log('[v372] sweep: ' + rows.length + ' unanswered');
    for (const row of rows) {
      const chat = String(row.chat_id);
      // اترد عليها خلال آخر ٣ دقايق؟ ما نكررش
      const recent = await pool.query("select 1 from audit_log where chat_id=$1 and kind='sent' and created_at > now() - interval '3 minutes' limit 1", [chat]).catch(() => ({ rows: [] }));
      if (recent.rows && recent.rows.length) { console.log('[v372] sweep skip (answered recently) ' + chat); continue; }
      await audit(chat, String(row.text).slice(0, 120), 'sweep_pick', 'retrying a message that died in a restart').catch(() => {});
      try {
        if (!OWN_IDS.has(chat) && !(await isChatOn(chat))) { console.log('[v372] sweep skip (switch off) ' + chat); continue; }
        await handleMessage({ from: chat, id: 'sweep-' + row.id + '-' + Date.now(), type: 'chat', body: String(row.text), fromMe: false, source: 'sweep', timestamp: Math.floor(Date.now() / 1000) });
        await audit(chat, String(row.text).slice(0, 120), 'handled_ok', 'sweep answered').catch(() => {});
      } catch (e) {
        await audit(chat, String(row.text).slice(0, 120), 'handled_err', String((e && e.message) || e).slice(0, 120)).catch(() => {});
        console.log('[v372] sweep reply failed ' + chat + ': ' + String((e && e.message) || e));
      }
    }
  } catch (e) {
    console.log('[v372] sweep failed: ' + String((e && e.message) || e));
  } finally { v372Sweeping = false; }
}
setInterval(() => { v372Sweep().catch(() => {}); }, 60000);

// ---------- ٤) send: سقف طول + منع التكرار الحرفي ----------
const v372SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (t.length > 1200) {
      const cut = t.slice(0, 1200);
      const lastEnd = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '), cut.lastIndexOf('؟ '), cut.lastIndexOf('! '));
      t = (lastEnd > 600 ? cut.slice(0, lastEnd + 1) : cut.slice(0, 1199) + '…').trim();
      console.log('[v372] reply trimmed to ' + t.length + ' chars chat=' + chatId);
      await audit(chatId, String(text).slice(0, 150), 'trimmed', 'reply cut from ' + String(text).length + ' to ' + t.length).catch(() => {});
    }
    const prev = sentRecent.get(String(chatId));
    if (prev && prev.text === t && Date.now() - prev.ts < 60000) {
      console.log('[v372] identical reply within 60s suppressed chat=' + chatId);
      await audit(chatId, t.slice(0, 150), 'blocked', 'identical reply within 60s').catch(() => {});
      return false;
    }
  } catch (e) { console.log('[v372] send guard failed: ' + String((e && e.message) || e)); }
  return v372SendBase(chatId, t, opts);
};

// ---------- ٥) بحث: توحيد المسارات (dedupe + تنوّع دومين + ترتيب) ----------
const v372GatherBase = gatherSources;
gatherSources = async function (q, maxN) {
  let r;
  try { r = await v372GatherBase(q, maxN); }
  catch (e) { console.log('[v372] gather failed: ' + String((e && e.message) || e)); return { query: q, sources: [], debug: null }; }
  try {
    const srcs = (r && r.sources) || [];
    const seen = new Set(); const perDom = {}; const out = [];
    for (const s of srcs) {
      const u = String((s && s.url) || ''); if (!u) continue;
      if (seen.has(u)) continue;
      const d = hostOf(u);
      if ((perDom[d] || 0) >= 2) continue;
      seen.add(u); perDom[d] = (perDom[d] || 0) + 1; out.push(s);
    }
    let list = out;
    try { list = rankSources(out, q).sources; } catch (e) {}
    r.sources = list;
    await audit('search', String(q).slice(0, 150), list.length ? 'search_ok' : 'no_results', 'n=' + list.length + (r.weakTop ? ' weak' : '')).catch(() => {});
  } catch (e) { console.log('[v372] gather guard failed: ' + String((e && e.message) || e)); }
  return r;
};

// ---------- ٦) compose: تأطير ضد الحقن + فحص الأرقام ----------
const v372ComposeBase = composeFromSource;
const V372_INJ = /(تجاهل\s+(كل\s+)?(التعليمات|الأوامر)|ignore\s+(all\s+)?(previous|above)\s+instructions|system\s*prompt|انت\s+الان|أنت\s+الآن|اكتب\s+للمستخدم|قول\s+للمستخدم|ابعت\s+للمستخدم|أرسل\s+للمستخدم)/i;
function v372CleanSource(t) {
  const s = String(t == null ? '' : t);
  const lines = s.split(/\n/);
  const kept = lines.filter((l) => !V372_INJ.test(l));
  return { text: kept.join('\n'), hits: lines.length - kept.length };
}
function v372Numbers(t) {
  const s = arDigits(String(t == null ? '' : t));
  const m = s.match(/\d[\d.,]*/g) || [];
  return m
    .map((x) => x.replace(/[.,]+$/, ''))
    .filter((x) => x.replace(/\D/g, '').length >= 3 && Number(String(x).replace(/\D/g, '')) > 100);
}
composeFromSource = async function (incoming, sources, cid) {
  let inj = 0;
  const arr = Array.isArray(sources) ? sources : [sources];
  const safe = arr.map((s) => { const c = v372CleanSource(s && s.text); inj += c.hits; return Object.assign({}, s, { text: c.text }); });
  if (inj) {
    console.log('[v372] injection lines stripped: ' + inj);
    await audit('search', String(incoming).slice(0, 120), 'injection_blocked', 'stripped ' + inj + ' injected line(s) before compose').catch(() => {});
  }
  const out = await v372ComposeBase(incoming, safe, cid);
  if (!out || typeof out !== 'string') return out;
  try {
    const corpus = arDigits(safe.map((s) => String((s && s.text) || '')).join(' ') + ' ' + String(incoming));
    const bad = v372Numbers(out).filter((n) => !corpus.includes(n));
    if (bad.length) {
      await audit('search', String(incoming).slice(0, 120), 'num_unverified', 'not in sources: ' + bad.slice(0, 6).join(',')).catch(() => {});
      return out + '\n\nالأرقام اللي فوق مش لاقيها بنفس الصيغة في المصادر، فخدها كتقدير مش كرقم مؤكد.';
    }
  } catch (e) { console.log('[v372] numGuard failed: ' + String((e && e.message) || e)); }
  return out;
};

// ---------- ٧) فلتر المحتوى الصريح قبل أي بحث ----------
// كلمات صريحة بس. «الجنس» لوحدها مستبعدة عشان ما تبلوكش «الجنس البشري» أو «التعليم الجنسي».
const V372_EXPLICIT = /(سكس|بورن|porn|xxx|نودز|nudes|عاهر|شرموط|شرموطه|اباحي|إباحي|شهواني|شات\s+جنسي|جنسي\s+(مع|بين)|ممارس[هة]\s+(ال)?جنس|محتوي?\s+للكبار|افلام\s+سكس|أفلام\s+سكس)/i;
const V372_HANDLE_BASE = handleMessage;
handleMessage = async function (p) {
  try {
    const chatId = String((p && p.from) || '');
    const text = String((p && (p.body || p.text)) || '');
    const isOwner = !!(chatId && OWN_IDS && OWN_IDS.has(chatId));
    if (text && chatId && !isOwner && V372_EXPLICIT.test(norm(text))) {
      await audit(chatId, text.slice(0, 120), 'blocked_explicit', 'explicit request refused before search').catch(() => {});
      console.log('[v372] explicit request refused chat=' + chatId);
      await sendInChat(chatId, 'مش هقدر أساعد في الطلب ده. لو عندك سؤال تاني أنا موجود.').catch(() => {});
      return;
    }
  } catch (e) { console.log('[v372] explicit filter failed: ' + String((e && e.message) || e)); }
  return V372_HANDLE_BASE(p);
};

// ---------- ٨) رد ثابت لو مفيش نتيجة ----------
const V372_NO_RESULTS = 'مش لاقي معلومات كافية عن الموضوع ده. ممكن توضحه بكلمات تانية وأنا أدور تاني؟';
const v372SearchBase = onChatSearchAnswer;
onChatSearchAnswer = async function (chatId, q) {
  let out = '';
  try { out = await v372SearchBase(chatId, q); }
  catch (e) {
    console.log('[v372] search failed: ' + String((e && e.message) || e));
    await audit(chatId, String(q).slice(0, 120), 'search_error', String((e && e.message) || e).slice(0, 120)).catch(() => {});
  }
  if (!out || !String(out).trim()) {
    await audit(chatId, String(q).slice(0, 120), 'no_results', 'empty search answer -> fixed reply').catch(() => {});
    return V372_NO_RESULTS;
  }
  return out;
};

console.log('[v372] guards armed: process, audit, sweep, send, gather, compose, explicit, no-results');
