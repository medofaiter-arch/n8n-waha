// v393: presendPass is on every reply path — add the domains block there from its own source text
try {
  var v393P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v393P(chatId, incoming, text, regen, opts);
    var s = String(r == null ? '' : r);
    try {
      var o = opts || {};
      var src = String(o.srcText || '') || String(V385_SRC || '');
      if (s && s.indexOf('المصادر:') < 0 && s.indexOf('المصادر اللي دوّرت فيها') < 0) {
        var m = src.match(/https?:\/\/([^\/\s)"'<>]+)/g) || [];
        var doms = [];
        for (var i = 0; i < m.length && doms.length < 4; i++) {
          var d = m[i].replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
          if (/youtube|youtu\.be|facebook|instagram|tiktok|twitter|x\.com|pinterest|google\./.test(d)) continue;
          if (doms.indexOf(d) < 0) doms.push(d);
        }
        if (doms.length) {
          s = s + (s.indexOf('مش لاقي معلومات كافية') === 0 ? '\n\nالمصادر اللي دوّرت فيها: ' : '\n\nالمصادر: ') + doms.join(' · ');
          audit('src_block', s.slice(-100), 'src_block_added', doms.length + ' domains').catch(function () {});
          console.log('[v393] sources block added in presendPass (' + doms.length + ')');
        }
      }
    } catch (e) { console.log('[v393] add skip ' + e.message); }
    return s;
  };
  console.log('[v393] sources block in presendPass armed');
} catch (e) { console.log('[v393] skip ' + e.message); }
