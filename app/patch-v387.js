// v387: no more "quick" route — any factual question goes through the real search path
try {
  routeQuestion = async function (text) {
    var raw = String(text == null ? '' : text);
    var n = norm(raw);
    var bare = n.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (isInboxQ(raw)) return 'own';
    if (isContextQ(raw)) return 'context';
    if (bare && V374_GREET.test(bare)) return 'chat';
    if (bare.split(' ').filter(Boolean).length <= 2) return 'chat';
    return 'research';
  };
  console.log('[v387] quick route removed');
} catch (e) { console.log('[v387] skip ' + e.message); }
