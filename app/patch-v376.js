// v376: keep the figures in the reply and tag them "مش متأكد" instead of deleting sentences
softenUnsourcedNumbers = function (t, opts) {
  try {
    var out = String(t == null ? '' : t);
    if (!out.trim()) return out;
    var o = opts || {};
    try { if (typeof replyHasSource === 'function' && replyHasSource(out)) return out; } catch (e) {}
    if (/مش متأكد/.test(out)) return out;
    var known = [];
    try {
      if (typeof numTokens === 'function') {
        numTokens(o.userText || '').forEach(function (v) { known.push(String(v)); });
        numTokens(o.handlerText || '').forEach(function (v) { known.push(String(v)); });
      }
    } catch (e) {}
    var toks = [];
    try { toks = typeof numTokens === 'function' ? Array.from(numTokens(out)) : []; } catch (e) {}
    var uns = toks.filter(function (v) { return known.indexOf(String(v)) === -1; });
    if (!uns.length) return out;
    console.log('[v376] unsourced figures kept: ' + uns.slice(0, 3).join(','));
    return out + '\n\nمش متأكد من الأرقام دي (' + uns.slice(0, 3).join('، ') + ')، راجعها قبل ما تعتمد عليها.';
  } catch (e) { return String(t == null ? '' : t); }
};
