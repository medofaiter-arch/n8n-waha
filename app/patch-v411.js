// v411: ستاتوس الواتساب (status@broadcast) مش رسالة لبشر — بيتجاهل من أول المسار
try {
  var v411Base = handleMessage;
  var v411Seen = {};
  handleMessage = async function (p) {
    var chat = String((p && (p.from || p.chatId)) || '');
    if (/^status@broadcast$/i.test(chat) || /@broadcast$/i.test(chat)) {
      if (!v411Seen[chat]) {
        v411Seen[chat] = 1;
        try {
          var k = 'st_logged:' + chat;
          var done = await getSetting(k, '');
          if (!done) {
            await setSetting(k, '1');
            await audit(chat, String((p && (p.body || p.text)) || '').slice(0, 200), 'skipped_status', 'v411 status post, never answered');
          }
        } catch (e) { console.log('[v411] log failed: ' + e.message); }
        console.log('[v411] status post skipped ' + chat);
      }
      return;
    }
    return v411Base(p);
  };
  console.log('[v411] status skip armed');
} catch (e) { console.log('[v411] skip ' + e.message); }
