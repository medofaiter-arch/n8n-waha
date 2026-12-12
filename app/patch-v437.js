// v437: كاتب على أجزاء — خطة 8 إلى 10 أقسام، وبعدها كل 3 أقسام في طلب لوحده، وشيل صفوف الجدول الفاضية
try {
  var v437Old = writeReport;
  var v437Json = function (s) { try { var m = String(s || '').match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } catch (e) { return null; } };
  var v437Ask = async function (prompt, sys) {
    var out = '';
    try { out = await askGemini('research', prompt, 'auto', sys); } catch (e) { console.log('[v437] gemini failed: ' + e.message); }
    if (!out && typeof GROQ_KEY !== 'undefined' && GROQ_KEY) { try { out = await askGroq(prompt, sys); } catch (e) { console.log('[v437] groq failed: ' + e.message); } }
    return out || '';
  };
  var v437EmptyRow = function (x) {
    var t = String(x || '');
    if (/\(\s*\)/.test(t)) return true;
    if (/—\s*—/.test(t)) return true;
    if (/:\s*$/.test(t)) return true;
    return false;
  };
  writeReport = async function (topic, sub, sources) {
    var lines = sources.map(function (s, i) { return '[' + (i + 1) + '] ' + String(s.title || '').slice(0, 120) + ' — ' + s.url + '\n' + String(s.text || '').slice(0, 1400); }).join('\n\n');
    var sys = 'إنت باحث مصري بيكتب تقرير عربي منظم من المصادر اللي تحت بس. ممنوع أي رقم مش موجود في المصادر. كل رقم جنبه رقم مصدره بالشكل [3]. ممنوع تستشهد بويكيبيديا. لو حاجة مش متأكد منها اكتب إنها تقدير. ممنوع تكتب «المصدر» جوه النص، وممنوع جداول ماركداون، وممنوع **.';
    var outline = null;
    try {
      var o = await v437Ask('الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '') +
        'اعمل خطة تقرير طويل: عنوان، ملخص تنفيذي في 5 جمل، و8 إلى 10 أقسام. كل قسم له عنوان ومحور في سطر قصير. غطّي: الأرقام الرسمية، الأثر على التمويل والتشغيل والأسعار، القطاعات الأكثر تأثرًا، المقارنة الدولية، المخاطر، التوقعات، وما ينقص من البيانات.\n' +
        'رد بـ JSON بس: {"title":"...","summary":["جملة"],"sections":[{"h":"عنوان","hint":"المحور"}]}\n\nالمصادر:\n' + lines, sys);
      outline = v437Json(o);
    } catch (e) { console.log('[v437] outline failed: ' + e.message); }
    if (!outline || !outline.sections || outline.sections.length < 6) { console.log('[v437] no outline, falling back to single pass'); return v437Old(topic, sub, sources); }
    var secs = outline.sections.slice(0, 10);
    var out = { title: outline.title || topic, summary: outline.summary || [], sections: [] };
    var batches = [];
    for (var i = 0; i < secs.length; i += 3) batches.push(secs.slice(i, i + 3));
    for (var bi = 0; bi < batches.length; bi++) {
      var want = batches[bi].map(function (s) { return '- ' + s.h + (s.hint ? ' (المحور: ' + s.hint + ')' : ''); }).join('\n');
      var done = out.sections.map(function (s) { return s.h; }).join(' | ');
      var prompt = 'الموضوع: ' + topic + '\nاكتب الأقسام دي بس، كل قسم من 3 إلى 4 فقرات، كل فقرة من 3 إلى 5 جمل، وبإجمالي مش أقل من 900 كلمة في الرد ده. ممنوع تكرر نفس الجملة أو نفس الفكرة بصيغة تانية.' +
        (done ? '\n\nالأقسام اللي اتكتبت خلاص (متكررهاش): ' + done : '') + '\n\nالأقسام المطلوبة:\n' + want +
        '\n\nرد بـ JSON بس: {"sections":[{"h":"عنوان","p":["فقرة"],"b":["نقطة"]}]}\n\nالمصادر:\n' + lines;
      var part = v437Json(await v437Ask(prompt, sys));
      var got = (part && part.sections) || [];
      out.sections = out.sections.concat(got);
      console.log('[v437] part ' + (bi + 1) + '/' + batches.length + ' sections=' + got.length);
    }
    if (out.sections.length < 5) { console.log('[v437] too few sections, falling back'); return v437Old(topic, sub, sources); }
    var seenPara = {};
    var clean = [];
    for (var k = 0; k < out.sections.length; k++) {
      var s = out.sections[k];
      var ps = [];
      for (var q = 0; q < (s.p || []).length; q++) {
        var para = String(s.p[q] || '').trim();
        if (!para || v437EmptyRow(para)) continue;
        var key = para.replace(/\s+/g, ' ').slice(0, 70);
        if (seenPara[key]) { console.log('[v437] dropped a repeated paragraph'); continue; }
        seenPara[key] = 1;
        ps.push(para);
      }
      var bs = (s.b || []).map(function (x) { return String(x || '').trim(); }).filter(function (x) { return x && !v437EmptyRow(x); });
      if (!ps.length && !bs.length) { console.log('[v437] dropped a section with no content'); continue; }
      clean.push({ h: s.h, p: ps, b: bs });
    }
    out.sections = clean;
    var words = 0;
    for (var w = 0; w < clean.length; w++) for (var z = 0; z < clean[w].p.length; z++) words += clean[w].p[z].split(/\s+/).length;
    console.log('[v437] wrote sections=' + clean.length + ' words~' + words);
    return out;
  };
  console.log('[v437] multi-part writer armed');
} catch (e) { console.log('[v437] skip ' + e.message); }
