// v416: المصادر للرد اللي عمل بحث بنفسه بس — وبعد كل إرسال التجميع بيتصفّر
var V416_SEARCH = false;
try {
  var v416Search = onChatSearchAnswer;
  onChatSearchAnswer = function (chatId, q) {
    V416_SEARCH = true;
    try { V403_SRC_AT = Date.now(); } catch (e) {}
    return v416Search(chatId, q);
  };
  var v416Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var fromSearch = V416_SEARCH;
    if (/المصادر:/.test(s) && !fromSearch) {
      var i = s.indexOf('المصادر:');
      var body = s.slice(0, i).trim();
      s = body.length >= 8 ? body : 'مش فاهم قصدك بالظبط — تقصد إيه؟';
      console.log('[v416] sources dropped: this reply did no search');
      audit('send', s.slice(0, 100), 'src_block_dropped', 'no search this turn').catch(function () {});
    }
    var r = await v416Send(chatId, s);
    V416_SEARCH = false;
    try { V385_SRC = ''; V403_SRC_AT = 0; } catch (e) {}
    return r;
  };
  var V416_PERSONAL = /(باعتلي|بعتلي|بيقولي|قالي|كلّمني|كلمني|صاحبي|صحبي|التاجر|المدير|مديري|قابلت|رايح|جاي|عندي|هعمل|عايز اروح|عايز أروح|امي|أمي|ابويا|أبويا|اهلي|أهلي|مراتي)/;
  var V416_HARD = /(باعتلي|بعتلي|بيقولي|قالي)/;
  var v416Route = needsWebSearch;
  needsWebSearch = function (t) {
    var n = norm(String(t == null ? '' : t)).replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (V416_HARD.test(n)) {
      V414_CHAT = true;
      try { audit('router', n.slice(0, 100), 'route_decided', 'personal:someone-told-me').catch(function () {}); } catch (e) {}
      console.log('[v416] route=chat reason=personal:someone-told-me');
      return false;
    }
    if (V416_PERSONAL.test(n) && !V414_WORLD.test(n)) {
      V414_CHAT = true;
      try { audit('router', n.slice(0, 100), 'route_decided', 'personal:v416').catch(function () {}); } catch (e) {}
      console.log('[v416] route=chat reason=personal:v416');
      return false;
    }
    return v416Route(t);
  };
  console.log('[v416] sources reset + personal route armed');
} catch (e) { console.log('[v416] skip ' + e.message); }
