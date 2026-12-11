// ===== v325: فلتر سطر البدء بيتجاهل علامات الاتجاه المخفية =====
console.log('[app] build: v325-ackmarks');
const v325Build = 'v325-ackmarks';
const V325_ACK = /^(ببحث وأرجعلك|بدور على|بدور علي|هجيبلك الخلاصة|بجهزلك|ثانية وأجيبلك)/;
const v325Clean = (s) => String(s || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g, '').trim();
const v325Base = send;
send = async function (chatId, text, opts) {
  const raw = String(text == null ? '' : text);
  const t = v325Clean(raw);
  try {
    if (V325_ACK.test(t)) {
      console.log('[v325] ack suppressed chat=' + chatId + ' | ' + t.slice(0, 50));
      try { await audit(chatId, t, 'ack_suppressed', 'v325 one reply per message'); } catch (e) {}
      return false;
    }
  } catch (e) {}
  return v325Base(chatId, raw, opts);
};
console.log('[v325] ack filter ignores bidi marks');
