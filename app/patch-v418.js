// v418: رد المحادثة اللي بيكرر الرد اللي قبله بالحرف بيتبدل بسؤال توضيحي
try {
  var V418_LAST = {};
  var v418Send = sendInChat;
  var v418Norm = function (s) { return String(s == null ? '' : s).replace(/[\s*_~`.,!?؟،:؛"'()\[\]{}]/g, '').replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }); };
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var key = String(chatId || '');
    var prev = V418_LAST[key] || '';
    var a = v418Norm(s);
    var b = v418Norm(prev);
    if (V414_CHAT && b.length > 12 && a && (a === b || a.indexOf(b) >= 0)) {
      s = 'مش فاهم قصدك بالظبط — تقصد إيه؟';
      console.log('[v418] repeated chat reply replaced with a clarifying question');
      audit('send', s.slice(0, 100), 'reply_repeat_blocked', 'v418').catch(function () {});
    }
    V418_LAST[key] = v418Norm(s);
    return await v418Send(chatId, s);
  };
  console.log('[v418] repeat guard armed');
} catch (e) { console.log('[v418] skip ' + e.message); }
