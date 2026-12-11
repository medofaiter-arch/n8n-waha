// ===== v316: منع التكرار على السؤال مش على نص الرد =====
console.log('[app] build: v316-dedupbyquestion');
const v316Build = 'v316-dedupbyquestion';
const v316Base = sendInChat;
sendInChat = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let q = '';
  try {
    const lt = (typeof lastTurn === 'function') ? lastTurn(c, 15 * 60 * 1000) : null;
    q = String((lt && (lt.q || lt.lq)) || '').trim();
  } catch (e) {}
  try {
    const lk = LAST_INCHAT.get(c);
    if (lk && q && lk.q && lk.q !== q) {
      console.log('[v316] different question, clearing duplicate guard chat=' + c);
      LAST_INCHAT.delete(c);
    }
  } catch (e) {}
  const r = await v316Base(chatId, text, opts);
  try {
    const after = LAST_INCHAT.get(c);
    if (after && q) after.q = q;
    if (r === false) console.log('[v316] send refused chat=' + c + ' q=' + q.slice(0, 40));
  } catch (e) {}
  return r;
};
console.log('[v316] duplicate guard is per question');
