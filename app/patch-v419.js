// v419: البحث مش افتراضي — بيشتغل بس لو الرسالة سؤال واضح عن العالم. أي شك = محادثة
try {
  var V419_WORLD = /(سعر|بكام|بكم|اسعار|أسعار|اخبار|أخبار|الطقس|درجة الحرارة|الدولار|اليورو|الذهب|مين|امتى|إمتى|ليه|لماذا|ازاي|إزاي|كيف|هل|كام|ايه|إيه|عاصمة|رئيس|مباراة|نتيجة|معنى|يعني ايه|تعريف|معلومات عن|ابحث|قارن|الفرق بين|افضل|أفضل|ازاي اتعلم|علاج|اعراض|أعراض|مواعيد|تذاكر|فيلم|مسلسل)/;
  var V419_PERSONAL = /(باعتلي|بعتلي|بيقولي|قالي|كلّمني|كلمني|صاحبي|صحبي|التاجر|المدير|مديري|قابلت|رايح|جاي|عندي|هعمل|عايز اروح|عايز أروح|امي|أمي|ابويا|أبويا|اهلي|أهلي|مراتي|الشغل|شغلي)/;
  var V419_CMD = /^(تقرير|التقرير|الحاله|الحالة|حالتك|حالة|شغل الخدمه|شغل الخدمة|قفل الخدمه|قفل الخدمة|اصحى|نام|وقف|ابدا|ابدأ)( |$)/;
  var V419_GREET = /^(السلام|سلام|صباح|مساء|اهلا|أهلا|هاي|هلا|ازيك|إزيك|اخبارك|أخبارك|شكرا|شكرًا|تسلم|تمام|ماشي|اوك|أوك|انت مين|إنت مين|انتي مين|إنتي مين)( |$)/;
  var V419_MATH = /(احسب|كام يساوي|كم يساوي|احسبها|احسبلي)/;
  var V419_OP = /(×|\*|\+|÷|في|زائد|ناقص|ضرب|قسمة)/;
  var v419Route = needsWebSearch;
  needsWebSearch = function (t) {
    var raw = String(t == null ? '' : t);
    var n = norm(raw);
    var bare = n.replace(/[^\u0600-\u06FFa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    var words = bare.split(' ').filter(Boolean).length;
    var skip = function (why) {
      V414_CHAT = true;
      try { audit('router', raw.slice(0, 100), 'search_skipped_reason', why).catch(function () {}); } catch (e) {}
      console.log('[v419] route=chat skip=' + why);
      return false;
    };
    if (!bare) return skip('empty');
    if (V419_CMD.test(bare) && words <= 4) return skip('command');
    if (V419_GREET.test(bare) && words <= 6) return skip('greeting');
    if (V419_MATH.test(bare) || (/\d/.test(bare) && V419_OP.test(bare) && !V419_WORLD.test(bare))) return skip('math');
    if (/(باعتلي|بعتلي|بيقولي|قالي)/.test(bare)) return skip('someone-told-me');
    if (V419_PERSONAL.test(bare)) return skip('personal');
    if (/["«”]/.test(raw) || /[:：]\s*\S{15,}/.test(raw)) return skip('quoted-text');
    if (!V419_WORLD.test(bare)) return skip('no-world-question');
    V414_CHAT = false;
    try { audit('router', raw.slice(0, 100), 'route_decided', 'world').catch(function () {}); } catch (e) {}
    console.log('[v419] route=search reason=world');
    return true;
  };
  console.log('[v419] search is opt-in only');
} catch (e) { console.log('[v419] skip ' + e.message); }
