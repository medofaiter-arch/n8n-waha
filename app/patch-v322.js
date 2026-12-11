// ===== v322: رد واحد لكل رسالة (منع سطر البدء) + dedup بالـmessage id + تحية مش أخبار =====
console.log('[app] build: v322-onereply');
const v322Build = 'v322-onereply';
const V322_ACK = /^(ببحث وأرجعلك|بدور على|بدور علي|هجيبلك الخلاصة|بجهزلك|ثانية وأجيبلك)/;
const V322_SEEN = new Map();
const v322SendBase = send;
send = async function (chatId, text, opts) {
  const t = String(text == null ? '' : text).trim();
  try {
    if (V322_ACK.test(t)) {
      console.log('[v322] ack suppressed chat=' + chatId + ' | ' + t.slice(0, 50));
      try { await audit(chatId, t, 'ack_suppressed', 'v322 one reply per message'); } catch (e) {}
      return false;
    }
  } catch (e) {}
  return v322SendBase(chatId, text, opts);
};
try {
  const v322HandleBase = handleMessage;
  handleMessage = async function (p) {
    try {
      const cid = String((p && (p.from || p.chatId)) || '');
      const mid = String((p && (p.id || (p.key && p.key.id))) || '');
      if (cid && mid) {
        const k = cid + '|' + mid;
        const now = Date.now();
        for (const [k2, ts] of V322_SEEN) { if (now - ts > 30 * 60 * 1000) V322_SEEN.delete(k2); }
        if (V322_SEEN.has(k)) {
          console.log('[v322] duplicate_inbound skipped chat=' + cid + ' id=' + mid.slice(0, 30));
          try { await audit(cid, String((p && (p.body || p.text)) || '').slice(0, 120), 'duplicate_inbound', 'v322 same message id already handled'); } catch (e) {}
          return;
        }
        V322_SEEN.set(k, now);
      }
    } catch (e) { console.log('[v322] dedupe wrap failed: ' + String((e && e.message) || e)); }
    return v322HandleBase(p);
  };
  console.log('[v322] inbound dedupe by message id armed');
} catch (e) { console.log('[v322] handleMessage wrap failed: ' + String((e && e.message) || e)); }
try {
  const v322SearchBase = needsWebSearch;
  needsWebSearch = function (t) {
    const n = norm(String(t || ''));
    if (/(اخبارك|أخبارك|ازيك|إزيك|عامل ايه|عاملة ايه|ايه الاخبار|إيه الأخبار)/.test(n) && n.length < 45) {
      console.log('[v322] greeting/wellbeing, not news');
      return false;
    }
    return v322SearchBase(t);
  };
  console.log('[v322] wellbeing questions are not news');
} catch (e) { console.log('[v322] search wrap failed: ' + String((e && e.message) || e)); }
console.log('[v322] one reply per message armed');
