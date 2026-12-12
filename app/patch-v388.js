// v388: the aggregation call (geminiCall) also lives inside the 45s budget
try {
  var v388C = geminiCall;
  geminiCall = function () {
    var left = v381Left();
    if (left <= 4000) { console.log('[v388] budget out, geminiCall skipped'); return Promise.resolve(''); }
    var args = arguments;
    var p = v388C.apply(null, args);
    if (left >= 30000) return p;
    console.log('[v388] geminiCall capped at ' + left + 'ms');
    return v381Race(p, left);
  };
  console.log('[v388] geminiCall inside the 45s budget');
} catch (e) { console.log('[v388] skip ' + e.message); }
