// v380: a figure computed from other figures (percent, discount, =) is not an invented number
softenUnsourcedNumbers = function (t, opts) {
  try {
    var out = String(t == null ? '' : t);
    if (!out.trim()) return out;
    try { if (typeof replyHasSource === 'function' && replyHasSource(out)) return out; } catch (e) {}
    if (/مش متأكد/.test(out)) return out;
    var nums = [];
    try { nums = typeof numTokens === 'function' ? Array.from(numTokens(out)) : []; } catch (e) {}
    if (nums.length < 2) return out;
    var computed = /(%|٪|بالميه|بالمية|بالمائة|خصم|نسبه|نسبة|ناقص|زايد|يساوي|=|×|÷)/.test(out);
    if (computed) { console.log('[v380] computed figures kept: ' + nums.slice(0, 4).join(',')); return out; }
    var o = opts || {};
    var known = [];
    try {
      if (typeof numTokens === 'function') {
        numTokens(o.userText || '').forEach(function (v) { known.push(String(v)); });
        numTokens(o.handlerText || '').forEach(function (v) { known.push(String(v)); });
      }
    } catch (e) {}
    var uns = nums.filter(function (v) { return known.indexOf(String(v)) === -1; });
    if (!uns.length) return out;
    console.log('[v380] unsourced figures kept + tagged: ' + uns.slice(0, 3).join(','));
    return out + '\n\nمش متأكد من الأرقام دي (' + uns.slice(0, 3).join('، ') + ')، راجعها قبل ما تعتمد عليها.';
  } catch (e) { return String(t == null ? '' : t); }
};
