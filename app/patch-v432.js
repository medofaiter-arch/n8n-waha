// v432: تقرير أطول (٧ أجزاء)، بلا «الملخص» مكرر، وبلا كشيدة
try {
  var v432Clean = function (s) { return String(s == null ? '' : s).replace(/\u0640/g, ''); };
  var v432Doc = function (doc) {
    if (!doc) return doc;
    doc.title = v432Clean(doc.title);
    doc.summary = (doc.summary || []).map(v432Clean);
    doc.sections = (doc.sections || []).map(function (sec) {
      return { h: v432Clean(sec.h), p: (sec.p || []).map(v432Clean), b: (sec.b || []).map(v432Clean) };
    });
    return doc;
  };
  var v432Base = writeReport;
  writeReport = async function (topic, sub, sources) {
    var lines = (sources || []).slice(0, 18).map(function (s, i) {
      return '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 2000);
    }).join('\n\n');
    var sys = 'إنت باحث مصري بتكتب تقرير عربي منظم من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه رقم مصدره بالشكل [3]. لو حاجة تقديرية قول إنها تقدير. ممنوع ** وممنوع جداول ماركداون وممنوع حرف الكشيدة (ـ) جوه الكلمات. اكتب نص عادي بس.';
    var head = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '');
    var plans = [
      'اكتب سطر العنوان لوحده، وبعده ٣ أقسام عن الأرقام الرسمية والسياق الاقتصادي. كل قسم: «## عنوان» وبعده ٣ فقرات، كل فقرة من 60 لـ90 كلمة وتنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: الأثر على الطبقة الوسطى، الأسعار والاستهلاك، والقوة الشرائية للأسر. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: التشغيل والأجور، التمويل والاستثمار، والسياسات الحكومية. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: القطاعات الأكثر تأثرًا، المقارنة الدولية مع دول مشابهة، ورد فعل الأسر والتحول للسلع الأرخص. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: التوقعات للسنة الجاية، المخاطر المحتملة، وما ينقص من البيانات. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب «## جدول الأرقام» وفيه ١٠ نقاط بالشكل: الرقم — قيمته — [رقم المصدر] — مؤكد أو تقدير.',
      'اكتب «## الخاتمة والتوصيات» وفيه ٤ فقرات من 60 لـ90 كلمة، وكل توصية مربوطة برقم من التقرير.'
    ];
    var chunks = [];
    for (var i = 0; i < plans.length; i++) {
      var ask = head + plans[i] + '\n\nالمصادر:\n' + lines;
      var txt = '';
      try { txt = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[v432] write ' + (i + 1) + ' failed: ' + e.message); }
      if (!txt && typeof GROQ_KEY !== 'undefined' && GROQ_KEY) { try { txt = await askGroq(ask, sys); } catch (e) {} }
      if (txt && String(txt).trim()) { chunks.push(String(txt)); console.log('[v432] part ' + (i + 1) + ' words=' + String(txt).split(/\s+/).length); }
    }
    if (!chunks.length) return v432Base(topic, sub, sources);
    var doc = v431ParseDoc(chunks.join('\n'), topic);
    if (!doc || !doc.sections.length) return v432Base(topic, sub, sources);
    return v432Doc(doc);
  };
  console.log('[v432] seven-part writer armed');
} catch (e) { console.log('[v432] skip ' + e.message); }
