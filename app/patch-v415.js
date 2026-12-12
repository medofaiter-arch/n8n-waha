// v415: «تقرير» لوحده أمر — بيرد بتقرير النشاط دايمًا، حتى لو فاضي، ومش بيروح للبحث
try {
  var v415Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var t = norm(String((p && (p.body || p.text)) || '')).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(تقرير|التقرير|تقرير النشاط|تقرير نشاطي)$/.test(t)) {
        var isOwn = false;
        try { isOwn = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) {}
        if (isOwn) {
          var body = '';
          try { body = await returnReport(false); } catch (e) { console.log('[v415] report failed: ' + e.message); }
          if (!body || !String(body).trim()) body = 'مفيش نشاط جديد من آخر تقرير.';
          await sendInChat(chat, String(body));
          audit(chat, t.slice(0, 60), 'command_report', 'v415 bare report command').catch(function () {});
          console.log('[v415] report command answered');
          return;
        }
      }
    } catch (e) { console.log('[v415] report guard failed: ' + e.message); }
    return v415Base(p);
  };
  console.log('[v415] report command armed');
} catch (e) { console.log('[v415] skip ' + e.message); }
