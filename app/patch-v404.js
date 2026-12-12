// v404: final send guard — a reply that carries internal prompt text never leaves
var V404_BAD = /(المشاكل:|سؤالك:|سؤاله:|الرد\s*:|System:|User:|Assistant:|instruction|"prompt"|prompt:)/i;
var V404_SAFE = 'معلش، مش قادر أجاوب على ده دلوقتي. جرّب تسألني تاني.';
function v404IsLeak(t) {
  var s = String(t == null ? '' : t);
  if (!s.trim()) return false;
  var head = s.slice(0, 400);
  if (V404_BAD.test(head)) return true;
  if (/^\s*[\{\[]/.test(s) && /[\}\]]\s*$/.test(s)) return true;
  if (s.indexOf('```') >= 0) return true;
  if (/(^|\n)\s*(system|user|assistant)\s*:/i.test(s)) return true;
  return false;
}
try {
  var v404S = send;
  send = function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      if (v404IsLeak(t)) {
        audit(chatId || 'guard', t.slice(0, 160), 'prompt_leak_blocked', 'v404 internal text caught before send').catch(function () {});
        console.log('[v404] prompt leak blocked chat=' + chatId);
        return v404S(chatId, V404_SAFE, opts);
      }
    } catch (e) {}
    return v404S(chatId, t, opts);
  };
  console.log('[v404] send guard armed');
} catch (e) { console.log('[v404] send guard skip ' + e.message); }
try {
  var v404I = sendInChat;
  sendInChat = function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      if (v404IsLeak(t)) {
        audit(chatId || 'guard', t.slice(0, 160), 'prompt_leak_blocked', 'v404 internal text caught before sendInChat').catch(function () {});
        console.log('[v404] prompt leak blocked (inchat) chat=' + chatId);
        return v404I(chatId, V404_SAFE, opts);
      }
    } catch (e) {}
    return v404I(chatId, t, opts);
  };
  console.log('[v404] sendInChat guard armed');
} catch (e) { console.log('[v404] sendInChat guard skip ' + e.message); }
