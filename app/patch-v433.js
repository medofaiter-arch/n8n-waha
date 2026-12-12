// v433: مفيش نص مقطوع، مفيش رموز مش في الخط، ومفيش عنوان مكرر
try {
  var v433Safe = function (s) {
    var t = String(s == null ? '' : s);
    t = t.replace(/\u0640/g, '');
    t = t.replace(/[^\u0600-\u06FF\u0750-\u077Fa-zA-Z0-9\s.,:;!?%()\[\]\-–—«»"'\/+=*#]/g, '');
    return t.replace(/\s{2,}/g, ' ').trim();
  };
  var v433Ends = function (s) { return /[.!؟:؛»)\]]\s*$/.test(String(s || '').trim()); };
  var v433Trim = function (txt) {
    var lines = String(txt || '').split('\n');
    while (lines.length) {
      var last = lines[lines.length - 1].trim();
      if (!last) { lines.pop(); continue; }
      if (last.indexOf('##') === 0) { lines.pop(); continue; }
      if (v433Ends(last)) break;
      console.log('[v433] dropped a truncated tail: ' + last.slice(0, 40));
      lines.pop();
    }
    return lines.join('\n');
  };
  var v433Orig = writeReport;
  writeReport = async function (topic, sub, sources) {
    var doc = await v433Orig(topic, sub, sources);
    if (!doc || !doc.sections) return doc;
    var seen = {}, secs = [];
    for (var i = 0; i < doc.sections.length; i++) {
      var sec = doc.sections[i];
      var h = v433Safe(sec.h);
      if (!h) continue;
      if (seen[h]) { console.log('[v433] dropped a duplicate section: ' + h); continue; }
      seen[h] = 1;
      var p = (sec.p || []).map(v433Safe).filter(function (x) { return x.length > 3; });
      var p2 = p.slice();
      while (p2.length && !v433Ends(p2[p2.length - 1])) { console.log('[v433] dropped a truncated paragraph tail'); p2.pop(); }
      var b = (sec.b || []).map(v433Safe).filter(function (x) { return x.length > 2; });
      secs.push({ h: h, p: p2, b: b });
    }
    doc.sections = secs;
    doc.summary = (doc.summary || []).map(v433Safe).filter(function (x) { return x.length > 3; });
    doc.title = v433Safe(doc.title);
    return doc;
  };
  console.log('[v433] sanitize + dedupe + trim armed');
} catch (e) { console.log('[v433] skip ' + e.message); }
