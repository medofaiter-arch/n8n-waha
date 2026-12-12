// v438: كاتب طويل — ١٠ أجزاء عبر geminiText (بلا سقف ٥٠٠ توكن ولا تعليمات اختصار)
try {
  var v438Base = writeReport;
  writeReport = async function (topic, sub, sources) {
    var lines = (sources || []).slice(0, 18).map(function (s, i) {
      return '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 2200);
    }).join('\n\n');
    var sys = [
      'إنت باحث مصري بتكتب تقرير عربي طويل ومنظم من المصادر اللي تحت بس.',
      'ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه رقم مصدره بالشكل [3].',
      'لو حاجة تقديرية قول إنها تقدير. ممنوع ** وممنوع جداول ماركداون وممنوع حرف الكشيدة (ـ) جوه الكلمات.',
      'ممنوع تكرر نفس الجملة أو نفس الفكرة بصيغة تانية — كل فقرة تجيب حاجة جديدة.',
      'اكتب نص عادي بس، بلا مقدمات ولا اعتذار.',
    ].join(' ');
    var head = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '');
    var plans = [
      'اكتب سطر العنوان لوحده، وبعده ٣ أقسام عن الأرقام الرسمية والسياق الاقتصادي. كل قسم: «## عنوان» وبعده ٤ فقرات، كل فقرة من ٧٠ لـ١٠٠ كلمة وتنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: الأثر على الطبقة الوسطى، الأسعار والاستهلاك، والقوة الشرائية للأسر. كل قسم «## عنوان» و٤ فقرات من ٧٠ لـ١٠٠ كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: التشغيل والأجور، التمويل والاستثمار، والسياسات الحكومية. كل قسم «## عنوان» و٤ فقرات من ٧٠ لـ١٠٠ كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: القطاعات الأكثر تأثرًا، المقارنة الدولية مع دول مشابهة، ورد فعل الأسر والتحول للسلع الأرخص. كل قسم «## عنوان» و٤ فقرات من ٧٠ لـ١٠٠ كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: سوق الإيجارات وتطوره، الضغوط على المطورين، وما يقوله الخبراء في المصادر. كل قسم «## عنوان» و٤ فقرات من ٧٠ لـ١٠٠ كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام: التوقعات للسنة الجاية، المخاطر المحتملة، وما ينقص من البيانات. كل قسم «## عنوان» و٤ فقرات من ٧٠ لـ١٠٠ كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب «## جدول الأرقام» وفيه من ١٠ لـ١٢ نقطة بالشكل: الرقم — قيمته — [رقم المصدر] — مؤكد أو تقدير. ممنوع سطر من غير قيمة.',
      'اكتب «## الخاتمة والتوصيات» وفيه ٥ فقرات من ٧٠ لـ١٠٠ كلمة، وكل توصية مربوطة برقم من التقرير.',
    ];
    var chunks = [];
    for (var i = 0; i < plans.length; i++) {
      var ask = head + plans[i] + '\n\nالمصادر:\n' + lines;
      var txt = '';
      try { txt = await geminiText(sys, ask, 2400); } catch (e) { console.log('[v438] part ' + (i + 1) + ' failed: ' + e.message); }
      if (!txt && typeof GROQ_KEY !== 'undefined' && GROQ_KEY) { try { txt = await askGroq(ask, sys); } catch (e) {} }
      if (txt && String(txt).trim()) { chunks.push(String(txt)); console.log('[v438] part ' + (i + 1) + ' words=' + String(txt).split(/\s+/).length); }
      else console.log('[v438] part ' + (i + 1) + ' empty');
    }
    if (!chunks.length) { console.log('[v438] nothing written, falling back'); return v438Base(topic, sub, sources); }
    var doc = null;
    try { doc = v431ParseDoc(chunks.join('\n'), topic); } catch (e) { console.log('[v438] parse failed: ' + e.message); }
    if (!doc || !doc.sections || !doc.sections.length) { console.log('[v438] parse empty, falling back'); return v438Base(topic, sub, sources); }
    return doc;
  };
  console.log('[v438] long writer armed');
} catch (e) { console.log('[v438] skip ' + e.message); }
