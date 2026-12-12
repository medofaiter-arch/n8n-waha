// v439: إقرار بدء التقرير لازم يعدّي لشات محمد نفسه (v318 كان بيقفل كل نص على رقمه)
try {
  var v439Base = send;
  send = async function (chatId, text, opts) {
    var t = String(text || '');
    if (/^تمام، بجهز تقرير|^تمام، بجهز التقرير/.test(t.trim())) {
      console.log('[v439] report ack allowed through to ' + chatId);
      try { return await v439Base(chatId, text, opts); } catch (e) { console.log('[v439] ack send failed: ' + e.message); return false; }
    }
    return v439Base(chatId, text, opts);
  };
  console.log('[v439] report ack bypass armed');
} catch (e) { console.log('[v439] skip ' + e.message); }
