// v379: a «ليه/إزاي/امتى» question is never a follow-up; only a very short continuation on the same chat is
try {
  var v379Route = v374Route;
  v374Route = function (t) {
    var raw = String(t == null ? '' : t);
    var n = norm(raw);
    if (!n) return { search: false, reason: 'empty' };
    var bare = n.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (V374_GREET.test(bare)) return { search: false, reason: 'greeting' };
    if (V374_IDENT.test(n) && bare.length < 45) return { search: false, reason: 'identity' };
    var words = bare.split(' ').filter(Boolean).length;
    var contStart = /^(طب|طيب|وكمان|كمان|وبرضه|برضه|ومين|وفين)( |$)/.test(bare);
    var qWord = /(ليه|لماذا|ازاي|إزاي|كيف|امتى|إمتى|هل|كام|مين|ايه|إيه|بكام|سعر|اسعار|أسعار)/.test(bare);
    if (contStart && !qWord && words <= 3 && v374Recent()) return { search: false, reason: 'followup' };
    return { search: true, reason: 'needs_search:' + v374Kw(bare) };
  };
  needsWebSearch = function (t) {
    var r;
    try { r = v374Route(t); } catch (e) { return true; }
    try { audit('router', String(t == null ? '' : t).slice(0, 100), 'route_decided', r.reason).catch(function () {}); } catch (e) {}
    console.log('[v379] route=' + (r.search ? 'search' : 'chat') + ' reason=' + r.reason);
    return r.search;
  };
  console.log('[v379] followup narrowed: no question words');
} catch (e) { console.log('[v379] skip ' + e.message); }
