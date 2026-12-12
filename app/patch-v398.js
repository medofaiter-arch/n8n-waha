// v398: a late reply is no longer dropped — an honest "still looking" line goes out instead
try {
  var v398S = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      var key = String(chatId || '');
      var st = v335GenStart.get(key);
      if (st && Date.now() - st > 30000) {
        var honest = 'لسه بدور… مش هخمّن. جرّب تسألني تاني بعد شوية.';
        try {
          var doms = (typeof v389Domains === 'function') ? v389Domains() : [];
          if (doms.length) honest += '\n\nالمصادر اللي دوّرت فيها: ' + doms.join(' · ');
        } catch (e2) {}
        v335GenStart.delete(key);
        await audit(key, honest.slice(0, 120), 'stale_reply_sent', 'sent the honest line instead of dropping after ' + Math.round((Date.now() - st) / 1000) + 's').catch(function () {});
        console.log('[v398] stale reply replaced with the honest line chat=' + key);
        return v398S(chatId, honest, opts);
      }
    } catch (e) { console.log('[v398] check skip ' + e.message); }
    return v398S(chatId, t, opts);
  };
  console.log('[v398] stale replies are answered, not dropped');
} catch (e) { console.log('[v398] skip ' + e.message); }
