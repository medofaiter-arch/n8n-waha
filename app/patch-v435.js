// v435: شيل الذيل المقطوع أي كان طوله، وشيل الأقسام الفاضية، وشيل سطر المقدمة اللي بيكلم محمد
try {
  var v435Safe = function (s) {
    var t = String(s == null ? '' : s);
    t = t.replace(/\u0640/g, '');
    t = t.replace(/[^\u0600-\u06FF\u0750-\u077Fa-zA-Z0-9\s.,:;!?%()\[\]\-–—«»"'\/+=*#]/g, '');
    return t.replace(/\s{2,}/g, ' ').trim();
  };
  var v435Ends = function (s) { return /[.!؟:؛»)\]\d%]\s*$/.test(String(s || '').trim()); };
  var v435Chatty = function (s) { return /^(محمد|أهلا|أهلاً|تمام|طبعا|طبعاً|إليك|اليك|دي تقرير|هذا تقرير|بناء ?ً? على)/.test(String(s || '').trim()) || /دي تقرير|ده تقرير|بناء ?ً? على البيانات المتاحة/.test(String(s || '')); };
  var v435Orig = writeReport;
  writeReport = async function (topic, sub, sources) {
    var doc = await v435Orig(topic, sub, sources);
    if (!doc || !doc.sections) return doc;
    var seen = {}, secs = [];
    for (var i = 0; i < doc.sections.length; i++) {
      var sec = doc.sections[i];
      var h = v435Safe(sec.h);
      if (!h || seen[h]) continue;
      seen[h] = 1;
      var isTable = /جدول/.test(h);
      var p = (sec.p || []).map(v435Safe).filter(function (x) { return x.length > 3 && !v435Chatty(x); });
      if (!isTable && p.length) {
        var last = p[p.length - 1];
        if (!v435Ends(last)) { console.log('[v435] dropped a truncated paragraph tail'); p.pop(); }
      }
      var b = (sec.b || []).map(v435Safe).filter(function (x) { return x.length > 2; });
      if (!p.length && !b.length) { console.log('[v435] dropped an empty section: ' + h); continue; }
      secs.push({ h: h, p: p, b: b });
    }
    doc.sections = secs;
    doc.summary = (doc.summary || []).map(v435Safe).filter(function (x) { return x.length > 3 && !v435Chatty(x); });
    doc.title = v435Safe(doc.title);
    return doc;
  };
  console.log('[v435] section cleanup armed');
} catch (e) { console.log('[v435] skip ' + e.message); }
