// v409: قنوات الواتساب (@newsletter) مش بشر — بتتجاهل من أول المسار قبل أي بحث أو رد
try {
  var v409Base = handleMessage;
  var v409Seen = {};
  handleMessage = async function (p) {
    var chat = String((p && (p.from || p.chatId)) || '');
    if (/@newsletter$/i.test(chat)) {
      if (!v409Seen[chat]) {
        v409Seen[chat] = 1;
        try {
          var k = 'nl_logged:' + chat;
          var done = await getSetting(k, '');
          if (!done) {
            await setSetting(k, '1');
            await audit(chat, String((p && (p.body || p.text)) || '').slice(0, 200), 'skipped_newsletter', 'v409 channel, never answered');
          }
        } catch (e) { console.log('[v409] log failed: ' + e.message); }
        console.log('[v409] newsletter skipped ' + chat);
      }
      return;
    }
    return v409Base(p);
  };
  console.log('[v409] newsletter skip armed');
} catch (e) { console.log('[v409] skip ' + e.message); }
