// ===== v323: شيل القوالب (تعريف/أخبار) + توحيد مسار الإرسال =====
console.log('[app] build: v323-norules');
const v323Build = 'v323-norules';
try {
  isNewsAsk = function () { return false; };
  console.log('[v323] news template path disabled');
} catch (e) { console.log('[v323] news disable failed: ' + String((e && e.message) || e)); }
try {
  identityReply = function () { return null; };
  console.log('[v323] identity template path disabled');
} catch (e) { console.log('[v323] identity disable failed: ' + String((e && e.message) || e)); }
try {
  v284RawSend = function (chatId, text, opts) { return send(chatId, text, opts); };
  console.log('[v323] raw send path unified through send()');
} catch (e) { console.log('[v323] send unify failed: ' + String((e && e.message) || e)); }
console.log('[v323] rule templates off, one send path');
