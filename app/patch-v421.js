// v421: رد محادثة بيشبه اللي قبله (٦٠٪ كلمات مشتركة) = صدى — بيتبدل بسؤال توضيحي
try {
  var v421Send = sendInChat;
  var v421Words = function (s) {
    return String(s == null ? '' : s).replace(/[\u064B-\u0652]/g, '').replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g, ' ').trim().split(' ').filter(function (w) { return w.length > 1; });
  };
  var V421_LAST = {};
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var key = String(chatId || '');
    var prev = V421_LAST[key] || '';
    if (V414_CHAT && prev) {
      var a = v421Words(s);
      var b = v421Words(prev);
      if (a.length && a.length <= 14 && b.length) {
        var hit = 0;
        for (var i = 0; i < a.length; i++) { if (b.indexOf(a[i]) >= 0) hit++; }
        if (hit / a.length >= 0.6) {
          console.log('[v421] echoed the previous answer -> clarifying question');
          audit('send', s.slice(0, 100), 'reply_echo_blocked', 'v421 overlap ' + hit + '/' + a.length).catch(function () {});
          s = 'مش فاهم قصدك بالظبط — تقصد إيه؟';
        }
      }
    }
    V421_LAST[key] = String(s);
    return await v421Send(chatId, s);
  };
  console.log('[v421] echo guard armed');
} catch (e) { console.log('[v421] skip ' + e.message); }
