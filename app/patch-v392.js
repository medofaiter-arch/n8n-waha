// v392: domains block from every gathered source, and stop the addressee/subject mix-up
try {
  var v392Hosts = [];
  var v392G = gatherSources;
  gatherSources = async function (q, n) {
    var r = await v392G(q, n);
    try {
      var srcs = (r && r.sources) || [];
      for (var i = 0; i < srcs.length; i++) {
        try { var h = String(new URL(srcs[i].url).hostname).replace(/^www\./, '').toLowerCase(); if (h && v392Hosts.indexOf(h) < 0) v392Hosts.push(h); } catch (e) {}
      }
    } catch (e) {}
    return r;
  };
  console.log('[v392] host capture armed');
} catch (e) { console.log('[v392] gather wrap skip ' + e.message); }
try {
  var v392S = onChatSearchAnswer;
  onChatSearchAnswer = async function (chatId, q) {
    v392Hosts = [];
    var out = await v392S(chatId, q);
    try {
      var t = String(out == null ? '' : out);
      if (t && t.indexOf('المصادر:') < 0 && t.indexOf('المصادر اللي دوّرت فيها') < 0) {
        var doms = v392Hosts.filter(function (h) { return !/youtube|youtu\.be|facebook|instagram|tiktok|twitter|x\.com|pinterest/.test(h); }).slice(0, 4);
        if (doms.length) {
          t = t + '\n\nالمصادر: ' + doms.join(' · ');
          audit('src_block', t.slice(-100), 'src_block_added', doms.length + ' domains').catch(function () {});
          console.log('[v392] sources appended in onChatSearchAnswer (' + doms.length + ')');
        }
      }
      return t;
    } catch (e) { return out; }
  };
  console.log('[v392] sources at answer time armed');
} catch (e) { console.log('[v392] answer wrap skip ' + e.message); }
try {
  var v392P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v392P(chatId, incoming, text, regen, opts);
    var s = String(r == null ? '' : r);
    s = s.replace(/(^|[\s،.؟!:\n])(انت|إنت)\s+([\u0621-\u064A]+(?:\s+[\u0621-\u064A]+)?)\s*،/g, function (m, pre, pr, w) {
      if (/^(بتحب|بتقول|بتعمل|بتشتغل|عايز|محتاج|فاكر|لسه|بين|بيت|بيع|في|من|على|اللي|هنا|كده)/.test(w)) return m;
      console.log('[v392] addressee/subject fix: ' + w);
      return pre + 'هو ' + w + '،';
    });
    return s;
  };
  console.log('[v392] addressee fix armed');
} catch (e) { console.log('[v392] presend wrap skip ' + e.message); }
try {
  var v392fix = v391fixPrompt;
  v391fixPrompt = function (s) {
    var t = v392fix(s);
    try {
      t = t.replace(/أو تتكلم عن محمد بصيغة الغائب أو تحوّل الكلام له[^.]*\./g, ' إنت اللي بترد، ومتوجهش كلامك لأي حد غير المستخدم؛ لو بتتكلم عن شخص أو حاجة تانية استخدم ضميرها (هو/هي). ');
    } catch (e) {}
    return t;
  };
  console.log('[v392] prompt phrase sanitizer armed');
} catch (e) { console.log('[v392] prompt fix skip ' + e.message); }
