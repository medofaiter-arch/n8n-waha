// v429: مصدر ملوش صفحة تتفتح بيتحفظ بملخصه — مش بيترمي
try {
  var v429Fetch = fetchPages;
  fetchPages = async function (list) {
    var out = await v429Fetch(list);
    var kept = {};
    for (var i = 0; i < out.length; i++) { kept[String(out[i].url || '').split('#')[0]] = 1; }
    var extra = 0;
    for (var j = 0; j < (list || []).length; j++) {
      var s = list[j];
      var u = String((s && s.url) || '').split('#')[0];
      if (!u || kept[u]) continue;
      var t = String((s && s.text) || '');
      if (t.length >= 120) {
        out.push(Object.assign({}, s, { url: u, text: t.slice(0, 600), snippet: true }));
        kept[u] = 1;
        extra++;
      }
    }
    console.log('[v429] snippet-only sources kept=' + extra + ' total=' + out.length);
    return out;
  };
  console.log('[v429] snippet sources armed');
} catch (e) { console.log('[v429] skip ' + e.message); }
