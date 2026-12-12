// v403: the sources block is the very last step before sending, and it does not depend on which path searched
var V403_SRC_AT = 0;
try {
  var v403cap = v390cap;
  v390cap = function (args) { var before = String(typeof V385_SRC === 'undefined' ? '' : V385_SRC); try { v403cap(args); } catch (e) {} if (String(V385_SRC || '') !== before) V403_SRC_AT = Date.now(); };
} catch (e) { console.log('[v403] cap wrap skip ' + e.message); }
function v403Doms() {
  var doms = [];
  try {
    var pools = [String(typeof V385_SRC === 'undefined' ? '' : V385_SRC)];
    try { if (typeof v392Hosts !== 'undefined' && v392Hosts.length) pools.push(v392Hosts.map(function (h) { return 'https://' + h; }).join(' ')); } catch (e) {}
    for (var pi = 0; pi < pools.length && doms.length < 4; pi++) {
      var m = pools[pi].match(/https?:\/\/([^\/\s)"'<>]+)/g) || [];
      for (var i = 0; i < m.length && doms.length < 4; i++) {
        var d = m[i].replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
        if (/youtube|youtu\.be|facebook|instagram|tiktok|twitter|x\.com|pinterest|google\./.test(d)) continue;
        if (doms.indexOf(d) < 0) doms.push(d);
      }
    }
  } catch (e) {}
  return doms;
}
function v403Apply(t) {
  var s = String(t == null ? '' : t);
  try {
    if (!s || s.length < 25) return s;
    if (s.indexOf('المصادر:') >= 0 || s.indexOf('المصادر اللي دوّرت فيها') >= 0) return s;
    var fresh = (Date.now() - (V403_SRC_AT || 0)) < 5 * 60 * 1000;
    if (!fresh) return s;
    var doms = v403Doms();
    if (!doms.length) return s;
    s = s + (s.indexOf('مش لاقي معلومات كافية') === 0 ? '\n\nالمصادر اللي دوّرت فيها: ' : '\n\nالمصادر: ') + doms.join(' · ');
    audit('src_block', s.slice(-100), 'src_block_added', doms.length + ' domains (v403 send)').catch(function () {});
    console.log('[v403] sources added at send (' + doms.length + ')');
  } catch (e) { console.log('[v403] apply skip ' + e.message); }
  return s;
}
try { var v403S1 = send; send = function (chatId, text, opts) { return v403S1(chatId, v403Apply(text), opts); }; } catch (e) { console.log('[v403] send skip'); }
try { var v403S2 = sendInChat; sendInChat = function (chatId, text, opts) { return v403S2(chatId, v403Apply(text), opts); }; } catch (e) { console.log('[v403] sendInChat skip'); }
console.log('[v403] sources block is the last step before send');
