// v381: one 45s budget for the whole reply path instead of 30s per model call
var V381_BUDGET_MS = 45000;
var V381_DEADLINE = 0;
function v381Start() { V381_DEADLINE = Date.now() + V381_BUDGET_MS; }
function v381Left() { return V381_DEADLINE ? (V381_DEADLINE - Date.now()) : V381_BUDGET_MS; }
function v381Race(p, ms) {
  return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(''); }, Math.max(1000, ms)); })]);
}
try {
  var v381G = askGemini;
  askGemini = function () {
    var left = v381Left();
    if (left <= 4000) { console.log('[v381] budget out, gemini skipped'); return Promise.resolve(''); }
    var args = arguments;
    var p = v381G.apply(null, args);
    if (left >= 30000) return p;
    console.log('[v381] gemini capped at ' + left + 'ms');
    return v381Race(p, left);
  };
} catch (e) { console.log('[v381] gemini wrap skip ' + e.message); }
try {
  var v381Q = askGroq;
  askGroq = function () {
    var left = v381Left();
    if (left <= 3000) { console.log('[v381] budget out, groq skipped'); return Promise.resolve(''); }
    var args = arguments;
    var p = v381Q.apply(null, args);
    return v381Race(p, left);
  };
} catch (e) { console.log('[v381] groq wrap skip ' + e.message); }
try {
  var v381S = onChatSearchAnswer;
  onChatSearchAnswer = function (chatId, q) { v381Start(); return v381S(chatId, q); };
  var v381R = onChatReply;
  onChatReply = function (chatId, q, x) { v381Start(); return v381R(chatId, q, x); };
  console.log('[v381] 45s budget armed');
} catch (e) { console.log('[v381] budget wrap skip ' + e.message); }
