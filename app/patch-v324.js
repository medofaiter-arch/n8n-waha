// ===== v324: قتل قالب الأخبار + استبدال التسريب برد قصير مش تعريف =====
console.log('[app] build: v324-noleakid');
const v324Build = 'v324-noleakid';
try {
  newsReply = async function () { return ''; };
  console.log('[v324] newsReply disabled');
} catch (e) { console.log('[v324] news disable failed: ' + String((e && e.message) || e)); }
const V324_ID = 'أنا ليث، المساعد الآلي بتاع محمد';
const V324_IDQ = /(انت مين|إنت مين|مين انت|مين إنت|بتعمل ايه|بتعرف تعمل ايه|بتقدر تعمل ايه|قدراتك|عرفني بنفسك)/;
const V324_SHORT = 'معلش، خليني أساعدك في حاجة تانية — عايز إيه؟';
const v324Base = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    if (t.indexOf(V324_ID) === 0) {
      let q = '';
      try {
        const lt = lastTurn(String(chatId), 10 * 60 * 1000);
        q = String((lt && (lt.q || lt.lq)) || '');
      } catch (e) {}
      if (!V324_IDQ.test(norm(q))) {
        console.log('[v324] identity text replaced by short line | q=' + q.slice(0, 40));
        t = V324_SHORT;
      }
    }
  } catch (e) { console.log('[v324] identity fix failed: ' + String((e && e.message) || e)); }
  return v324Base(chatId, t, opts);
};
console.log('[v324] leak replacement no longer identity');
