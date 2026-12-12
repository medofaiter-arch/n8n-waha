// v445: الستيكر والفويس نوت بيعدوا على نفس بوابة الملفات (كانوا بيبعتوا لـWAHA مباشرة بدون أي بوابة)
try {
  var v445Allow = async function (chatId, what) {
    var c = String(chatId || '');
    var own = false;
    try { own = OWN_IDS.has(c); } catch (e) { own = false; }
    var ext = '0';
    try { ext = await getSetting('external_send', '0'); } catch (e) { ext = '0'; }
    if (!own && ext !== '1') {
      console.log('[v445] EXTERNAL ' + what + ' BLOCKED chat=' + c);
      try { await audit(c, what, 'blocked', 'v445 external_send off (' + what + ')'); } catch (e) {}
      try { await recordOutbox(c, what, true, 'v445 external ' + what + ' blocked'); } catch (e) {}
      return false;
    }
    try { if (blockedChat(c) || extraBlocked(c)) { console.log('[v445] ' + what + ' blocked chat=' + c); return false; } } catch (e) {}
    return true;
  };
  var v445Sticker = sendStickerById;
  sendStickerById = async function (chatId, id) {
    if (!(await v445Allow(chatId, 'sticker'))) return { ok: false, reason: 'external_blocked' };
    return v445Sticker(chatId, id);
  };
  var v445Voice = voiceNote;
  voiceNote = async function (chatId, text) {
    if (!(await v445Allow(chatId, 'voice'))) return false;
    return v445Voice(chatId, text);
  };
  console.log('[v445] sticker + voice gated');
} catch (e) { console.log('[v445] skip ' + e.message); }
