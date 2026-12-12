// v400: the sources block reads every source pool we have, not just opts.srcText
try {
  var v400P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v400P(chatId, incoming, text, regen, opts);
    var s = String(r == null ? '' : r);
    try {
      if (s && s.indexOf('المصادر:') < 0 && s.indexOf('المصادر اللي دوّرت فيها') < 0) {
        var o = opts || {};
        var pools = [String(o.srcText || ''), String(typeof V385_SRC === 'undefined' ? '' : V385_SRC)];
        try { if (typeof v392Hosts !== 'undefined' && v392Hosts.length) pools.push(v392Hosts.map(function (h) { return 'https://' + h; }).join(' ')); } catch (e) {}
        var doms = [];
        for (var pi = 0; pi < pools.length && doms.length < 4; pi++) {
          var m = pools[pi].match(/https?:\/\/([^\/\s)"'<>]+)/g) || [];
          for (var i = 0; i < m.length && doms.length < 4; i++) {
            var d = m[i].replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
            if (/youtube|youtu\.be|facebook|instagram|tiktok|twitter|x\.com|pinterest|google\./.test(d)) continue;
            if (doms.indexOf(d) < 0) doms.push(d);
          }
        }
        if (doms.length) {
          s = s + (s.indexOf('مش لاقي معلومات كافية') === 0 ? '\n\nالمصادر اللي دوّرت فيها: ' : '\n\nالمصادر: ') + doms.join(' · ');
          audit('src_block', s.slice(-100), 'src_block_added', doms.length + ' domains (v400)').catch(function () {});
          console.log('[v400] sources block added (' + doms.length + ')');
        } else {
          console.log('[v400] no domains in any pool');
        }
      }
    } catch (e) { console.log('[v400] add skip ' + e.message); }
    return s;
  };
  console.log('[v400] sources block reads every pool');
} catch (e) { console.log('[v400] skip ' + e.message); }
