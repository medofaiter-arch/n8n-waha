// ===== v346: لينكات المصادر: مخفية افتراضيًا، كلها عند الطلب =====
console.log('[app] build: v346-sourcelinks');
async function v346Init() {
  await pool.query('create table if not exists reply_sources (id bigserial primary key, chat_id text not null, asked text, sources text not null, created_at timestamptz default now())');
  console.log('[v346] reply_sources ready');
}
v346Init().catch((e) => console.log('[v346] init failed: ' + String((e && e.message) || e)));
const V346_WANT = /(هات اللينك|هات لينك|اللينك|لينكات|المصادر|مصادر|المصدر|source)/i;
function v346Host(u) { try { return String(u || '').split('/')[2].replace(/^www\./, ''); } catch (e) { return ''; } }
const v346SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const s = (globalThis.search_ok === 1) ? v344Search.get('last') : null;
    const q = String((v335LastUser.get(String(chatId || '')) || {}).t || '');
    const fresh = s && s.at && Date.now() - s.at < 180000 && q && v344Overlap(q, s.q) >= 0.34;
    if (fresh) {
      await pool.query('insert into reply_sources (chat_id, asked, sources) values ($1,$2,$3)', [String(chatId), String(q).slice(0, 300), JSON.stringify(s.urls || [])]).catch(() => {});
      const asked = V346_WANT.test(q);
      if (!asked) {
        t = t.replace(/https?:\/\/[^\s\u0600-\u06FF]+/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
        const hosts = (s.urls || []).map(v346Host).filter(Boolean);
        if (/المصادر/i.test(t)) {
          t = t.replace(/المصادر:[\s\S]*$/, 'المصادر: ' + Array.from(new Set(hosts)).slice(0, 5).join(' · '));
        } else if (hosts.length) {
          t = t.replace(/\s+$/, '') + '\n\nالمصادر: ' + Array.from(new Set(hosts)).slice(0, 5).join(' · ');
        }
        console.log('[v346] links hidden, domains shown (' + hosts.length + ')');
      } else {
        console.log('[v346] user asked for links -> full list (' + (s.urls || []).length + ')');
      }
    }
  } catch (e) { console.log('[v346] source handling failed: ' + String((e && e.message) || e)); }
  return v346SendBase(chatId, t, opts);
};
console.log('[v346] source link policy armed');
