// v452: شات محمد إيهاب اتشال من OWN_IDS — كان متسجل كأنه شات محمد، فكل بوابة كانت بتعدّيه
try {
  var v452Allow = new Set(['201030703861@c.us', '262271693459@lid'.replace('262271693459', '262921271693459')]);
  var v452Clean = function (tag) {
    var dropped = [];
    try {
      Array.from(OWN_IDS).forEach(function (id) {
        if (!v452Allow.has(String(id))) { OWN_IDS.delete(id); dropped.push(String(id)); }
      });
    } catch (e) {}
    if (dropped.length) console.log('[v452] ' + tag + ' dropped from OWN_IDS: ' + dropped.join(', '));
    return dropped;
  };
  v452Clean('boot');
  try { console.log('[v452] own ids: ' + Array.from(OWN_IDS).join(', ')); } catch (e) {}
  setInterval(function () { v452Clean('sweep'); }, 30000);
  var v452GateBase = (typeof outboundAllowed === 'function') ? outboundAllowed : null;
  if (v452GateBase) {
    globalThis.outboundAllowed = async function (chatId, kind) {
      v452Clean('pre-gate');
      return v452GateBase(chatId, kind);
    };
  }
  console.log('[v452] own-id guard armed');
} catch (e) { console.log('[v452] skip ' + e.message); }


// v454: توحيد بوابة النص على outboundAllowed — قرار واحد لكل إرسال نصي
try {
  var v454Base = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var g = (typeof outboundAllowed === 'function') ? await outboundAllowed(c, 'text') : { ok: true };
    if (!g.ok) {
      console.log('[v454] text gate_denied chat=' + c + ' reason=' + g.reason);
      return false;
    }
    return v454Base(chatId, text, opts);
  };
  console.log('[v454] text send unified on outboundAllowed (patch-v452)');
} catch (e) { console.log('[v454] skip ' + e.message); }
