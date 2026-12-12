// v407: a sources block that lists long URLs is rewritten as domains only
try {
  var v407Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var i = s.indexOf('المصادر:');
    if (i >= 0) {
      var head = s.slice(0, i);
      var block = s.slice(i);
      if (/https?:\/\//.test(block)) {
        var hosts = [];
        var re = /https?:\/\/([^\/\s?#]+)/g, m;
        while ((m = re.exec(block)) !== null) {
          var h = m[1].replace(/^www\./, '');
          if (hosts.indexOf(h) === -1) hosts.push(h);
        }
        var extra = block.split('\n').filter(function (l) {
          return l.trim() && l.trim() !== 'المصادر:' && !/https?:\/\//.test(l);
        }).join('\n');
        if (hosts.length) {
          s = head.replace(/\s+$/, '') + '\n\nالمصادر: ' + hosts.slice(0, 6).join(' · ') + (extra ? '\n\n' + extra : '');
          console.log('[v407] long links -> domains (' + hosts.length + ')');
          audit('send', s.slice(0, 120), 'src_links_to_domains', 'v407 domains only').catch(function () {});
        }
      }
    }
    return await v407Send(chatId, s);
  };
  console.log('[v407] link-to-domain rewrite armed');
} catch (e) { console.log('[v407] skip ' + e.message); }
