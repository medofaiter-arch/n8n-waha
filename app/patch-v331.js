// ===== v331: ملخص ذاكرة لكل شات بعزل تام =====
console.log('[app] build: v331-chatsum');
async function v331Init() {
  await pool.query('create table if not exists chat_summaries (chat_id text primary key, summary text not null, msg_count int not null default 0, updated_at timestamptz default now())');
  console.log('[v331] chat_summaries ready');
}
v331Init().catch((e) => console.log('[v331] init failed: ' + String((e && e.message) || e)));
async function v331Who(chatId) {
  try { const r = await pool.query('select push_name from people where wa_id=$1', [String(chatId)]); return (r.rows[0] && r.rows[0].push_name) || ''; } catch (e) { return ''; }
}
async function v331SummaryFor(chatId) {
  try { const r = await pool.query('select summary from chat_summaries where chat_id=$1', [String(chatId)]); return (r.rows[0] && r.rows[0].summary) || ''; } catch (e) { return ''; }
}
async function v331Build(chatId) {
  const tot = (await pool.query("select count(*)::int n from messages where chat_id=$1 and role in ('user','assistant')", [chatId])).rows[0].n;
  const cur = (await pool.query('select msg_count, summary from chat_summaries where chat_id=$1', [chatId])).rows[0];
  const done = cur ? Number(cur.msg_count) || 0 : 0;
  if (tot - done < 24) return;
  const rows = (await pool.query("select role, content from messages where chat_id=$1 and role in ('user','assistant') order by id desc limit 60", [chatId])).rows.reverse();
  if (rows.length < 8) return;
  const who = await v331Who(chatId);
  const prev = cur && cur.summary ? String(cur.summary) : '';
  const transcript = rows.map((m) => (m.role === 'user' ? 'هو: ' : 'ليث: ') + String(m.content).slice(0, 600)).join('\n');
  const sys = [
    'إنت بتكتب ملخص ذاكرة لمحادثة واتساب واحدة بس، بالمصري.',
    'الملخص ده هيتقرا بعدين عشان ليث يفتكر المحادثة دي لوحدها.',
    'اكتب: مين اللي بيتكلم، المواضيع، الحقائق الثابتة عنه، الوعود والمواعيد، وأسلوب كلامه.',
    'قيود: 600 توكن بالكتير (حوالي 300 كلمة). ممنوع أي معلومة من محادثة تانية وممنوع التخمين. متكتبش حاجة عن محمد ولا عن أي شات تاني.',
    'ابدأ بسطر «الشخص: <الاسم أو الرقم>» وبعدين نقاط قصيرة.',
  ].join('\n');
  const user = 'المحادثة (' + chatId + (who ? ' — ' + who : '') + '):\n' + transcript + (prev ? '\n\nالملخص القديم (حدّثه، متكررش):\n' + prev : '');
  const out = await geminiText(sys, user, 900);
  if (!out || out.length < 40) { console.log('[v331] empty summary for ' + chatId); return; }
  const summ = out.slice(0, 2400);
  await pool.query('insert into chat_summaries (chat_id, summary, msg_count, updated_at) values ($1,$2,$3,now()) on conflict (chat_id) do update set summary=excluded.summary, msg_count=excluded.msg_count, updated_at=now()', [chatId, summ, tot]);
  await audit(chatId, summ.slice(0, 120), 'chat_summary', 'msgs=' + tot + ' len=' + summ.length);
  console.log('[v331] summary ' + chatId + ' at ' + tot + ' msgs (' + summ.length + ' chars)');
}
let v331Busy = false;
async function v331Sweep() {
  if (v331Busy) return;
  v331Busy = true;
  try {
    const rows = (await pool.query("select chat_id, count(*)::int n from messages where role in ('user','assistant') group by chat_id")).rows;
    for (const r of rows) {
      if (Number(r.n) < 24) continue;
      try { await v331Build(r.chat_id); } catch (e) { console.log('[v331] build failed ' + r.chat_id + ': ' + String((e && e.message) || e)); }
    }
  } catch (e) { console.log('[v331] sweep failed: ' + String((e && e.message) || e)); } finally { v331Busy = false; }
}
setTimeout(() => { v331Sweep().catch(() => {}); }, 60000);
const v331Timer = setInterval(() => { v331Sweep().catch(() => {}); }, 5 * 60 * 1000);
if (v331Timer.unref) v331Timer.unref();
const v331Ask = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  let block = '';
  try {
    const s = await v331SummaryFor(chatId);
    const who = await v331Who(chatId);
    const bits = ['اللي بتكلمه في المحادثة دي: ' + (who ? who + ' (' + chatId + ')' : String(chatId)) + '.'];
    if (s) bits.push('ملخص المحادثة دي مع الشخص ده (خاص بالشات ده لوحده، ممنوع تستخدمه أو تذكره في أي شات تاني):\n' + s);
    block = bits.join('\n');
  } catch (e) { console.log('[v331] prompt block failed: ' + String((e && e.message) || e)); }
  const merged = [extra, block].filter(Boolean).join('\n');
  return v331Ask(chatId, text, mode, merged, modelName);
};
try {
  server.prependListener('request', async (req, res) => {
    try {
      if (!req.url || req.url.indexOf('/admin/summaries') !== 0) return;
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/admin/summaries') return;
      const tok = String(process.env.ADMIN_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
      const only = String(u.searchParams.get('chat') || '');
      const r = await pool.query('select chat_id, msg_count, updated_at, summary from chat_summaries order by updated_at desc limit 30');
      const rows = r.rows.filter((x) => !only || x.chat_id === only);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ count: rows.length, rows: rows }, null, 1));
    } catch (e) {
      try { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: String((e && e.message) || e) })); } catch (x) {}
    }
  });
  console.log('[v331] /admin/summaries armed');
} catch (e) { console.log('[v331] endpoint failed: ' + String((e && e.message) || e)); }
console.log('[v331] per-chat summaries armed');
