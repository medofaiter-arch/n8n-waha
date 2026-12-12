// v406: one sources block only — the second (long links) one is dropped
try {
  var v406Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var parts = s.split('المصادر:');
    if (parts.length > 2) {
      s = parts[0].replace(/\s+$/, '') + '\n\nالمصادر:' + parts[1].replace(/\s+$/, '');
      console.log('[v406] dropped a duplicate sources block');
      audit('send', s.slice(0, 120), 'src_block_dedup', 'v406 kept the first sources block only').catch(function () {});
    }
    return await v406Send(chatId, s);
  };
  console.log('[v406] single sources block armed');
} catch (e) { console.log('[v406] skip ' + e.message); }
