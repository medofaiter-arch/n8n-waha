// v384: test hook — a message containing __stall__ makes the model call hang 60s, to prove the 45s budget
try {
  askGemini = function () {
    var left = v381Left();
    var args = arguments;
    var stall = String(args[1] || '').indexOf('__stall__') >= 0 ? 60000 : 0;
    if (left <= 4000) { console.log('[v384] budget out, gemini skipped'); return Promise.resolve(''); }
    var p = new Promise(function (res) {
      setTimeout(function () { res(v381G.apply(null, args)); }, stall);
    });
    if (left >= 30000 && !stall) return p;
    console.log('[v384] gemini capped at ' + left + 'ms stall=' + stall);
    return v381Race(p, left);
  };
  askGroq = function () {
    var left = v381Left();
    if (left <= 3000) return Promise.resolve('');
    var args = arguments;
    var p = v381Q.apply(null, args);
    return v381Race(p, left);
  };
  console.log('[v384] budget test hook armed');
} catch (e) { console.log('[v384] skip ' + e.message); }
