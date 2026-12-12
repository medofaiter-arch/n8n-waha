// [PROBE] gate-check test: '/api/sendPoll' must fail the build
// v446: بوابة واحدة outboundAllowed — الرياكشن والـtyping كانوا مفتوحين تمامًا
try {
  var v446Gate = async function (chatId, kind) {
    var c = String(chatId || '');
    var own = false;
    try { own = OWN_IDS.has(c); } catch (e) { own = false; }
    var reason = null;
    try { if (blockedChat(c) || extraBlocked(c)) reason = 'blocked'; } catch (e) {}
    if (!reason && !own) { try { if ((await getSetting('paused', '0')) === '1') reason = 'paused'; } catch (e) {} }
    if (!reason && !own) { try { var S = await getSettings(); if (S && S.kill === '1') reason = 'kill'; } catch (e) {} }
    if (!reason && !own) {
      var ext = '0';
      try { ext = await getSetting('external_send', '0'); } catch (e) { ext = '0'; }
      if (ext !== '1') {
        var on = false;
        try { on = await isChatOn(c); } catch (e) { on = false; }
        if (!on) reason = 'external_off';
      }
    }
    if (reason) {
      console.log('[v446] gate_denied kind=' + kind + ' chat=' + c + ' reason=' + reason);
      try { await audit(c, kind + ' | ' + reason, 'gate_denied', 'v446 ' + reason); } catch (e) {}
      try { await recordOutbox(c, kind, true, 'v446 gate_denied ' + reason); } catch (e) {}
      return { ok: false, reason: reason };
    }
    return { ok: true, reason: null };
  };
  globalThis.outboundAllowed = v446Gate;
  var v446React = reactTo;
  reactTo = async function (chatId, messageId, reaction) {
    var g = await v446Gate(chatId, 'reaction');
    if (!g.ok) return false;
    return v446React(chatId, messageId, reaction);
  };
  var v446Typing = typingOn;
  typingOn = async function (chatId) {
    var g = await v446Gate(chatId, 'typing');
    if (!g.ok) return false;
    return v446Typing(chatId);
  };
  console.log('[v446] reaction + typing gated through outboundAllowed');
} catch (e) { console.log('[v446] skip ' + e.message); }
