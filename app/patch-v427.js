// v427: كاتب التقرير بيكتب على مرحلتين — تقرير طويل منظم بجدول أرقام وخاتمة
try {
  var v427Parse = function (s) {
    var m = String(s || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (e) { return null; }
  };
  var v427Call = async function (sys, ask) {
    var out = '';
    try { out = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[v427] write call failed: ' + e.message); }
    var d = v427Parse(out);
    if (!d && GROQ_KEY) {
      try { d = v427Parse(await askGroq(ask, sys)); } catch (e) { console.log('[v427] groq failed: ' + e.message); }
    }
    return d;
  };
  writeReport = async function (topic, sub, sources) {
    var lines = (sources || []).slice(0, 20).map(function (s, i) {
      return '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 2500);
    }).join('\n\n');
    var sys = 'إنت باحث مصري بتكتب تقرير عربي منظم من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه رقم مصدره بالشكل [3]. ممنوع تستشهد بويكيبيديا. لو حاجة تقديرية قول إنها تقدير. ممنوع ** وممنوع جداول ماركداون وممنوع تكتب كلمة «المصدر» جوه النص. رد بـ JSON بس.';
    var head = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '');
    var part1 = await v427Call(sys, head + 'اكتب الجزء الأول من التقرير: عنوان + ملخص تنفيذي في 5 جمل + 6 أقسام. كل قسم: عنوان، و3 فقرات (كل فقرة من 60 لـ90 كلمة)، ونقطتين لو يفيد. كل فقرة لازم تنتهي بمرجع [رقم] من المصادر.\nرد بالشكل: {"title":"...","summary":["..."],"sections":[{"h":"...","p":["..."],"b":["..."]}]}\n\nالمصادر:\n' + lines);
    if (!part1 || !part1.sections || !part1.sections.length) return part1;
    var part2 = await v427Call(sys, head + 'الجزء الأول اتكتب عن: ' + part1.sections.map(function (s) { return s.h; }).join(' | ') + '\nاكتب الجزء التاني بزوايا مختلفة (أرقام رسمية، الأثر على التمويل والتشغيل والأسعار، القطاعات الأكثر تأثرًا، مقارنة دولية، التوقعات، وما ينقص من البيانات): 6 أقسام بنفس الطريقة، وبعدهم قسم اسمه «جدول الأرقام» نقاطه بالشكل: «الرقم — قيمته — [رقم المصدر] — مؤكد» أو «— تقدير»، وبعدهم قسم «الخاتمة والتوصيات» فيه 3 فقرات.\nرد بالشكل: {"sections":[{"h":"...","p":["..."],"b":["..."]}]}\n\nالمصادر:\n' + lines);
    if (part2 && part2.sections && part2.sections.length) {
      part1.sections = part1.sections.concat(part2.sections);
      console.log('[v427] two-pass report sections=' + part1.sections.length);
    } else {
      console.log('[v427] second pass empty, keeping the first');
    }
    return part1;
  };
  console.log('[v427] long two-pass writer armed');
} catch (e) { console.log('[v427] skip ' + e.message); }
