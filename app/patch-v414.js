// v414: الراوتر بالترتيب الصح — أمر، تحية، حساب، كلام عن محمد، وبعدهم بس البحث
var V414_CHAT = false;
var V414_CMD = /^(تقرير|الحاله|الحالة|حالتك|حالة|شغل الخدمه|شغل الخدمة|قفل الخدمه|قفل الخدمة|اصحى|نام|وقف|ابدا|ابدأ)( |$)/;
var V414_GREET = /^(السلام|سلام|صباح|مساء|اهلا|أهلا|هاي|هلا|ازيك|إزيك|اخبارك|أخبارك|شكرا|شكرًا|تسلم|تمام|ماشي|اوك|أوك|انت مين|إنت مين|انتي مين|إنتي مين)( |$)/;
var V414_MATH = /(احسب|كام يساوي|كم يساوي|احسبها|احسبلي)/;
var V414_OP = /(×|\*|\+|÷|في|زائد|ناقص|ضرب|قسمة)/;
var V414_PERSONAL = /(صاحبي|صحبي|اهلي|أهلي|امي|أمي|ابويا|أبويا|مراتي|الشغل|مديري|باعتلي|بعتلي|كلمني|قابلت|رايح|جاي|انا|أنا|عندي|محتاج|عايز)/;
var V414_WORLD = /(سعر|بكام|بكم|اسعار|أسعار|اخبار|أخبار|الطقس|درجة الحرارة|الدولار|اليورو|مين|امتى|إمتى|ليه|لماذا|ازاي|إزاي|كيف|هل|كام|ايه|إيه|عاصمة|رئيس|مباراة|نتيجة)/;
try {
  needsWebSearch = function (t) {
    var raw = String(t == null ? '' : t);
    var n = norm(raw);
    var bare = n.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    var words = bare.split(' ').filter(Boolean).length;
    var r;
    if (!bare) r = { search: false, reason: 'empty' };
    else if (V414_CMD.test(bare) && words <= 4) r = { search: false, reason: 'command' };
    else if (V414_GREET.test(bare) && words <= 6) r = { search: false, reason: 'greeting' };
    else if (V414_MATH.test(bare) || (/\d/.test(bare) && V414_OP.test(bare) && !V414_WORLD.test(bare))) r = { search: false, reason: 'math' };
    else if (V414_PERSONAL.test(bare) && !V414_WORLD.test(bare)) r = { search: false, reason: 'personal' };
    else r = { search: true, reason: 'world' };
    V414_CHAT = !r.search;
    try { audit('router', raw.slice(0, 100), 'route_decided', r.reason).catch(function () {}); } catch (e) {}
    console.log('[v414] route=' + (r.search ? 'search' : 'chat') + ' reason=' + r.reason);
    return r.search;
  };
  var v414Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var body = s;
    var i = s.indexOf('المصادر:');
    if (i >= 0) body = s.slice(0, i).trim();
    var thin = body.replace(/[\s*_~`]/g, '').length < 8;
    if (i >= 0 && (V414_CHAT || thin)) {
      s = thin ? 'مش فاهم قصدك بالظبط — تقصد إيه؟' : body;
      console.log('[v414] sources block dropped (chat route or empty answer)');
      audit('send', s.slice(0, 100), 'src_block_dropped', V414_CHAT ? 'chat route' : 'empty answer').catch(function () {});
    }
    if (V414_CHAT && /مش لاقي معلومات كافية/.test(s)) {
      s = 'مش فاهم قصدك بالظبط — تقصد إيه؟';
      console.log('[v414] no-results reply blocked on a chat route');
      audit('send', s.slice(0, 100), 'no_results_blocked', 'chat route').catch(function () {});
    }
    return await v414Send(chatId, s);
  };
  console.log('[v414] router order armed');
} catch (e) { console.log('[v414] skip ' + e.message); }
