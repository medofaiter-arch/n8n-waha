// v374: search by default; only greeting / thanks / identity / short follow-up skip search
var V374_RECENT = {};
function v374Mark(chatId) { try { V374_RECENT[String(chatId)] = Date.now(); } catch (e) {} }
function v374Recent() {
  var now = Date.now();
  var hit = false;
  for (var k in V374_RECENT) { if (now - V374_RECENT[k] < 6 * 60 * 1000) hit = true; }
  return hit;
}
var V374_GREET = /^(اهلا|أهلا|هلا|هلو|هاي|هالو|السلام عليكم|سلام عليكم|سلام|صباح الخير|صباح النور|مساء الخير|مساء النور|ازيك|إزيك|اخبارك|أخبارك|عامل ايه|تمام|ماشي|اوك|أوك|ok|okay|شكرا|شكرًا|متشكر|تسلم|تسلملي|تسلم ايدك|يعطيك العافية|جزاك الله خير|جزاك الله خيرا|bye)( يا ليث| ليث)?$/;
var V374_IDENT = /(انت مين|إنت مين|مين انت|مين إنت|مين ليث|اسمك ايه|اسمك إيه|انت بوت|إنت بوت|بتعمل ايه)/;
var V374_START = ['طب', 'طيب', 'وكمان', 'كمان', 'امتى', 'إمتى', 'ومين', 'وفين', 'ليه', 'ازاي', 'إزاي'];
function v374Kw(bare) {
  if (/(سعر|بكام|بكم|كام|اسعار|أسعار|price)/.test(bare)) return 'price';
  if (/(ليه|لماذا|سبب|اسباب|أسباب)/.test(bare)) return 'why';
  if (/(ازاي|إزاي|كيف|طريقة)/.test(bare)) return 'how';
  if (/(مقارنة|الفرق بين|احسن|أحسن|افضل|أفضل)/.test(bare)) return 'compare';
  if (/(اخبار|أخبار|حدث|متى|امتى|إمتى|تاريخ)/.test(bare)) return 'event';
  return 'topic';
}
function v374Route(t) {
  var raw = String(t == null ? '' : t);
  var n = norm(raw);
  if (!n) return { search: false, reason: 'empty' };
  var bare = n.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (V374_GREET.test(bare)) return { search: false, reason: 'greeting' };
  if (V374_IDENT.test(n) && bare.length < 45) return { search: false, reason: 'identity' };
  var words = bare.split(' ').filter(Boolean);
  var followWord = false;
  for (var i = 0; i < V374_START.length; i++) { if (bare.indexOf(V374_START[i]) === 0) followWord = true; }
  if (followWord && words.length <= 6 && v374Recent() && !/(سعر|بكام|بكم|كام|اسعار|أسعار|اخبار|أخبار|النهاردة|اليوم|بكرة|امبارح|درجة الحرارة)/.test(bare)) return { search: false, reason: 'followup' };
  return { search: true, reason: 'needs_search:' + v374Kw(bare) };
}
needsWebSearch = function (t) {
  var r;
  try { r = v374Route(t); } catch (e) { return true; }
  try { audit('router', String(t == null ? '' : t).slice(0, 100), 'route_decided', r.reason).catch(function () {}); } catch (e) {}
  console.log('[v374] route=' + (r.search ? 'search' : 'chat') + ' reason=' + r.reason);
  return r.search;
};
try {
  var v374S = onChatSearchAnswer;
  onChatSearchAnswer = function (chatId, q) { v374Mark(chatId); return v374S(chatId, q); };
} catch (e) { console.log('[v374] search wrap skip ' + e.message); }
try {
  var v374R = onChatReply;
  onChatReply = function (chatId, q, x) { v374Mark(chatId); return v374R(chatId, q, x); };
} catch (e) { console.log('[v374] reply wrap skip ' + e.message); }
