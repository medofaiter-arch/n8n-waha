// v383: one shape for the no-results reply — never attach a sources block to «مش لاقي معلومات كافية»
var V383_NORES = 'مش لاقي معلومات كافية';
function v383StripSources(t) {
  var s = String(t == null ? '' : t);
  if (s.indexOf(V383_NORES) !== 0) return s;
  var i = s.indexOf('المصادر:');
  if (i < 0) return s;
  return s.slice(0, i).trim();
}
try {
  var v383S = sendInChat;
  sendInChat = function (chatId, text, opts) {
    return v383S(chatId, v383StripSources(text), opts);
  };
  console.log('[v383] no-results replies carry no sources block');
} catch (e) { console.log('[v383] skip ' + e.message); }
