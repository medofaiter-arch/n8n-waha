// v401: the sources block is applied after the final rewrite too, so regeneration cannot drop it
try {
  var v401F = finalizeReply;
  finalizeReply = async function (chatId, incoming, text, regen, hint) {
    var r = await v401F(chatId, incoming, text, regen, hint);
    var s = String(r == null ? '' : r);
    try {
      if (s && s.indexOf('المصادر:') < 0 && s.indexOf('المصادر اللي دوّرت فيها') < 0) {
        var doms = [];
        var pools = [String((typeof V385_SRC === 'undefined' ? '' : V385_SRC))];
        try { if (typeof v392Hosts !== 'undefined' && v392Hosts.length) pools.push(v392Hosts.map(function (h) { return 'https://' + h; }).join(' ')); } catch (e) {}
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
          audit('src_block', s.slice(-100), 'src_block_added', doms.length + ' domains (v401)').catch(function () {});
          console.log('[v401] sources block added after finalize (' + doms.length + ')');
        }
      }
    } catch (e) { console.log('[v401] add skip ' + e.message); }
    return s;
  };
  console.log('[v401] sources block after finalize');
} catch (e) { console.log('[v401] skip ' + e.message); }
