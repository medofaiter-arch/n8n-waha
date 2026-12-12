// v413: رسالة تذكير مالهاش مصادر — بنشيل أي بلوك «المصادر:» من التذكيرات
try {
  var v413Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    if (/⏰\s*تذكير|^\s*تذكير\s*:/.test(s) && /المصادر:/.test(s)) {
      var i = s.indexOf('المصادر:');
      s = s.slice(0, i).replace(/\s+$/, '');
      console.log('[v413] stripped sources from a reminder');
      audit('send', s.slice(0, 100), 'reminder_src_stripped', 'v413 reminders carry no sources').catch(function () {});
    }
    return await v413Send(chatId, s);
  };
  console.log('[v413] reminder source strip armed');
} catch (e) { console.log('[v413] skip ' + e.message); }
