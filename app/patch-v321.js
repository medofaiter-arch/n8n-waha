// ===== v321: صف واحد لكل رسالة + سبب صريح للشات المقفول + تنظيف الأسطر القديمة =====
console.log('[app] build: v321-cleanrows');
const v321Build = 'v321-cleanrows';
const V321_ALLOW = new Set(['201030703861@c.us', '262921271693459@lid']);
const V321_RECENT = new Map();
const v321AuditBase = audit;
audit = async function (chatId, text, kind, reason) {
  try {
    const c = String(chatId || '');
    const k = String(kind || '');
    const body = String(text || '').slice(0, 200);
    const key = c + '|' + k + '|' + body;
    const last = V321_RECENT.get(key);
    if (last && Date.now() - last < 8000) {
      console.log('[v321] duplicate audit row skipped chat=' + c + ' kind=' + k);
      return null;
    }
    V321_RECENT.set(key, Date.now());
    if (V321_RECENT.size > 500) V321_RECENT.clear();
    if (k === 'no_reply' && V321_ALLOW.has(c)) {
      let on = true;
      try { on = await isChatOn(c); } catch (e) {}
      if (!on) {
        console.log('[v321] closed chat row chat=' + c);
        return v321AuditBase(chatId, text, 'blocked_chat_off', 'v321 chat switch is off (allowed number, chat closed)');
      }
    }
  } catch (e) { console.log('[v321] audit wrap failed: ' + String((e && e.message) || e)); }
  return v321AuditBase(chatId, text, kind, reason);
};
try {
  const v321NoteBase = noteUserQ;
  noteUserQ = function (chatId, text) {
    try {
      const c = String(chatId || '');
      pool.query('delete from pending_sends where chat_id=$1', [c])
        .then((r) => { if (r && r.rowCount) console.log('[v321] cleared ' + r.rowCount + ' stale pending sends chat=' + c); })
        .catch((e) => console.log('[v321] pending clear failed: ' + String(e && e.message).slice(0, 50)));
    } catch (e) { console.log('[v321] pending purge failed: ' + String((e && e.message) || e)); }
    return v321NoteBase(chatId, text);
  };
  console.log('[v321] stale pending sends cleared on each new message');
} catch (e) { console.log('[v321] noteIncoming wrap failed: ' + String((e && e.message) || e)); }
console.log('[v321] one row per message + explicit closed-chat reason');
