// v389: any reply that came from a search carries a domains block, added at send time
var V389_SEARCH_AT = 0;
try {
  var v389S0 = onChatSearchAnswer;
  onChatSearchAnswer = function (chatId, q) { V389_SEARCH_AT = Date.now(); return v389S0(chatId, q); };
} catch (e) { console.log('[v389] mark skip ' + e.message); }
function v389Domains() {
  var out = [];
  var seen = {};
  try {
    var m = String(V385_SRC || '').match(/https?:\/\/([^\/\s)"'<>]+)/g) || [];
    for (var i = 0; i < m.length && out.length < 4; i++) {
      var d = m[i].replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
      if (!d || seen[d] || /google\./.test(d)) continue;
      seen[d] = true;
      out.push(d);
    }
  } catch (e) {}
  return out;
}
try {
  var v389S = sendInChat;
  sendInChat = function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      var recent = V389_SEARCH_AT && (Date.now() - V389_SEARCH_AT < 3 * 60 * 1000);
      var doms = recent ? v389Domains() : [];
      if (doms.length && t.indexOf('المصادر:') < 0 && t.indexOf('المصادر اللي دوّرت فيها') < 0) {
        if (t.indexOf('مش لاقي معلومات كافية') === 0) t = t + '\n\nالمصادر اللي دوّرت فيها: ' + doms.join(' · ');
        else t = t + '\n\nالمصادر: ' + doms.join(' · ');
        console.log('[v389] sources block added at send (' + doms.length + ')');
      }
    } catch (e) { console.log('[v389] add skip ' + e.message); }
    return v389S(chatId, t, opts);
  };
  console.log('[v389] sources block at sendInChat armed');
} catch (e) { console.log('[v389] skip ' + e.message); }
