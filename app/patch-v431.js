// v431: الكاتب بيكتب نص عادي على ٤ أجزاء — مفيش JSON يقع، والتقرير يطلع طويل
try {
  var v431ParseDoc = function (txt, topic) {
    var out = { title: '', summary: [], sections: [] };
    var cur = null, first = true;
    var lines = String(txt || '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i] || '').replace(/\*\*/g, '').trim();
      if (!ln) continue;
      if (ln.indexOf('##') === 0) {
        var h = ln.replace(/^#+\s*/, '').trim();
        if (!h) continue;
        cur = { h: h, p: [], b: [] };
        out.sections.push(cur);
        first = false;
        continue;
      }
      if (first && !out.title && ln.length < 90 && !/[.!؟]$/.test(ln)) { out.title = ln; first = false; continue; }
      first = false;
      if (!cur) { cur = { h: 'نظرة عامة', p: [], b: [] }; out.sections.push(cur); }
      if (/^[-•*]\s+/.test(ln)) cur.b.push(ln.replace(/^[-•*]\s+/, ''));
      else cur.p.push(ln);
    }
    if (!out.title) out.title = topic;
    return out;
  };
  writeReport = async function (topic, sub, sources) {
    var lines = (sources || []).slice(0, 18).map(function (s, i) {
      return '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 2000);
    }).join('\n\n');
    var sys = 'إنت باحث مصري بتكتب تقرير عربي منظم من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر، وكل رقم جنبه رقم مصدره بالشكل [3]. لو حاجة تقديرية قول إنها تقدير. ممنوع ** وممنوع جداول ماركداون. اكتب نص عادي بس.';
    var head = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '');
    var plans = [
      'اكتب سطر العنوان لوحده، وبعده «## الملخص التنفيذي» وخمس جمل كل واحدة سطر، وبعده ٣ أقسام عن الأرقام الرسمية والسياق الاقتصادي. كل قسم: «## عنوان» وبعده ٣ فقرات، كل فقرة من 60 لـ90 كلمة وتنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام تانية بزوايا مختلفة: الأثر على الطبقة الوسطى، الأسعار والاستهلاك، والتشغيل والتمويل. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب ٣ أقسام تانية: القطاعات الأكثر تأثرًا، المقارنة الدولية، والتوقعات. كل قسم «## عنوان» و٣ فقرات من 60 لـ90 كلمة، كل فقرة تنتهي بمرجع [رقم].',
      'اكتب «## جدول الأرقام» وفيه نقاط بالشكل: الرقم — قيمته — [رقم المصدر] — مؤكد أو تقدير. وبعده «## الخاتمة والتوصيات» وفيه ٣ فقرات من 60 لـ90 كلمة.'
    ];
    var chunks = [];
    for (var i = 0; i < plans.length; i++) {
      var ask = head + plans[i] + '\n\nالمصادر:\n' + lines;
      var txt = '';
      try { txt = await askGemini('research', ask, 'auto', sys); } catch (e) { console.log('[v431] write ' + (i + 1) + ' failed: ' + e.message); }
      if (!txt && typeof GROQ_KEY !== 'undefined' && GROQ_KEY) { try { txt = await askGroq(ask, sys); } catch (e) {} }
      if (txt && String(txt).trim()) { chunks.push(String(txt)); console.log('[v431] part ' + (i + 1) + ' words=' + String(txt).split(/\s+/).length); }
    }
    if (!chunks.length) return null;
    var doc = v431ParseDoc(chunks.join('\n'), topic);
    if (!doc.sections.length) return null;
    return doc;
  };
  console.log('[v431] plain four-part writer armed');
} catch (e) { console.log('[v431] skip ' + e.message); }
