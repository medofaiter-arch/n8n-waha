// v399: at most two model compositions per incoming message — the third reuses the previous reply
try {
  var v399Count = new Map();
  var v399Last = new Map();
  var v399Base = composeDraftRaw;
  composeDraftRaw = async function (incoming, force, chatId, opts) {
    var key = String(chatId || '') + '|' + String(incoming || '').slice(0, 60);
    var n = (v399Count.get(key) || 0) + 1;
    v399Count.set(key, n);
    if (n > 2) {
      console.log('[v399] composition capped at 2, reusing previous reply (call ' + n + ')');
      audit('compose', String(incoming || '').slice(0, 80), 'compose_capped', 'call ' + n + ' skipped').catch(function () {});
      return v399Last.get(key) || '';
    }
    var r = await v399Base(incoming, force, chatId, opts);
    v399Last.set(key, r);
    if (v399Count.size > 200) { v399Count.clear(); v399Last.clear(); }
    return r;
  };
  console.log('[v399] composition capped at two calls per message');
} catch (e) { console.log('[v399] skip ' + e.message); }
