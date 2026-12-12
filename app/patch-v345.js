// ===== v345: استخراج أرقام/عناوين من المصادر لما السؤال يطلبها =====
console.log('[app] build: v345-extractnums');
const V345_WANT = /(رقم|تليفون|تلفون|موبايل|واتساب|عنوان|مكان الفرع|فين مكان|فرع)/;
const V345_PHONE = /(?:\+?20|0)?1[0125]\d{8}|0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{3,4}|\b\d{7,8}\b/g;
const v345SendBase = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const s = (globalThis.search_ok === 1) ? v344Search.get('last') : null;
    if (s && s.at && Date.now() - s.at < 120000) {
      const q = String((v335LastUser.get(String(chatId || '')) || {}).t || '');
      if (q && V345_WANT.test(q) && v344Overlap(q, s.q) >= 0.34) {
        const hasNum = /(\+?20)?1[0125]\d{8}|0\d{1,2}[-.\s]?\d{3,4}/.test(t);
        if (!hasNum) {
          const found = [];
          for (const src of (s.texts || [])) {
            const txt = String(src.text || '');
            const m = txt.match(V345_PHONE);
            if (m) {
              for (const num of m.slice(0, 2)) {
                const clean = String(num).replace(/[^\d+]/g, '');
                if (clean.replace(/\D/g, '').length >= 8 && !found.some((f) => f.num === clean)) found.push({ num: clean, host: src.host || '' });
              }
            }
            if (found.length >= 2) break;
          }
          if (found.length) {
            t = t.replace(/\s+$/, '') + '\n\nأرقام من المصادر:\n' + found.slice(0, 2).map((f) => '• ' + f.num + (f.host ? ' — ' + f.host : '')).join('\n');
            console.log('[v345] numbers appended (' + found.length + ') chat=' + chatId);
          } else {
            t = t.replace(/\s+$/, '') + '\n\nمش لاقي رقم موثوق في المصادر.';
            console.log('[v345] no reliable number chat=' + chatId);
          }
        }
      }
    }
  } catch (e) { console.log('[v345] extract failed: ' + String((e && e.message) || e)); }
  return v345SendBase(chatId, t, opts);
};
console.log('[v345] phone/address extraction armed');
