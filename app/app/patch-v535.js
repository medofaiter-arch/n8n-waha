// v535: (1) قفل paused يمتد لمسارات الإرسال الخام اللي مش بتعدي على send()
//            (ستيكر / تفاعل / فويس / ملف / تايبينج) — على شات محمد نفسه كمان
//       (2) رسالة مش سؤال واضح -> سكوت، مش اعتذار («مش لاقي إجابة» ممنوعة على المجاملة)
//       (3) رد واحد لكل رسالة داخلة — مفيش اعتذار تاني بعد رد اتبعت فعلاً
// المبدأ: التصنيف بالشكل (؟ / رابط / رقم+معامل / أداة استفهام أو طلب) — مفيش قاموس أسئلة ومفيش مطابقة نص سؤال.
try {
  var v535Canned = /مش لاقي إجابة واضحة|مش لاقي إجابة موثوقة|السؤال ده محتاج وقت أطول|الرد واخد وقت أطول من المعتاد|مش فاهم قصدك|مش لاقي سعر محدّث|مش لاقي مصادر/;
  var v535In = new Map();
  var v535Gen = new Map();
  var v535RepliedGen = new Map();

  function v535Asks(t, media) {
    var s = String(t == null ? '' : t).trim();
    if (media) return true;
    if (!s) return false;
    if (/[?؟]/.test(s)) return true;
    if (/https?:\/\//i.test(s)) return true;
    if (/\d\s*[+\-*/×÷=^%]\s*\d/.test(s)) return true;
    if (/(^|\s)(هل|ايه|إيه|كام|بكام|امتى|إمتى|فين|مين|ليه|ليش|ازاي|إزاي|عايز|عاوز|محتاج|ممكن|اعمل|سجل|فكرني|احسب|اكتب|ابعت|قولي|وريني|نزل|ابحث|دور|what|how|why|when|where|who|which)(\s|$)/i.test(s)) return true;
    return false;
  }

  var v535H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c0 = String((p && (p.from || p.chatId)) || '');
      var t0 = String((p && (p.body || p.text)) || '');
      var media0 = !!(p && (p.hasMedia || (p.media && (p.media.url || p.media.mimetype)) || (p.type && String(p.type) !== 'text')));
      if (c0) {
        var g0 = (v535Gen.get(c0) || 0) + 1;
        v535Gen.set(c0, g0);
        v535In.set(c0, { text: t0, media: media0, ts: Date.now(), gen: g0 });
      }
    } catch (e) {}
    return v535H(p);
  };

  var v535Send = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t = String(text == null ? '' : text);
    try {
      if (v535Canned.test(t)) {
        var inb = v535In.get(c) || null;
        var notQuestion = !!(inb && !v535Asks(inb.text, inb.media));
        // الرد التاني ممنوع بس لو الرسالة الحالية نفسها اتجاوبت خلاص (نفس الجيل)
        var soonAfter = !!(inb && v535RepliedGen.get(c) === inb.gen);
        if (notQuestion || soonAfter) {
          var why = notQuestion ? 'not a question' : 'already replied to this inbound';
          try { await audit(c, t.slice(0, 120), 'no_reply', 'v535 silence: ' + why); } catch (e) {}
          console.log('[v535] silence, no apology chat=' + c + ' why=' + why);
          return false;
        }
      }
    } catch (e) {}
    var r = await v535Send(chatId, text, opts);
    try { if (r !== false) { var i1 = v535In.get(c); if (i1) v535RepliedGen.set(c, i1.gen); } } catch (e) {}
    return r;
  };
  console.log('[v535] silence for non-questions + one reply per inbound');
} catch (e) { console.log('[v535] skip ' + e.message); }

// v535b: نفس القفل على المسارات الخام اللي بتكلم WAHA من غير send()
try {
  var v535PausedNow = async function () {
    try { if (String(process.env.PAUSED || process.env.V531_PAUSED || '').trim() === '1') return true; } catch (e) {}
    try { if ((await getSetting('paused', '0')) === '1') return true; } catch (e) {}
    return false;
  };
  var v535Lock = async function (name, chatId) {
    var locked = false;
    try { locked = await v535PausedNow(); } catch (e) { locked = false; }
    if (!locked) return false;
    try { await audit(String(chatId || ''), name, 'blocked_paused', 'v535 raw path lock'); } catch (e) {}
    console.log('[v535] paused lock blocked ' + name + ' chat=' + chatId);
    return true;
  };
  if (typeof sendStickerById === 'function') {
    var v535Sticker = sendStickerById;
    sendStickerById = async function (chatId, id) {
      if (await v535Lock('sendSticker', chatId)) return { ok: false, error: 'paused' };
      return v535Sticker(chatId, id);
    };
  }
  if (typeof reactTo === 'function') {
    var v535React = reactTo;
    reactTo = async function (chatId, messageId, reaction) {
      if (await v535Lock('reaction', chatId)) return false;
      return v535React(chatId, messageId, reaction);
    };
  }
  if (typeof voiceNote === 'function') {
    var v535Voice = voiceNote;
    voiceNote = async function (chatId, text) {
      if (await v535Lock('voiceNote', chatId)) return false;
      return v535Voice(chatId, text);
    };
  }
  if (typeof sendFileBytes === 'function') {
    var v535File = sendFileBytes;
    sendFileBytes = async function (chatId, buf, filename, mimetype, caption) {
      if (await v535Lock('sendFileBytes', chatId)) return { ok: false, reason: 'paused' };
      return v535File(chatId, buf, filename, mimetype, caption);
    };
  }
  if (typeof typingOn === 'function') {
    var v535Typing = typingOn;
    typingOn = async function (chatId) {
      if (await v535Lock('typing', chatId)) return false;
      return v535Typing(chatId);
    };
  }
  console.log('[v535] paused lock armed on sticker/reaction/voice/file/typing');
} catch (e) { console.log('[v535b] skip ' + e.message); }
