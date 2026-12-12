// v385: decimal-safe figures; a figure that appears in the sources is confirmed, not "مش متأكد"
var V385_SRC = '';
try {
  var v385G = askGemini;
  askGemini = function () {
    var args = arguments;
    try { var pt = String(args[1] || ''); if (pt.indexOf('المصادر:') >= 0) V385_SRC = pt; } catch (e) {}
    return v385G.apply(null, args);
  };
  console.log('[v385] source capture armed');
} catch (e) { console.log('[v385] capture skip ' + e.message); }
function v385Val(x) {
  var s = String(x == null ? '' : x).replace(/,/g, '').trim();
  s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
  return s;
}
function v385Nums(s) {
  var m = String(s == null ? '' : s).match(/\d+(?:[.,]\d+)?/g) || [];
  return m;
}
function v385Set(s) {
  var set = {};
  var a = v385Nums(s);
  for (var i = 0; i < a.length; i++) set[v385Val(a[i])] = true;
  return set;
}
softenUnsourcedNumbers = function (t, opts) {
  try {
    var out = String(t == null ? '' : t);
    if (!out.trim()) return out;
    try { if (typeof replyHasSource === 'function' && replyHasSource(out)) return out; } catch (e) {}
    if (/مش متأكد/.test(out)) return out;
    var nums = v385Nums(out);
    if (nums.length < 2) return out;
    var computed = /(%|٪|بالميه|بالمية|بالمائة|خصم|نسبه|نسبة|ناقص|زايد|يساوي|=|×|÷)/.test(out);
    if (computed) { console.log('[v385] computed figures kept'); return out; }
    var o = opts || {};
    var known = v385Set(o.userText || '');
    var hk = v385Set(o.handlerText || '');
    for (var k in hk) known[k] = true;
    var src = v385Set(V385_SRC);
    for (var s2 in src) known[s2] = true;
    var uns = [];
    var seen = {};
    for (var i = 0; i < nums.length; i++) {
      var v = v385Val(nums[i]);
      if (known[v] || seen[v]) continue;
      seen[v] = true;
      uns.push(nums[i]);
    }
    if (!uns.length) return out;
    console.log('[v385] unsourced figures tagged: ' + uns.slice(0, 3).join(','));
    return out + '\n\nمش متأكد من الأرقام دي (' + uns.slice(0, 3).join('، ') + ')، راجعها قبل ما تعتمد عليها.';
  } catch (e) { return String(t == null ? '' : t); }
};
