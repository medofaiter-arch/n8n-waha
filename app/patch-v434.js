// v434: تنقية النص متلمسش جداول الأرقام ولا النقط، والعنوان ميتيمش في آخر الصفحة
try {
  var v434Safe = function (s) {
    var t = String(s == null ? '' : s);
    t = t.replace(/\u0640/g, '');
    t = t.replace(/[^\u0600-\u06FF\u0750-\u077Fa-zA-Z0-9\s.,:;!?%()\[\]\-–—«»"'\/+=*#]/g, '');
    return t.replace(/\s{2,}/g, ' ').trim();
  };
  var v434Ends = function (s) { return /[.!؟:؛»)\]\d%]\s*$/.test(String(s || '').trim()); };
  var v434Orig = writeReport;
  writeReport = async function (topic, sub, sources) {
    var doc = await v434Orig(topic, sub, sources);
    if (!doc || !doc.sections) return doc;
    var seen = {}, secs = [];
    for (var i = 0; i < doc.sections.length; i++) {
      var sec = doc.sections[i];
      var h = v434Safe(sec.h);
      if (!h) continue;
      if (seen[h]) { console.log('[v434] dropped a duplicate section: ' + h); continue; }
      seen[h] = 1;
      var isTable = /جدول/.test(h);
      var p = (sec.p || []).map(v434Safe).filter(function (x) { return x.length > 3; });
      if (!isTable && p.length) {
        var last = p[p.length - 1];
        if (last.length > 60 && !v434Ends(last)) { console.log('[v434] dropped a truncated paragraph tail'); p.pop(); }
      }
      var b = (sec.b || []).map(v434Safe).filter(function (x) { return x.length > 2; });
      secs.push({ h: h, p: p, b: b });
    }
    doc.sections = secs;
    doc.summary = (doc.summary || []).map(v434Safe).filter(function (x) { return x.length > 3; });
    doc.title = v434Safe(doc.title);
    return doc;
  };
  console.log('[v434] section cleanup armed');
} catch (e) { console.log('[v434] skip ' + e.message); }
