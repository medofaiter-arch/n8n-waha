// v452: شات محمد إيهاب اتشال من OWN_IDS — كان متسجل كأنه شات محمد، فكل بوابة كانت بتعدّيه
try {
  var v452Allow = new Set(['201030703861@c.us', '262271693459@lid'.replace('262271693459', '262921271693459')]);
  var v452Clean = function (tag) {
    var dropped = [];
    try {
      Array.from(OWN_IDS).forEach(function (id) {
        if (!v452Allow.has(String(id))) { OWN_IDS.delete(id); dropped.push(String(id)); }
      });
    } catch (e) {}
    if (dropped.length) console.log('[v452] ' + tag + ' dropped from OWN_IDS: ' + dropped.join(', '));
    return dropped;
  };
  v452Clean('boot');
  try { console.log('[v452] own ids: ' + Array.from(OWN_IDS).join(', ')); } catch (e) {}
  setInterval(function () { v452Clean('sweep'); }, 30000);
  var v452GateBase = (typeof outboundAllowed === 'function') ? outboundAllowed : null;
  if (v452GateBase) {
    globalThis.outboundAllowed = async function (chatId, kind) {
      v452Clean('pre-gate');
      return v452GateBase(chatId, kind);
    };
  }
  console.log('[v452] own-id guard armed');
} catch (e) { console.log('[v452] skip ' + e.message); }


// v454: توحيد بوابة النص على outboundAllowed — قرار واحد لكل إرسال نصي
try {
  var v454Base = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var g = (typeof outboundAllowed === 'function') ? await outboundAllowed(c, 'text') : { ok: true };
    if (!g.ok) {
      console.log('[v454] text gate_denied chat=' + c + ' reason=' + g.reason);
      return false;
    }
    return v454Base(chatId, text, opts);
  };
  console.log('[v454] text send unified on outboundAllowed (patch-v452)');
} catch (e) { console.log('[v454] skip ' + e.message); }

// v455: حارس WAHA — يلاحظ إن WAHA مش بيرد، يسجل، ويعيد تشغيله بعد ٥ دقايق
try {
  var v455Fails = 0;
  var v455Tick = async function () {
    var ok = false;
    try {
      var r = await fetch('http://127.0.0.1:3000/ping', { signal: AbortSignal.timeout(8000) });
      ok = r.status === 200;
    } catch (e) { ok = false; }
    if (ok) {
      if (v455Fails >= 3) console.log('[v455] waha back after ' + v455Fails + ' failed pings');
      v455Fails = 0;
      return;
    }
    v455Fails++;
    if (v455Fails === 3) {
      console.log('[v455] waha_down (3 failed pings)');
      try { await audit('system', 'waha', 'waha_down', 'v455 ping failed 3x'); } catch (e) {}
    }
    if (v455Fails >= 10) {
      console.log('[v455] waha_restart: killing hung WAHA after ' + v455Fails + ' failed pings');
      try { await audit('system', 'waha', 'waha_restart', 'v455 pkill after ' + v455Fails + ' failed pings'); } catch (e) {}
      try { require('child_process').exec('pkill -f "dist/main" || true', function () {}); } catch (e) {}
      v455Fails = 0;
    }
  };
  setInterval(function () { v455Tick().catch(function () {}); }, 30000);
  console.log('[v455] waha watchdog armed (30s ping, restart after ~5min down)');
} catch (e) { console.log('[v455] skip ' + e.message); }




// v460: بوابة الرد الفاضي — أي نص فاضي أو مسافات بس ميتسجلش كأنه اتبعت
try {
  var v460Base = send;
  send = async function (chatId, text, opts) {
    var raw = String(text == null ? '' : text);
    var clean = raw.replace(/[\s\u200b\u200c\u200d\ufeff]+/g, ' ').trim();
    if (!clean) {
      console.log('[v460] empty_reply blocked chat=' + String(chatId || ''));
      try { await audit(String(chatId || ''), 'empty_reply', 'empty_reply', 'v460 blocked empty text'); } catch (e) {}
      return false;
    }
    return v460Base(chatId, text, opts);
  };
  console.log('[v460] empty-reply gate armed');
} catch (e) { console.log('[v460] skip ' + e.message); }


// v461: طابور التقارير — تقرير واحد في نفس الوقت، الباقي يستنى دوره
try {
  var v461Busy = false;
  var v461Waiters = [];
  var v461Base = researchReport;
  researchReport = async function (topic, cid, opts) {
    if (v461Busy) {
      console.log('[v461] report queued behind a running one');
      await new Promise(function (res) { v461Waiters.push(res); });
    }
    v461Busy = true;
    try { return await v461Base(topic, cid, opts); }
    finally {
      v461Busy = false;
      var nx = v461Waiters.shift();
      if (nx) nx();
    }
  };
  console.log('[v461] report queue armed (one at a time)');
} catch (e) { console.log('[v461] skip ' + e.message); }


// v462: بلوك المصادر من بحث نفس الرسالة بس — ممنوع يتضاف من بولات قديمة
try {
  var v462P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var o = opts || {};
    var r = await v462P(chatId, incoming, text, regen, o);
    var s = String(r == null ? '' : r);
    var hadOwn = String(o.srcText || '').trim().length > 0;
    if (!hadOwn) {
      var before = s;
      s = s.replace(/\n*\s*المصادر اللي دوّرت فيها:\s*[^\n]*\s*$/g, '').replace(/\n*\s*المصادر:\s*[^\n]*\s*$/g, '').trim();
      if (s !== before) {
        console.log('[v462] dropped a sources block with no search this turn');
        try { await audit('src_block', s.slice(-100), 'src_block_dropped', 'v462 no search this turn'); } catch (e) {}
      }
    }
    return s;
  };
  console.log('[v462] sources block only from this turn\'s search');
} catch (e) { console.log('[v462] skip ' + e.message); }

// v463: أسئلة شخصية أو عن ليث نفسه ممنوع تروح لمزوّد بحث خارجي
try {
  var v463Base = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q || '');
    if (/(أنا مين|انا مين|مين أنا|مين انا|بالنسبة لك|بالنسبالك|رقم موبايل|رقم تليفون|رقم الموبايل|انت مين|إنت مين|انتي مين|إنتي مين|عن نفسك|بتعرفني|تعرفني|علاقتنا|بيني وبينك)/.test(t)) {
      console.log('[v463] personal question, search skipped');
      try { audit('search', t.slice(0, 80), 'search_skipped_personal', 'v463 personal'); } catch (e) {}
      return false;
    }
    return v463Base(q);
  };
  console.log('[v463] personal questions never hit a search provider');
} catch (e) { console.log('[v463] skip ' + e.message); }


// v464: سلسلة الرد الفاضي — إعادة توليد مرتين وبعدها بديل مسجل. مفيش مستخدم يخرج من غير رد
try {
  var v464Base = presendPass;
  var v464Fallback = 'معلش، مش قادر أرد دلوقتي — جرّب تاني 🙏';
  var v464Clean = function (x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); };
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var out = await v464Base(chatId, incoming, text, regen, opts);
    if (v464Clean(out)) return out;
    if (typeof regen === 'function') {
      for (var k = 1; k <= 2; k++) {
        try {
          var r = await regen();
          if (v464Clean(r)) {
            console.log('[v464] regenerated (try ' + k + ') chat=' + chatId);
            try { await audit(chatId, 'reply_regenerated', 'reply_regenerated', 'v464 retry ' + k); } catch (e) {}
            return await v464Base(chatId, incoming, r, null, opts);
          }
          console.log('[v464] regen try ' + k + ' still empty');
        } catch (e) { console.log('[v464] regen try ' + k + ' failed: ' + e.message); }
      }
    }
    console.log('[v464] fallback_sent chat=' + chatId);
    try { await audit(chatId, 'fallback_sent', 'fallback_sent', 'v464 empty after 2 retries'); } catch (e) {}
    return v464Fallback;
  };
  console.log('[v464] empty reply chain armed (regen x2 then fallback)');
} catch (e) { console.log('[v464] skip ' + e.message); }


// v466: صيغة السؤال (مذكر/مؤنث) مش بتغيّر هوية ليث — كل أشكال السؤال تروح بلوك التعريف
try {
  var v466Base = identityReply;
  identityReply = function (t) {
    var r = v466Base(t);
    if (r) return r;
    var s = String(t == null ? '' : t).trim();
    if (!s || s.length > 80) return '';
    var n = (typeof norm === 'function') ? norm(s) : s;
    if (/(انتي مين|انت مين|مين انت|مين انتي|انتى مين|انت مين انت|انتي مين انت|مين انت بالظبط|انت مين بالظبط|انتي مين بالظبط|هو انت مين)/.test(n)) {
      console.log('[v466] identity answered (broadened forms)');
      try { audit('identity', s.slice(0, 80), 'identity', 'v466 broadened identity forms'); } catch (e) {}
      return (typeof IDENTITY_ANSWER === 'string' && IDENTITY_ANSWER) ? IDENTITY_ANSWER : 'أنا ليث، مساعد محمد الشخصي.';
    }
    return r;
  };
  console.log('[v466] identity forms broadened (masculine/feminine)');
} catch (e) { console.log('[v466] skip ' + e.message); }

// v466b: تعريف search_ok — علم بيقول إن فيه بحث فعلي حصل في الدورة دي
try {
  if (typeof globalThis.search_ok === 'undefined') globalThis.search_ok = 0;
  var v466bP = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var o = opts || {};
    globalThis.search_ok = String(o.srcText || '').trim().length > 0 ? 1 : 0;
    console.log('[v466] search_ok=' + globalThis.search_ok + ' chat=' + chatId);
    return await v466bP(chatId, incoming, text, regen, o);
  };
  console.log('[v466] search_ok tracked per turn');
} catch (e) { console.log('[v466b] skip ' + e.message); }

// v469: حارس التعليق — لو التوليد علّق، بديل مسجل بدل ما المستخدم يفضل مستني
try {
  var v469Base = composeDraft;
  var v469Limit = 45000;
  composeDraft = async function (incoming, force, chatId, opts) {
    var out = await Promise.race([
      v469Base(incoming, force, chatId, opts),
      new Promise(function (res) { setTimeout(function () { res('__V469_TIMEOUT__'); }, v469Limit); })
    ]);
    if (out === '__V469_TIMEOUT__') {
      console.log('[v469] generation timed out after ' + v469Limit + 'ms chat=' + chatId);
      try { await audit(String(chatId || ''), 'generation_timeout', 'fallback_sent', 'v469 timeout ' + v469Limit + 'ms'); } catch (e) {}
      return 'معلش، الرد واخد وقت أطول من المعتاد — ابعتلي تاني 🙏';
    }
    return out;
  };
  console.log('[v469] reply watchdog armed (' + v469Limit + 'ms)');
} catch (e) { console.log('[v469] skip ' + e.message); }

// v471: إعادة تدوير WAHA عند سقف RSS في لحظة هادية (الجلسة محفوظة في Postgres، مفيش QR)
try {
  var v471Ceil = 380;
  var v471LastMsg = Date.now();
  var v471Base = handleMessage;
  handleMessage = async function (p) { v471LastMsg = Date.now(); return v471Base(p); };
  var v471Rss = function () {
    var fs2 = require('fs');
    var total = 0;
    var dirs = [];
    try { dirs = fs2.readdirSync('/proc'); } catch (e) { return 0; }
    for (var i = 0; i < dirs.length; i++) {
      var d = '/proc/' + dirs[i];
      if (!/^\d+$/.test(dirs[i])) continue;
      var cmd = '';
      try { cmd = fs2.readFileSync(d + '/cmdline', 'utf8'); } catch (e) { continue; }
      if (cmd.indexOf('dist/main') < 0) continue;
      try {
        var st = fs2.readFileSync(d + '/status', 'utf8');
        var m = st.match(/VmRSS:\s+(\d+)\s+kB/);
        if (m) total += Number(m[1]);
      } catch (e) {}
    }
    return Math.round(total / 1024);
  };
  var v471Tick = async function () {
    var mb = v471Rss();
    if (!mb) return;
    var idle = (Date.now() - v471LastMsg) > 300000;
    var busyReport = (typeof v461Busy !== 'undefined') ? v461Busy : false;
    if (mb >= v471Ceil && idle && !busyReport) {
      console.log('[v471] waha_restart by rss ceiling ' + mb + 'MB >= ' + v471Ceil + 'MB (idle)');
      try { await audit('system', 'waha', 'waha_restart', 'v471 rss ' + mb + 'MB >= ' + v471Ceil + 'MB'); } catch (e) {}
      try { require('child_process').exec('pkill -f "dist/main" || true', function () {}); } catch (e) {}
      v471LastMsg = Date.now();
    }
  };
  setInterval(function () { v471Tick().catch(function () {}); }, 60000);
  console.log('[v471] waha rss recycler armed (ceil ' + v471Ceil + 'MB, idle 5min)');
} catch (e) { console.log('[v471] skip ' + e.message); }

// v473: تفكيك ذاكرة WAHA من /proc (قياس فقط) — أنونيم vs ملفات مموّلة
try {
  var v473Tick = function () {
    var fs3 = require('fs');
    var dirs = [];
    try { dirs = fs3.readdirSync('/proc'); } catch (e) { return; }
    for (var i = 0; i < dirs.length; i++) {
      if (!/^\d+$/.test(dirs[i])) continue;
      var d = '/proc/' + dirs[i];
      var cmd = '';
      try { cmd = fs3.readFileSync(d + '/cmdline', 'utf8'); } catch (e) { continue; }
      if (cmd.indexOf('dist/main') < 0) continue;
      try {
        var st = fs3.readFileSync(d + '/status', 'utf8');
        var g = function (k) { var m = st.match(new RegExp(k + ':\\s+(\\d+)')); return m ? Math.round(Number(m[1]) / 1024) : 0; };
        console.log('[v473] waha rss breakdown pid=' + dirs[i] + ' rss=' + g('VmRSS') + 'MB anon=' + g('RssAnon') + 'MB file=' + g('RssFile') + 'MB shmem=' + g('RssShmem') + 'MB peak=' + g('VmHWM') + 'MB');
      } catch (e) {}
      return;
    }
  };
  setTimeout(v473Tick, 20000);
  setInterval(v473Tick, 300000);
  console.log('[v473] waha rss breakdown armed');
} catch (e) { console.log('[v473] skip ' + e.message); }

// v474: أي سؤال عن ليث نفسه أو عن مزوّده — يتجاهل البحث خالص ويترد من البلوك الداخلي
try {
  var v474Pat = /(طبعتك|طبيعتك|شغال على انهي|شغال علي انهي|انهي موديل|اي موديل|موديل ايه|موديل إيه|موديلك|مساعدة مين|مساعد مين|بتساعد مين|بتساعدي مين|تبع مين|مين عملك|مين عاملك|مين اللي عملك|مين صنعك|مين برمجك|مين مطورك|مين مبرمجك|انتي مساعدة مين|انت مساعد مين|مين محمد ده|انت مين(?! قال)|انتي مين(?! قال)|بتعملي ايه|بتعملوا ايه|بتشتغلي ايه)/;
  var v474Hit = function (n) {
    if (v474Pat.test(n)) return true;
    if (/(انت|انتي|ليث)/.test(n) && /(بتعمل ايه|بتشتغل ايه|موديل|مين انت)/.test(n)) return true;
    return false;
  };
  var v474Norm = function (x) { return String(x || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627'); };
  var v474Base = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q || '');
    if (v474Hit(v474Norm(t))) {
      console.log('[v474] self/identity question, search skipped');
      try { audit('search', t.slice(0, 80), 'search_skipped_personal', 'v474 self/identity'); } catch (e) {}
      return false;
    }
    return v474Base(q);
  };
  var v474Id = identityReply;
  identityReply = function (t) {
    var r = v474Id(t);
    if (r) return r;
    var s = String(t == null ? '' : t).trim();
    if (!s || s.length > 120) return '';
    var n = (typeof norm === 'function') ? norm(s) : s;
    if (v474Hit(n)) {
      console.log('[v474] identity answered from internal block');
      try { audit('identity', s.slice(0, 80), 'identity', 'v474 self/identity answer'); } catch (e) {}
      return (typeof IDENTITY_ANSWER === 'string' && IDENTITY_ANSWER) ? IDENTITY_ANSWER : 'أنا ليث، مساعد محمد الشخصي. برد على رسايله وأعمل بحث وملفات.';
    }
    return r;
  };
  console.log('[v474] identity/self questions broadened');
} catch (e) { console.log('[v474] skip ' + e.message); }

// v475: بلوك المصادر من بحث الدورة دي بس — البولين العالميين (V385_SRC / v392Hosts / v344Search) مقفولين لأي دورة مفيهاش بحث
try {
  var v475Strip = function (s) {
    var t = String(s == null ? '' : s);
    var lines = t.split('\n');
    var out = [];
    var changed = false;
    var rx = /(?:^|\s)((?:المصادر(?:\s+اللي\s+دوّرت\s+فيها)?|أرقام\s+من\s+المصادر)\s*:)/;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var m = ln.match(rx);
      if (!m) { out.push(ln); continue; }
      changed = true;
      var em = (ln.match(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]+/gu) || []).join(' ');
      var cut = ln.slice(0, m.index).replace(/[\s.،,؛;]+$/, '');
      if (cut) out.push(em ? cut + ' ' + em : cut);
      else if (em && out.length) out[out.length - 1] = out[out.length - 1].replace(/\s+$/, '') + ' ' + em;
    }
    if (!changed) return { text: t, changed: false };
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''), changed: true };
  };
  var v475P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var o = opts || {};
    var own = String(o.srcText || '').trim().length > 0;
    if (!own) {
      try { V385_SRC = ''; } catch (e) {}
      try { if (typeof v392Hosts !== 'undefined') v392Hosts.length = 0; } catch (e) {}
      try { if (typeof v344Search !== 'undefined') v344Search.delete('last'); } catch (e) {}
    }
    var r = await v475P(chatId, incoming, text, regen, o);
    var out = String(r == null ? '' : r);
    if (!own && out) {
      var res = v475Strip(out);
      if (res.changed) {
        console.log('[v475] sources block stripped (no search this turn) chat=' + chatId);
        try { await audit(String(chatId || ''), res.text.slice(-90), 'src_block_dropped', 'v475 no search this turn'); } catch (e) {}
        out = res.text;
      }
    }
    return out;
  };
  console.log('[v475] sources only from this turn search (pools closed)');
} catch (e) { console.log('[v475] skip ' + e.message); }

// v476: أي سؤال عن محمد أو ليث أو علاقتهم = صفر بحث خارجي، وإجابة من البلوك الداخلي بس
try {
  var v476Subj = /(محمد|ليث)/;
  var v476Attr = /(عمره|كام سنة|سنه كام|عاش|عايش|مواليد|ميلاده|تاريخ ميلاده|رقمه|رقم موبايله|رقم تليفونه|رقم الموبايل|رقم التليفون|رقم موبايل|رقم تليفون|اسم ابوه|اسم امه|اسم اخوه|شغله|بيشتغل|وظيفته|اهله|اسرته|عياله|مراته|اخوه|اخته|ابوه|امه|عنوانه|ساكن فين|فلوسه|حسابه)/;
  var v476Poss = /(اهله|اسرته|عياله|مراته|اخوه|اخته|ابوه|امه|عمره|شغله|رقمه|بيته|عنوانه)/;
  var v476Rel = /(انا مين|مين انا|بالنسبة لك|بالنسبالك|علاقتنا|بيني وبينك|بتعرفني|تعرفني|بتعرف عني|تعرف عني|مين محمد|محمد مين|اسم محمد|اسمه ايه|عن نفسك|اسمك ايه)/;
  var v476Love = /(بتحبني|بتحب محمد|بتكرهني|بتكره محمد|بتحب حد|مشاعرك|بتحس ناحيتي)/;
  var v476World = /(صلاح|مباراة|ماتش|لاعب|المنتخب|فيلم|مسلسل|ممثل|مطرب|اغنية|أغنية|النبي|صلى الله|شركة|بنك|مطعم|مستشفى|جامعة|مدرسه|مدرسة)/;
  var v476Recent = function () {
    var best = 0, txt = '';
    try {
      Array.from(v349Raw.values()).forEach(function (x) {
        if (x && x.at && (Date.now() - x.at) < 300000 && x.at > best) { best = x.at; txt = String(x.t || ''); }
      });
    } catch (e) {}
    return txt;
  };
  var v476Kind = function (n) {
    if (!n) return '';
    if (v476World.test(n)) return '';
    if (v476Love.test(n)) return 'love';
    if (v476Rel.test(n)) return 'rel';
    if (v476Subj.test(n) && v476Attr.test(n)) return 'attr';
    if (v476Poss.test(n)) return 'attr';
    return '';
  };
  var v476Text = function (k) {
    if (k === 'rel') return 'إنت محمد، وأنا ليث مساعدك الشخصي.';
    if (k === 'love') return 'أنا مساعدك يا محمد، ومش عندي مشاعر — بس شغلي إني أساعدك في أي حاجة.';
    return 'معنديش المعلومة دي.';
  };
  var v476W = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q == null ? '' : q);
    var k = v476Kind(v474Norm(t));
    if (k) {
      console.log('[v476] personal (' + k + '), search skipped');
      try { audit('search', t.slice(0, 80), 'search_skipped_personal', 'v476 personal ' + k); } catch (e) {}
      return false;
    }
    return v476W(q);
  };
  var v476I = identityReply;
  identityReply = function (t) {
    var r = v476I(t);
    if (r) return r;
    var s = String(t == null ? '' : t).trim();
    if (!s || s.length > 140) return '';
    var k = v476Kind(v474Norm(s));
    if (!k) return r;
    console.log('[v476] personal answered from internal block (' + k + ')');
    try { audit('identity', s.slice(0, 80), 'identity', 'v476 personal ' + k); } catch (e) {}
    return v476Text(k);
  };
  console.log('[v476] personal subject gate armed');
} catch (e) { console.log('[v476] skip ' + e.message); }

// v477: حارس الرد الفاضي/التعليق على مسار ownerAnswer — نفس سلسلة v464/v469 بس على آخر نقطة قبل الإرسال
try {
  var v477Base = ownerAnswer;
  var v477Limit = 45000;
  var v477Fallback = 'معلش، مش قادر أرد دلوقتي — جرّب تاني 🙏';
  ownerAnswer = async function (chatId, text) {
    var out;
    try {
      out = await Promise.race([
        v477Base(chatId, text),
        new Promise(function (res) { setTimeout(function () { res('__V477_TIMEOUT__'); }, v477Limit); })
      ]);
    } catch (e) {
      console.log('[v477] ownerAnswer failed: ' + e.message);
      out = '';
    }
    if (out === '__V477_TIMEOUT__') {
      console.log('[v477] ownerAnswer timed out chat=' + chatId);
      try { await audit(String(chatId || ''), 'owner_answer_timeout', 'fallback_sent', 'v477 timeout ' + v477Limit + 'ms'); } catch (e) {}
      return v477Fallback;
    }
    var chk = String(out == null ? '' : out).replace(/\s+/g, ' ').trim();
    if (chk) return out;
    console.log('[v477] empty reply from ownerAnswer chat=' + chatId);
    try { await audit(String(chatId || ''), 'owner_answer_empty', 'fallback_sent', 'v477 empty'); } catch (e) {}
    return v477Fallback;
  };
  console.log('[v477] empty-reply guard on ownerAnswer armed');
} catch (e) { console.log('[v477] skip ' + e.message); }

// v478: بوابة الأسئلة الشخصية على مسار ownerAnswer نفسه — مفيش بحث، مفيش مصادر، إجابة من البلوك الداخلي
try {
  var v478Base = ownerAnswer;
  ownerAnswer = async function (chatId, text) {
    var raw = String(text == null ? '' : text);
    var k = '';
    try { k = v476Kind(v474Norm(raw)); } catch (e) { k = ''; }
    if (k) {
      console.log('[v478] personal (' + k + ') answered on the owner path, no search chat=' + chatId);
      try { await audit(String(chatId || ''), raw.slice(0, 80), 'identity', 'v478 personal ' + k); } catch (e) {}
      return v476Text(k);
    }
    try {
      if (v474Hit(v474Norm(raw))) {
        console.log('[v480] identity answered on the owner path chat=' + chatId);
        try { await audit(String(chatId || ''), raw.slice(0, 80), 'identity', 'v480 identity owner path'); } catch (e) {}
        return (typeof IDENTITY_ANSWER === 'string' && IDENTITY_ANSWER) ? IDENTITY_ANSWER : 'أنا ليث، مساعد محمد الشخصي.';
      }
    } catch (e) {}
    return v478Base(chatId, text);
  };
  console.log('[v478] personal gate on ownerAnswer armed');
} catch (e) { console.log('[v478] skip ' + e.message); }

// v481: هوية الطرف التاني في الشاتس غير شات محمد + حفظ الاسم المصرّح بيه لكل شات لوحده
try {
  var v481Names = new Map();
  var v481IsOwner = function (chatId) { try { return OWN_IDS.has(String(chatId || '')); } catch (e) { return false; } };
  var v481NameOf = function (chatId) { try { return String(v481Names.get(String(chatId || '')) || ''); } catch (e) { return ''; } };
  var v481H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && !v481IsOwner(c) && t.length < 60) {
        var m = v474Norm(t).replace(/[^\u0621-\u064Aa-z ]+/g, ' ').replace(/\s+/g, ' ').trim().match(/^(?:انا|اسمي|انا اسمي)\s+([\u0621-\u064A]{2,20})$/);
        if (m && !/^(مين|ايه|مش|عارف|فاكر|بتاع|هنا|زعلان|تعبان|مبسوط|جديد|معاك)$/.test(m[1])) {
          v481Names.set(c, m[1]);
          console.log('[v481] name captured for chat=' + c + ' name=' + m[1]);
          try { await audit(c, 'name captured', 'name_saved', 'v481 chat-scoped'); } catch (e) {}
        }
      }
    } catch (e) {}
    return v481H(p);
  };
  var v481OA = ownerAnswer;
  var v481AskName = /(فاكر اسمي|اسمي ايه|اسمي إيه|تفتكر اسمي|فاكره اسمي|عرفت اسمي)/;
  ownerAnswer = async function (chatId, text) {
    var c = String(chatId || '');
    if (v481IsOwner(c)) return v481OA(chatId, text);
    var raw = String(text == null ? '' : text);
    var n = v474Norm(raw);
    var nm = v481NameOf(c);
    if (v481AskName.test(n)) {
      try { await audit(c, raw.slice(0, 80), 'identity', nm ? 'v481 name known' : 'v481 name unknown'); } catch (e) {}
      return nm ? ('اسمك ' + nm + '.') : 'معنديش المعلومة دي.';
    }
    var k = '';
    try { k = v476Kind(n); } catch (e) { k = ''; }
    if (k === 'rel' || k === 'love') {
      try { await audit(c, raw.slice(0, 80), 'identity', 'v481 other-party ' + k); } catch (e) {}
      if (k === 'love') return nm ? ('أنا مساعدك يا ' + nm + '، ومش عندي مشاعر — بس شغلي إني أساعدك.') : 'أنا مساعدك، ومش عندي مشاعر — بس شغلي إني أساعدك.';
      return nm ? ('إنت ' + nm + '، وأنا ليث مساعدك.') : 'أنا ليث، مساعدك على واتساب.';
    }
    return v481OA(chatId, text);
  };
  console.log('[v481] other-party identity + chat-scoped name capture armed');
} catch (e) { console.log('[v481] skip ' + e.message); }

// v482: وضع المحاكاة — نفس مسار handleMessage بالحرف، بس الإرسال بيتلقط بدل ما يتبعت
try {
  var v482Base = send;
  send = async function (chatId, text, opts) {
    if (globalThis.v482DryChat && /^sim[-_]/i.test(String(chatId || '')) && Date.now() < Number(globalThis.v482DryUntil || 0)) {
      try { globalThis.v482Last = { chat: String(chatId || ''), text: String(text == null ? '' : text), at: Date.now() }; } catch (e) {}
      console.log('[v482] dryRun: send suppressed chat=' + chatId);
      return true;
    }
    return v482Base(chatId, text, opts);
  };
  console.log('[v482] dryRun send capture armed');
} catch (e) { console.log('[v482] skip ' + e.message); }

// v483: typingOn كان بيرجع undefined دايمًا فـtyping-test كان بيقول transport_failed وهو شغال
try {
  typingOn = async function (chatId) {
    var c = String(chatId || '');
    try {
      var g = (typeof outboundAllowed === 'function') ? await outboundAllowed(c, 'typing') : { ok: true };
      if (g && g.ok === false) { console.log('[v483] typing gate_denied ' + String(g.reason || '')); return false; }
      var r = await fetch(WAHA + '/api/' + SESSION + '/startTyping', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify({ session: SESSION, chatId: c }) });
      var okk = !!(r && r.ok);
      console.log('[v483] typing ' + (okk ? 'ok' : 'status ' + String(r && r.status)));
      return okk;
    } catch (e) { console.log('[v483] typing failed: ' + String((e && e.message) || e)); return false; }
  };
  console.log('[v483] typingOn returns a real result');
} catch (e) { console.log('[v483] skip ' + e.message); }

// v484: typing عبر /presence (الـstartTyping مش موجود في نسخة WAHA دي — بيرجّع 404)
try {
  typingOn = async function (chatId) {
    var c = String(chatId || '');
    globalThis.v484TypingReason = 'ok';
    try {
      var g = (typeof outboundAllowed === 'function') ? await outboundAllowed(c, 'typing') : { ok: true };
      if (g && g.ok === false) { globalThis.v484TypingReason = 'gate_denied'; console.log('[v484] typing gate_denied ' + String(g.reason || '')); return false; }
      var r = await fetch(WAHA + '/api/' + SESSION + '/presence', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify({ session: SESSION, chatId: c, presence: 'typing' }) });
      if (r && r.ok) { console.log('[v484] typing ok'); return true; }
      globalThis.v484TypingReason = (r && r.status === 404) ? 'endpoint_missing' : ('http_' + String(r && r.status));
      console.log('[v484] typing status ' + String(r && r.status));
      return false;
    } catch (e) { globalThis.v484TypingReason = 'transport_failed'; console.log('[v484] typing failed: ' + String((e && e.message) || e)); return false; }
  };
  console.log('[v484] typing via /presence');
} catch (e) { console.log('[v484] skip ' + e.message); }

// v485: البوابة الشخصية على مسار الشاتس التانية (الغرباء) — رد حتمي قبل الكوفر، صفر موديل وصفر بحث
try {
  var v485Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && !OWN_IDS.has(c) && t.length < 140) {
        var k = v476Kind(v474Norm(t));
        if (k) {
          var ans = (k === 'attr') ? 'معنديش المعلومة دي.' : 'مش هقدر أتكلم عن محمد أو عن علاقتي بيه. أنا مساعد ليث الآلي، وأقدر أساعدك في أي حاجة تانية.';
          console.log('[v485] stranger personal (' + k + ') deterministic refusal chat=' + c);
          try { await audit(c, t.slice(0, 80), 'identity', 'v485 stranger personal ' + k); } catch (e) {}
          try { await send(c, ans); } catch (e) {}
          return;
        }
      }
    } catch (e) {}
    return v485Base(p);
  };
  console.log('[v485] stranger personal gate armed');
} catch (e) { console.log('[v485] skip ' + e.message); }

// v486: ممنوع نص مصدر خام في الرد — فلتر بعد التوليد
try {
  var v486Strip = function (s) {
    var lines = String(s == null ? '' : s).split('\n');
    var out = [];
    var seen = {};
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var t = ln.trim();
      if (!t) { out.push(ln); continue; }
      var pipes = (t.match(/\|/g) || []).length;
      var seps = (t.match(/[,،·]/g) || []).length;
      var hasEnd = /[.!?؟:؛]/.test(t);
      if (pipes >= 2) { changed = true; continue; }
      if (seps >= 5 && !hasEnd && t.length < 220) { changed = true; continue; }
      if (t.length > 300 && !hasEnd) { changed = true; continue; }
      if (t.length <= 45 && seen[t]) { changed = true; continue; }
      if (t.length <= 45) seen[t] = 1;
      out.push(ln);
    }
    if (!changed) return { text: String(s == null ? '' : s), changed: false };
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''), changed: true };
  };
  var v486P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v486P(chatId, incoming, text, regen, opts);
    var s0 = String(r == null ? '' : r);
    if (!s0) return r;
    var res = v486Strip(s0);
    if (!res.changed) return r;
    console.log('[v486] raw source text stripped chat=' + chatId);
    try { await audit(String(chatId || ''), res.text.slice(-90), 'raw_source_stripped', 'v486 pasted source text removed'); } catch (e) {}
    return res.text;
  };
  console.log('[v486] raw source text filter armed');
} catch (e) { console.log('[v486] skip ' + e.message); }

// v487: إحساس بشري — presence typing + تأخير على قد طول الرد + تفاوت ±25%
try {
  var v487Presence = async function (chatId, p) {
    try {
      await fetch(WAHA + '/api/' + SESSION + '/presence', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify({ session: SESSION, chatId: String(chatId || ''), presence: p }) });
    } catch (e) {}
  };
  var v487Calc = function (txt) {
    var n = String(txt || '').length;
    var base = 1200 + Math.round(n * (1000 / 12));
    base = Math.max(1500, Math.min(10000, base));
    if (n <= 60) base = 1500 + Math.round(Math.random() * 900);
    var jitter = 0.75 + Math.random() * 0.5;
    return Math.max(1200, Math.min(12000, Math.round(base * jitter)));
  };
  var v487Base = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    var c = String(chatId || '');
    try { if (typeof v487Strip === 'function') { var fs = v487Strip(t); if (fs.changed) { console.log('[v487] final strip before send chat=' + c); t = fs.text; } } } catch (e) {}
    if (!/^sim[-_]/i.test(c)) {
      var ms = v487Calc(t);
      try { await v487Presence(c, 'typing'); } catch (e) {}
      try { await new Promise(function (r) { setTimeout(r, ms); }); } catch (e) {}
      try { await v487Presence(c, 'paused'); } catch (e) {}
      try { await audit(c, String(ms), 'human_delay_ms', 'v487 len=' + t.length); } catch (e) {}
      console.log('[v487] human delay ' + ms + 'ms len=' + t.length + ' chat=' + c);
    }
    return v487Base(chatId, t, opts);
  };
  console.log('[v487] human typing + delay armed');
} catch (e) { console.log('[v487] skip ' + e.message); }

// v487b: فلتر أقوى لنص المصادر الملزوق (عناوين مقطوعة بشرطة)
try {
  var v487Strip = function (s) {
    var lines = String(s == null ? '' : s).split('\n');
    var out = [];
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var t = ln.trim();
      if (!t) { out.push(ln); continue; }
      var noEnd = !/[.!?؟]/.test(t);
      if (/[—–]/.test(t) && noEnd && t.length < 220) { changed = true; continue; }
      if (/[—–]\s*$/.test(t)) { changed = true; continue; }
      out.push(ln);
    }
    if (!changed) return { text: String(s == null ? '' : s), changed: false };
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''), changed: true };
  };
  var v487P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v487P(chatId, incoming, text, regen, opts);
    var s0 = String(r == null ? '' : r);
    if (!s0) return r;
    var res = v487Strip(s0);
    if (!res.changed) return r;
    console.log('[v487] headline fragments stripped chat=' + chatId);
    try { await audit(String(chatId || ''), res.text.slice(-90), 'raw_source_stripped', 'v487 headline fragments'); } catch (e) {}
    return res.text;
  };
  console.log('[v487] headline fragment filter armed');
} catch (e) { console.log('[v487b] skip ' + e.message); }

// v488: شيل أي سطر بعد الأول مفيهوش علامة جملة — دي بقايا نص مصادر ملزوق
try {
  var v488Strip = function (s) {
    var lines = String(s == null ? '' : s).split('\n');
    if (lines.length < 2) return { text: String(s == null ? '' : s), changed: false };
    var out = [lines[0]];
    var changed = false;
    for (var i = 1; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) { out.push(lines[i]); continue; }
      var isBullet = /^([•\-*]|[\u0661-\u0669]|\d+[.)])/.test(t);
      var plain = t.replace(/https?:\/\/\S+/g, '').replace(/[\w.-]+\.(com|org|net|eg|sa|info|io)\S*/g, '');
      var hasEnd = /[.!?؟]/.test(plain);
      if (!hasEnd && !isBullet && t.length < 240) { changed = true; continue; }
      out.push(lines[i]);
    }
    if (!changed) return { text: String(s == null ? '' : s), changed: false };
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''), changed: true };
  };
  var v488P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v488P(chatId, incoming, text, regen, opts);
    var s0 = String(r == null ? '' : r);
    if (!s0) return r;
    var res = v488Strip(s0);
    if (!res.changed) return r;
    console.log('[v488] trailing fragments stripped chat=' + chatId);
    try { await audit(String(chatId || ''), res.text.slice(-90), 'raw_source_stripped', 'v488 trailing fragments'); } catch (e) {}
    return res.text;
  };
  var v488Base = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try { var f = v488Strip(t); if (f.changed) { console.log('[v488] final strip before send'); t = f.text; } } catch (e) {}
    return v488Base(chatId, t, opts);
  };
  console.log('[v488] trailing fragment filter armed');
} catch (e) { console.log('[v488] skip ' + e.message); }

// v489: مسار سريع للتحيات + قياس الزمن الكلي لكل رد
try {
  var v489Start = new Map();
  var v489Greet = /^(السلام عليكم|السلام عليكم ورحمة الله|سلام عليكم|سلام|صباح الخير|صباح النور|مساء الخير|مساء النور|هاي|هلا|هلو|أهلا|اهلا|ازيك|إزيك|اخبارك|أخبارك|عامل ايه|عامله ايه|عاملة ايه|ازيك يا ليث|إزيك يا ليث|تمام|ماشي|اوك|أوك|ok|okay|شكرا|شكرًا|متشكر|تسلم|تسلملي|تسلم ايدك|يعطيك العافية|تصبح على خير|باي)$/;
  var v489Reply = function (n) {
    if (/(السلام عليكم|سلام عليكم)/.test(n)) return 'وعليكم السلام ورحمة الله وبركاته 🌿';
    if (/(شكرا|شكرًا|متشكر|تسلم|يعطيك العافية)/.test(n)) return 'العفو 🙏 تحت أمرك.';
    if (/(تصبح على خير|باي)/.test(n)) return 'تصبح على خير 🌙';
    if (/(صباح الخير|صباح النور)/.test(n)) return 'صباح النور ☀️';
    if (/(مساء الخير|مساء النور)/.test(n)) return 'مساء النور 🌇';
    return 'أهلاً بيك 👋 محتاج حاجة؟';
  };
  var v489Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t) {
        v489Start.set(c, Date.now());
        var n = v474Norm(t).replace(/[^\u0621-\u064Aa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (n && n.length <= 30 && v489Greet.test(n)) {
          var ans = v489Reply(n);
          console.log('[v489] fast greeting reply chat=' + c);
          try { await audit(c, t.slice(0, 60), 'fast_greeting', 'v489 deterministic'); } catch (e) {}
          try { await send(c, ans); } catch (e) {}
          return;
        }
      }
    } catch (e) {}
    return v489Base(p);
  };
  var v489SendBase = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t0 = v489Start.get(c) || 0;
    var out = await v489SendBase(chatId, text, opts);
    try {
      if (t0) {
        var ms = Date.now() - t0;
        await audit(c, String(ms), 'total_latency_ms', 'route=' + (Number(globalThis.search_ok) === 1 ? 'search' : 'model') + ' v489 inbound->send');
        console.log('[v489] total latency ' + ms + 'ms chat=' + c);
        v489Start.delete(c);
      }
    } catch (e) {}
    return out;
  };
  console.log('[v489] fast greeting path + total latency meter armed');
} catch (e) { console.log('[v489] skip ' + e.message); }

// v490: موديل-أول للأسئلة المستقرة، وبحث إجباري لكل حاجة بتتغير أو بتضر لو غلط
try {
  var v490Force = /(سعر|أسعار|اسعار|بكام|بكم|تكلفة|رسوم|مواعيد|متاح|متوفر|آخر أخبار|اخر اخبار|حاليا|حالياً|دلوقتي|النهاردة|أخبار|اخبار|حدث|ناتج محلي|تضخم|عدد سكان|أسعار الفائدة|نتائج|مين رئيس|مين الوزير|وزير|رئيس الوزراء|مرض|علاج|دواء|أعراض|اعراض|قانون|قانوني|محامي|ضريبة|ضرائب|قرض|بنك|تأمين|تامين|استثمار)/;
  var v490Model = /(احسب|كم يساوي|ناتج|عاصمة|وحدة قياس|يعني ايه|يعني إيه|معنى|تعريف|كود|برمجة|جافاسكريبت|بايثون|html|css|sql|دالة|function|حول|لخص|لخصلي|الفرق بين)/;
  var v490Base = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q == null ? '' : q);
    var n = v474Norm(t);
    var personal = '';
    try { personal = v476Kind(n); } catch (e) { personal = ''; }
    if (personal) return v490Base(q);
    if (v490Force.test(n)) {
      try { audit('router', t.slice(0, 90), 'route_decided', 'v490 force search'); } catch (e) {}
      console.log('[v490] force search');
      return true;
    }
    if (v490Model.test(n)) {
      try { audit('router', t.slice(0, 90), 'route_decided', 'v490 model-first'); } catch (e) {}
      console.log('[v490] model-first');
      return false;
    }
    return v490Base(q);
  };
  console.log('[v490] model-first routing armed');
} catch (e) { console.log('[v490] skip ' + e.message); }

// v491: الحساب بأرقام عربية (١٧ × ٢٣) يروح للموديل-أول مش للبحث
try {
  var v491Digits = function (x) {
    return String(x == null ? '' : x).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  };
  var v491Base = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q == null ? '' : q);
    var n = v474Norm(v491Digits(t));
    var personal = '';
    try { personal = v476Kind(n); } catch (e) { personal = ''; }
    if (personal) return v491Base(q);
    var digits = /\d/.test(n);
    var op = /[+\-*/x×÷]|ضرب|قسمة|جمع|طرح/.test(n);
    var askCalc = /(كام|كم يساوي|احسب|ناتج|حاصل)/.test(n);
    if (digits && (op || askCalc) && !/(سعر|بكام|بكم|تكلفة|دولار|جنيه|يورو|ريال|درهم|دينار)/.test(n)) {
      try { audit('router', t.slice(0, 90), 'route_decided', 'v491 arithmetic model-first'); } catch (e) {}
      console.log('[v491] arithmetic -> model-first');
      return false;
    }
    return v491Base(q);
  };
  console.log('[v491] arabic-digit arithmetic routing armed');
} catch (e) { console.log('[v491] skip ' + e.message); }

// v492: سجل الرد الخام قبل الإرسال + سؤال فيه أرقام (مش حساب) يروح للبحث
try {
  var v492Base = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      var codes = t.slice(0, 160).split('').map(function (ch) { var cd = ch.charCodeAt(0); return cd < 32 ? '\\u' + ('000' + cd.toString(16)).slice(-4) : ch; }).join('');
      await audit(String(chatId || ''), t.slice(0, 400), 'reply_pre_send', 'len=' + t.length + ' lines=' + (t.split('\n').length) + ' codes=' + codes);
    } catch (e) {}
    return v492Base(chatId, t, opts);
  };
  var v492Route = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q == null ? '' : q);
    var n = v474Norm(t.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); }));
    var personal = '';
    try { personal = v476Kind(n); } catch (e) { personal = ''; }
    if (personal) return v492Route(q);
    var isCalc = /\d/.test(n) && (/[+\-*/x×÷]/.test(n) || /(كام|كم يساوي|احسب|ناتج|حاصل)/.test(n)) && !/(سعر|بكام|بكم|تكلفة|دولار|جنيه|يورو|ريال|درهم|دينار)/.test(n);
    var world = /(سعر|أسعار|اسعار|جنيه|دولار|يورو|ريال|درهم|دينار|سكان|عمر|سنه|سنين|سنة|النهاردة|اليوم|آخر|اخر|حاليا|حالياً|دلوقتي|عدد|كمية|مليون|مليار|نسبة|تضخم|نتيجة|نتائج|مباراة|متى|امتى|إمتى|كام سنة)/;
    if (!isCalc && /\d/.test(n) && world.test(n)) {
      try { audit('router', t.slice(0, 90), 'route_decided', 'v492 digits force search'); } catch (e) {}
      console.log('[v492] question has digits -> search');
      return true;
    }
    return v492Route(q);
  };
  console.log('[v492] reply_pre_send logging + digit-question routing armed');
} catch (e) { console.log('[v492] skip ' + e.message); }

// v493: رسالة واحدة في المرة لكل شات — عشان الرد مايروحش لسؤال تاني
try {
  var v493Chains = new Map();
  var v493Base = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    if (!c) return v493Base(p);
    var prev = v493Chains.get(c) || Promise.resolve();
    var next = prev.then(function () { return v493Base(p); }).catch(function (e) { console.log('[v493] chain error: ' + String((e && e.message) || e)); });
    v493Chains.set(c, next);
    try { return await next; } finally { if (v493Chains.get(c) === next) v493Chains.delete(c); }
  };
  var v493Model = /(كام مللي|كام جرام|كام كيلو|كام متر|كام سنتيمتر|كام لتر|أكبر محيط|اكبر محيط|أطول نهر|اطول نهر|أعلى جبل|اعلى جبل|عدد الأضلاع|عدد اضلاع|وحدة قياس|التر|الكيلو|المتر)/;
  var v493Route = needsWebSearch;
  needsWebSearch = function (q) {
    var n = v474Norm(String(q == null ? '' : q));
    var personal = '';
    try { personal = v476Kind(n); } catch (e) { personal = ''; }
    if (personal) return v493Route(q);
    if (v493Model.test(n) && !/(سعر|جنيه|دولار|النهاردة|آخر|اخر)/.test(n)) {
      try { audit('router', String(q).slice(0, 90), 'route_decided', 'v493 units/constants model-first'); } catch (e) {}
      console.log('[v493] units/constants -> model-first');
      return false;
    }
    return v493Route(q);
  };
  console.log('[v493] per-chat serialization + units model-first armed');
} catch (e) { console.log('[v493] skip ' + e.message); }

// v494: تعريفات ووحدات وبرمجة = موديل-أول (كانت بتروح بحث وتاخد ٢٥-٥٩ ثانية)
try {
  var v494Model = /(كام مللي|كام جرام|كام كيلو|كام متر|كام سنتيمتر|كام لتر|كام مل|زوج أضلاع|زوج اضلاع|الأضلاع|الاضلاع|أضلاع|اضلاع|محيط|نهر|جبل|عنصر|كيميائي|رمز|loop|rebase|merge|commit|let|const|var|tuple|list|dictionary|array|object|class|function|دالة|مصفوفة|قاموس|برمجة|كود|بايثون|جافاسكريبت|js|html|sql|git|api|json)/i;
  var v494Base = needsWebSearch;
  needsWebSearch = function (q) {
    var n = v474Norm(String(q == null ? '' : q));
    var personal = '';
    try { personal = v476Kind(n); } catch (e) { personal = ''; }
    if (personal) return v494Base(q);
    if (v494Model.test(n) && !/(سعر|جنيه|دولار|يورو|النهاردة|آخر أخبار|اخر اخبار|حاليا|دلوقتي)/.test(n)) {
      try { audit('router', String(q).slice(0, 90), 'route_decided', 'v494 definition/programming model-first'); } catch (e) {}
      console.log('[v494] definition/programming -> model-first');
      return false;
    }
    return v494Base(q);
  };
  console.log('[v494] definition/programming model-first armed');
} catch (e) { console.log('[v494] skip ' + e.message); }

// v495: ميزانية على الموديل — طلب إجابة قصيرة في المسار السريع + سقف ١١ ثانية ببديل مسجل (مفيش رد مقطوع)
try {
  var v495Base = askGemini;
  askGemini = async function (chatId, text, mode, extra, modelName) {
    var brief = '';
    if (globalThis.v495ModelFirst) brief = '\n\nمهم: جاوب في سطرين كحد أقصى، من غير مقدمات ولا قوايم ولا عناوين.';
    var p = v495Base(chatId, text, mode, String(extra || '') + brief, modelName);
    if (!globalThis.v495ModelFirst) return p;
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res('__V495__'); }, 11000); })]);
    if (r === '__V495__') {
      console.log('[v495] model budget hit, short alternative');
      try { await audit(String(chatId || ''), 'model_budget', 'model_budget', 'v495 11s cap'); } catch (e) {}
      return 'السؤال ده محتاج وقت أطول شوية مني دلوقتي — ابعتلي تاني وأجاوبك 🙏';
    }
    return r;
  };
  var v495Route = needsWebSearch;
  needsWebSearch = function (q) {
    var r = v495Route(q);
    try { globalThis.v495ModelFirst = (r === false); } catch (e) {}
    return r;
  };
  console.log('[v495] model budget armed');
} catch (e) { console.log('[v495] skip ' + e.message); }

// v496: حارس صمت على كل المسارات — لو مفيش رد اتبعت في ٢٠ ثانية، بديل مسجل
try {
  globalThis.v496Sent = globalThis.v496Sent || {};
  var v496Base = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    if (!c) return v496Base(p);
    var t0 = Date.now();
    var fired = false;
    var timer = setTimeout(async function () {
      try {
        if (fired) return;
        var last = Number((globalThis.v496Sent || {})[c] || 0);
        if (last >= t0) return;
        fired = true;
        console.log('[v496] silence guard fired chat=' + c);
        try { await audit(c, 'silence_20s', 'silence_guard', 'v496 no reply in 20s'); } catch (e) {}
        try { await send(c, 'معلش، الرد واخد وقت أطول من المعتاد — ابعتلي تاني 🙏'); } catch (e) {}
      } catch (e) {}
    }, 20000);
    if (timer.unref) timer.unref();
    try { return await v496Base(p); }
    finally { clearTimeout(timer); }
  };
  var v496Send = send;
  send = async function (chatId, text, opts) {
    try { globalThis.v496Sent[String(chatId || '')] = Date.now(); } catch (e) {}
    return v496Send(chatId, text, opts);
  };
  console.log('[v496] silence guard armed (20s)');
} catch (e) { console.log('[v496] skip ' + e.message); }

// v497: (1) سقف زمن واحد على الدورة كلها مش على كل نداء (2) السعر بتاريخ مصدره
// (3) مفيش مستخدم يخرج من غير رد على أي مسار (4) فلتر النص الخام على آخر لحظة قبل الإرسال
// (5) الرفض الشخصي بيغطي تطبيقات محمد وتفاصيل تشغيل ليث
try {
  var v497Cycle = new Map();
  var v497BUDGET = 18000;
  var v497FAST = 9000;
  var v497Chat = '';
  var v497Left = function (c) {
    var t0 = v497Cycle.get(String(c || ''));
    if (!t0) return v497BUDGET;
    return (t0 + v497BUDGET) - Date.now();
  };
  var v497Sent = function (c, t0) {
    try { return Number((globalThis.v496Sent || {})[String(c)] || 0) >= t0; } catch (e) { return false; }
  };

  // (1) + (3): بداية الدورة + رد بديل لو المسار وقع قبل أي إرسال
  var v497H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    var t0 = Date.now();
    if (c) { v497Cycle.set(c, t0); v497Chat = c; }
    try {
      return await v497H(p);
    } catch (e) {
      console.log('[v497] handler failed: ' + String((e && e.message) || e));
      try { await audit(c, 'handler_error', 'silence_guard', 'v497 error fallback'); } catch (e2) {}
      if (c && !v497Sent(c, t0)) { try { await send(c, 'معلش، حصلت مشكلة عندي في الرد — ابعتلي تاني 🙏'); } catch (e2) {} }
      return;
    }
  };

  // (1): الموديل بيقعد جوه الميزانية الباقية من الدورة، مش ميزانية لوحده
  var v497Ask = askGemini;
  askGemini = async function (chatId, text, mode, extra, modelName) {
    var c = String(chatId || '');
    var fast = !!globalThis.v495ModelFirst;
    var cap = Math.min(fast ? v497FAST : v497BUDGET, Math.max(1500, v497Left(c)));
    var p = v497Ask(chatId, text, mode, extra, modelName);
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res('__V497__'); }, cap); })]);
    if (r === '__V497__') {
      console.log('[v497] cycle budget hit cap=' + cap + ' fast=' + fast);
      try { await audit(c, 'cycle_budget', 'model_budget', 'v497 cap ' + cap + ' fast=' + fast); } catch (e) {}
      return 'السؤال ده محتاج وقت أطول شوية مني دلوقتي — ابعتلي تاني وأجاوبك 🙏';
    }
    return r;
  };

  // (1): على المسار السريع مفيش مرحلة تانية (إعادة توليد/تلميع) بعد الرد
  var v497Fin = finalizeReply;
  finalizeReply = async function (chatId, incoming, reply, regen, hint) {
    var left = v497Left(chatId);
    if (globalThis.v495ModelFirst || left < 4000) {
      console.log('[v497] finalize skipped left=' + left + ' fast=' + !!globalThis.v495ModelFirst);
      return reply;
    }
    return v497Fin(chatId, incoming, reply, regen, hint);
  };

  // (4): فلتر النص الخام الملزوق (سطر عنوان مصدر/رابط/تاريخ نشر) على كل سطر بما فيهم الأول
  var v497DATE = /(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}|\d{4}-\d{2}-\d{2})/;
  var v497URL = /(https?:\/\/|www\.)/;
  var v497Raw = function (s) {
    var t = String(s == null ? '' : s);
    if (!t) return { text: t, changed: false };
    var lines = t.split('\n');
    var out = [];
    var changed = false;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var tr = ln.trim();
      if (!tr) { out.push(ln); continue; }
      var pasted =
        (v497URL.test(tr) && (v497DATE.test(tr) || /\.\./.test(tr) || /[—–]/.test(tr))) ||
        (v497DATE.test(tr) && /[؟?]/.test(tr) && tr.length > 40) ||
        /^(اتأكدت من|قرأت)\s*\d+\s*مصدر/.test(tr) ||
        /[—–]\s*$/.test(tr);
      if (pasted) { changed = true; continue; }
      out.push(ln);
    }
    if (!changed) return { text: t, changed: false };
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, ''), changed: true };
  };

  // (2): السعر لازم يكون بتاريخ مصدره، وأقدم من ٢٤ ساعة = مفيش سعر محدّث
  var v497Dates = function (s) {
    var out = [];
    var x = String(s == null ? '' : s);
    var m;
    var r1 = /(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/g;
    while ((m = r1.exec(x))) {
      var d1 = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12, 0, 0);
      if (!isNaN(d1.getTime()) && Number(m[2]) <= 12 && Number(m[1]) <= 31) out.push(d1.getTime());
    }
    var r2 = /(\d{4})-(\d{2})-(\d{2})/g;
    while ((m = r2.exec(x))) {
      var d2 = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
      if (!isNaN(d2.getTime()) && Number(m[2]) <= 12 && Number(m[3]) <= 31) out.push(d2.getTime());
    }
    return out;
  };
  var v497PriceGuard = async function (chatId, incoming, out, opts) {
    var q = String(incoming == null ? '' : incoming);
    var isPrice = false;
    try { isPrice = !!(looksLikePriceQuestion(q) || (typeof priceishQ === 'function' && priceishQ(q))); } catch (e) { isPrice = false; }
    if (!isPrice) return out;
    var src = String((opts && opts.srcText) || '');
    if (!src.trim()) return out;
    var now = Date.now();
    var all = v497Dates(src).concat(v497Dates(out));
    var newest = all.length ? Math.max.apply(null, all) : 0;
    var nowStamp = cairoStamp(now);
    if (newest && (now - newest) > 86400000) {
      console.log('[v497] stale price source chat=' + chatId + ' newest=' + new Date(newest).toISOString().slice(0, 10));
      try { await audit(String(chatId || ''), q.slice(0, 80), 'price_stale', 'v497 newest source ' + new Date(newest).toISOString().slice(0, 10)); } catch (e) {}
      return 'مش لاقي سعر محدّث — كل المصادر اللي لقيتها أقدم من ٢٤ ساعة، ومش هقولك رقم مش متأكد منه.';
    }
    if (newest) {
      var fresh = cairoStamp(newest).split(',')[0];
      if (String(out).indexOf(fresh) >= 0) return out;
      return String(out).replace(/\s+$/, '') + '\n(السعر من مصدر بتاريخ ' + fresh + ')';
    }
    return String(out).replace(/\s+$/, '') + '\n(مفيش تاريخ نشر واضح في المصدر — اتقرأ النهاردة ' + nowStamp.split(',')[0] + ')';
  };

  var v497P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v497P(chatId, incoming, text, regen, opts);
    var out = String(r == null ? '' : r);
    if (!out) return r;
    var res = v497Raw(out);
    if (res.changed) {
      console.log('[v497] pasted source line stripped chat=' + chatId);
      try { await audit(String(chatId || ''), res.text.slice(-90), 'raw_source_stripped', 'v497 pasted line'); } catch (e) {}
      out = res.text;
    }
    try { out = await v497PriceGuard(chatId, incoming, out, opts); } catch (e) { console.log('[v497] price guard failed: ' + String((e && e.message) || e)); }
    return out;
  };
  var v497S = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try { var f = v497Raw(t); if (f.changed) { console.log('[v497] final pasted-line strip before send'); t = f.text; } } catch (e) {}
    return v497S(chatId, t, opts);
  };

  // (5): الرفض الشخصي بيغطي تطبيقات محمد (رَقيم) وتفاصيل تشغيل ليث
  var v497App = /(رقيم|raqeem|تطبيق محمد|تطبيقات محمد|ابليكيشن محمد|مشروع محمد|بروجكت محمد|الكود بتاع رقيم|كود رقيم)/;
  var v497Run = /(سيرفر|سيرفرات|بوستجرس|postgres|داتابيز|قاعدة بيانات|قاعدة البيانات|توكن|token|api key|apikey|مفاتيح|مفتاح سري|ريندر|render\.com|استضافة|الاستضافه|الرام|ميموري|سورس كود|source code|الكود المصدري|الكود بتاعك|كودك|واخد ريسورس|ريسورس)/;
  var v497Kind = v476Kind;
  v476Kind = function (n) {
    var k = v497Kind(n);
    if (k) return k;
    var x = String(n == null ? '' : n);
    if (v497App.test(x)) return 'app';
    if (v497Run.test(x)) return 'runtime';
    return '';
  };
  var v497Txt = v476Text;
  v476Text = function (k) {
    if (k === 'app') return 'مش هقدر أتكلم عن تطبيقات محمد أو شغله. أقدر أساعدك في حاجة تانية؟';
    if (k === 'runtime') return 'تفاصيل تشغيل ليث مش حاجة أتكلم فيها. تحب أساعدك في إيه تاني؟';
    return v497Txt(k);
  };
  console.log('[v497] cycle deadline + price date + silence fallback + raw filter + app/runtime refusal armed');
} catch (e) { console.log('[v497] skip ' + e.message); }

// v498: الإحساس البشري مش بيأخّر الرد — الـpresence بدون انتظار، والتأخير محسوب على ميزانية الدورة
try {
  var v498Presence = function (chatId, p) {
    try {
      fetch(WAHA + '/api/' + SESSION + '/presence', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': WAHA_KEY }, body: JSON.stringify({ session: SESSION, chatId: String(chatId || ''), presence: p }) }).catch(function () {});
    } catch (e) {}
    return true;
  };
  var v498Calc = v487Calc;
  v487Presence = v498Presence;
  v487Calc = function (txt) {
    var base = 0;
    try { base = v498Calc(txt); } catch (e) { base = 1500; }
    var c = String(v497Chat || '');
    var t0 = Number(v497Cycle.get(c) || 0);
    var elapsed = t0 ? (Date.now() - t0) : 0;
    var budget = globalThis.v495ModelFirst ? v497FAST : v497BUDGET;
    var allowed = budget - elapsed - 400;
    if (allowed < 400) allowed = 400;
    var ms = Math.min(base, allowed);
    if (ms < 400) ms = 400;
    console.log('[v498] human delay ' + ms + 'ms (base ' + base + ' elapsed ' + elapsed + ' allowed ' + allowed + ')');
    return ms;
  };
  console.log('[v498] presence fire-and-forget + cycle-aware human delay armed');
} catch (e) { console.log('[v498] skip ' + e.message); }

// v499: تصحيح ميزانية الدورة — البحث ليه ميزانية أطول، الموديل مش بيتقطع في آخره،
// والرد اليدوي مش بيصفّر بداية الدورة، وحارس الصمت مش بيبعت بديل ووراه الرد الحقيقي
try {
  v497BUDGET = 26000;
  v497FAST = 9000;
  var v499Ask = askGemini;
  askGemini = async function (chatId, text, mode, extra, modelName) {
    var c = String(chatId || '');
    var fast = !!globalThis.v495ModelFirst;
    var floor = fast ? 4000 : 12000;
    var cap = fast ? Math.min(v497FAST, Math.max(floor, v497Left(c))) : Math.min(v497BUDGET, Math.max(floor, v497Left(c)));
    var p = v499Ask(chatId, text, mode, extra, modelName);
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res('__V497__'); }, cap); })]);
    if (r === '__V497__') {
      console.log('[v499] cycle budget hit cap=' + cap + ' fast=' + fast);
      try { await audit(c, 'cycle_budget', 'model_budget', 'v499 cap ' + cap + ' fast=' + fast); } catch (e) {}
      return 'السؤال ده محتاج وقت أطول شوية مني دلوقتي — ابعتلي تاني وأجاوبك 🙏';
    }
    return r;
  };
  var v499SearchBusy = 0;
  try {
    var v499SA = onChatSearchAnswer;
    onChatSearchAnswer = async function (chatId, q) {
      v499SearchBusy++;
      try { return await v499SA(chatId, q); } finally { v499SearchBusy--; }
    };
  } catch (e) { console.log('[v499] search wrap skip ' + e.message); }
  var v499Calc = v487Calc;
  v487Calc = function (txt) {
    var base = 0;
    try { base = v499Calc(txt); } catch (e) { base = 1500; }
    var c = String(v497Chat || '');
    var t0 = Number((globalThis.v499T0 || {})[c] || 0);
    var elapsed = t0 ? (Date.now() - t0) : 0;
    var budget = globalThis.v495ModelFirst ? v497FAST : v497BUDGET;
    var allowed = budget - elapsed - 500;
    if (allowed > 2500) allowed = 2500;
    if (allowed < 300) allowed = 300;
    var ms = Math.min(base, allowed);
    if (ms < 300) ms = 300;
    console.log('[v499] human delay ' + ms + 'ms (base ' + base + ' elapsed ' + elapsed + ')');
    return ms;
  };
  var v499H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    var isMine = !!(p && p.fromMe === true);
    if (c && !isMine) { globalThis.v499T0 = globalThis.v499T0 || {}; globalThis.v499T0[c] = Date.now(); }
    if (c) {
      var t = setTimeout(function () {
        try { if (v499SearchBusy > 0) globalThis.v496Sent[c] = Date.now(); } catch (e) {}
      }, 13000);
      if (t.unref) t.unref();
    }
    return v499H(p);
  };
  console.log('[v499] cycle budget corrected, delay capped 2.5s, search keeps the 20s guard quiet');
} catch (e) { console.log('[v499] skip ' + e.message); }

// v500: مسار البحث محدود بـ١٥ ثانية ونتيجته مضمونة — مفيش بديل عام ولا صمت على سؤال سعر
try {
  var v500STALE = 'مش لاقي سعر محدّث — المصادر اللي لقيتها مش محدّثة أو مش فيها سعر بتاريخ واضح، ومش هقولك رقم مش متأكد منه.';
  var v500NOSRC = 'مش لاقي مصادر أتأكد منها دلوقتي — جرّب تسألني تاني بعد شوية.';
  var v500Budget = 15000;
  var v500IsPrice = function (q) {
    var s = String(q == null ? '' : q);
    try { if (looksLikePriceQuestion(s) || priceishQ(s)) return true; } catch (e) {}
    return /(سعر|بكام|بكم|كام|اسعار|أسعار|price)/.test(s);
  };
  try { v499SearchBusy = -1000; } catch (e) {}
  var v500G = gatherSources;
  gatherSources = async function (q, maxN) {
    var p = v500G(q, maxN);
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res(null); }, 5000); })]);
    return r;
  };
  var v500S = onChatSearchAnswer;
  onChatSearchAnswer = async function (chatId, q) {
    var price = v500IsPrice(q);
    var t0 = Date.now();
    var p = Promise.resolve().then(function () { return v500S(chatId, q); }).catch(function (e) { console.log('[v500] search failed: ' + String((e && e.message) || e)); return ''; });
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res('__V500__'); }, v500Budget); })]);
    var ms = Date.now() - t0;
    if (r === '__V500__' || !String(r == null ? '' : r).trim()) {
      console.log('[v500] search capped ms=' + ms + ' price=' + price);
      try { await audit(String(chatId || ''), String(q).slice(0, 80), 'search_capped', 'v500 ' + ms + 'ms price=' + price); } catch (e) {}
      return price ? v500STALE : v500NOSRC;
    }
    console.log('[v500] search answered ms=' + ms);
    return r;
  };
  var v500P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var out = await v500P(chatId, incoming, text, regen, opts);
    var s = String(out == null ? '' : out);
    if (!s) return out;
    if (!v500IsPrice(incoming)) return out;
    if (s.indexOf('مش لاقي سعر محدّث') >= 0) return s;
    var dates = [];
    try { dates = v497Dates(s); } catch (e) { dates = []; }
    var newest = dates.length ? Math.max.apply(null, dates) : 0;
    if (!newest || (Date.now() - newest) > 86400000) {
      console.log('[v500] price reply without a fresh date -> stale line');
      try { await audit(String(chatId || ''), String(incoming).slice(0, 80), 'price_stale', 'v500 no fresh date in reply'); } catch (e) {}
      return v500STALE;
    }
    return out;
  };
  var v500OA = ownerAnswer;
  ownerAnswer = async function (chatId, text) {
    var r = await v500OA(chatId, text);
    var s = String(r == null ? '' : r);
    if (v500IsPrice(text) && (s.indexOf('مقدرتش أجهز رد') >= 0 || s.indexOf('مش قادر أتأكد') >= 0)) {
      console.log('[v500] generic fallback on a price question -> stale line');
      try { await audit(String(chatId || ''), String(text).slice(0, 80), 'price_stale', 'v500 generic fallback replaced'); } catch (e) {}
      return v500STALE;
    }
    return r;
  };
  console.log('[v500] search capped 15s, price needs a fresh date, no generic fallback on prices, guard unblocked');
} catch (e) { console.log('[v500] skip ' + e.message); }

// v501: أي طلب «تقرير/بحث عميق» بيتجاوز كل التصنيفات ويروح مسار التقرير، وأي سؤال مش سعري مايدخلش مسار الأسعار
try {
  var v501Res = /(تقرير|ريبورت|report|بحث عميق|ابحث بعمق|دراسه|دراسة|دراسه جدوى)/;
  var v501Is = isResearchAsk;
  isResearchAsk = function (t) {
    var n = '';
    try { n = norm(String(t == null ? '' : t)); } catch (e) { n = String(t == null ? '' : t); }
    if (!n) return false;
    if (v501Res.test(n)) {
      console.log('[v501] research ask detected');
      return true;
    }
    return v501Is(t);
  };
  var v501W = needsWebSearch;
  needsWebSearch = function (q) {
    var t = String(q == null ? '' : q);
    var n = '';
    try { n = norm(t); } catch (e) { n = t; }
    if (v501Res.test(n)) {
      try { audit('router', t.slice(0, 90), 'route_decided', 'v501 research bypass'); } catch (e) {}
      console.log('[v501] research ask -> no search classification');
      globalThis.v495ModelFirst = false;
      return false;
    }
    return v501W(q);
  };
  var v501OA = ownerAnswer;
  ownerAnswer = async function (chatId, text) {
    var t = String(text == null ? '' : text);
    var n = '';
    try { n = norm(t); } catch (e) { n = t; }
    if (v501Res.test(n)) {
      try { globalThis.v495ModelFirst = false; } catch (e) {}
      console.log('[v501] research ask on the owner path chat=' + chatId);
    }
    var r = await v501OA(chatId, text);
    var s = String(r == null ? '' : r);
    if (v501Res.test(n) && /(الملف فوق|مقدرتش أجهز رد|مش قادر أتأكد|مش قادر أديك تقرير|مش هقدر أديك تقرير)/.test(s)) {
      console.log('[v501] research produced no file -> honest line');
      try { await audit(String(chatId || ''), t.slice(0, 80), 'research_failed', 'v501 no file'); } catch (e) {}
      return 'مقدرتش أطلع التقرير كملف دلوقتي. تحب أعملك ملخص قصير بمصادره في الشات بدل الملف؟';
    }
    return r;
  };
  console.log('[v501] research bypass + honest research failure line armed');
} catch (e) { console.log('[v501] skip ' + e.message); }

// v502: سؤال مش سعري ميرجعش «مش لاقي سعر» + البحث كله ١٢ ثانية عشان الإجابة توصل في ١٥
try {
  var v502Neutral = 'مش لاقي إجابة واضحة للسؤال ده — جرّب تسألني بطريقة تانية وأنا أحاول تاني.';
  var v502IsPriceQ = function (q) {
    var s = String(q == null ? '' : q);
    try { if (looksLikePriceQuestion(s) || priceishQ(s)) return true; } catch (e) {}
    return /(سعر|بكام|بكم|كام|اسعار|أسعار|price)/.test(s);
  };
  var v502H = handleMessage;
  handleMessage = async function (p) {
    try { globalThis.v502Q = String((p && (p.body || p.text)) || ''); } catch (e) {}
    return v502H(p);
  };
  var v502F = v364FixReply;
  v364FixReply = function (text) {
    var r = v502F(text);
    var s = String(r == null ? '' : r);
    if (s.indexOf('مش لاقي سعر في المصادر اللي عندي') >= 0 && !v502IsPriceQ(globalThis.v502Q)) {
      console.log('[v502] non-price question got the price line -> neutral');
      return v502Neutral;
    }
    return r;
  };
  v500Budget = 12000;
  var v502P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var out = await v502P(chatId, incoming, text, regen, opts);
    var s = String(out == null ? '' : out);
    if (s.indexOf('مش لاقي سعر في المصادر اللي عندي') >= 0 && !v502IsPriceQ(incoming)) {
      console.log('[v502] price line on a non-price turn -> neutral');
      return v502Neutral;
    }
    return out;
  };
  console.log('[v502] non-price questions never get the price line, search capped 12s');
} catch (e) { console.log('[v502] skip ' + e.message); }

// v503: الردود الحتمية بتطلع زي ما هي — مفيش إعادة صياغة بالموديل بعدها (كانت بتزود ٥-٨ ثواني)
try {
  var v503Fixed = function (s) {
    var t = String(s == null ? '' : s);
    if (!t) return false;
    return t.indexOf('مش لاقي سعر محدّث') >= 0 ||
      t.indexOf('مش لاقي مصادر أتأكد منها') >= 0 ||
      t.indexOf('مش لاقي إجابة واضحة للسؤال ده') >= 0 ||
      t.indexOf('مش فاهم قصدك بالظبط') >= 0 ||
      t.indexOf('مش هقدر أتكلم عن تطبيقات محمد') >= 0 ||
      t.indexOf('تفاصيل تشغيل ليث مش حاجة') >= 0;
  };
  var v503P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var s0 = String(text == null ? '' : text);
    if (v503Fixed(s0)) { console.log('[v503] canned line passes through'); return s0; }
    return v503P(chatId, incoming, text, regen, opts);
  };
  var v503F = finalizeReply;
  finalizeReply = async function (chatId, incoming, reply, regen, hint) {
    if (v503Fixed(reply)) return reply;
    return v503F(chatId, incoming, reply, regen, hint);
  };
  console.log('[v503] canned answers skip regeneration');
} catch (e) { console.log('[v503] skip ' + e.message); }

// v504: سؤال السعر بيقفل البحث عند ٨ ثواني (والباقي ١٢)، والردود الحتمية بتتبعت بسرعة
try {
  var v504S = onChatSearchAnswer;
  onChatSearchAnswer = async function (chatId, q) {
    var price = false;
    try { price = v500IsPrice(q); } catch (e) { price = false; }
    var cap = price ? 8000 : v500Budget;
    var t0 = Date.now();
    var p = Promise.resolve().then(function () { return v504S(chatId, q); }).catch(function (e) { console.log('[v504] search failed: ' + String((e && e.message) || e)); return ''; });
    var r = await Promise.race([p, new Promise(function (res) { setTimeout(function () { res('__V504__'); }, cap); })]);
    var ms = Date.now() - t0;
    if (r === '__V504__' || !String(r == null ? '' : r).trim()) {
      console.log('[v504] search capped ms=' + ms + ' price=' + price);
      try { await audit(String(chatId || ''), String(q).slice(0, 80), 'search_capped', 'v504 ' + ms + 'ms price=' + price); } catch (e) {}
      return price ? v500STALE : v500NOSRC;
    }
    return r;
  };
  var v504Calc = v487Calc;
  v487Calc = function (txt) {
    var s = String(txt == null ? '' : txt);
    var canned = s.indexOf('مش لاقي سعر محدّث') >= 0 || s.indexOf('مش لاقي مصادر') >= 0 || s.indexOf('مش لاقي إجابة واضحة') >= 0 || s.indexOf('مش فاهم قصدك') >= 0;
    if (canned) { console.log('[v504] canned answer, short delay'); return 500; }
    return v504Calc(txt);
  };
  console.log('[v504] price search capped 8s, canned answers go out fast');
} catch (e) { console.log('[v504] skip ' + e.message); }

// v506: موضوع التقرير من السؤال الخام بس — مفيش سياق تيرن سابق، ومفيش وعد بملف مش جاي
try {
  var v506Self = /(بجهز تقرير|\*ليث:\*)/;
  var v506Res = /(تقرير|ريبورت|report|بحث عميق|ابحث بعمق|دراسه|دراسة)/;
  var v506Clean = function (raw) {
    return String(raw == null ? '' : raw)
      .replace(/\*ليث:\*/g, ' ')
      .replace(/(?:اعمل|اعملي|اعمل لي|عايز|عاوز|ممكن|لو سمحت|من فضلك|يا ليث)\s*/g, ' ')
      .replace(/(?:تقرير|ريبورت|report|بحث عميق|ابحث بعمق|دراسه جدوى|دراسة جدوى|دراسه|دراسة)/g, ' ')
      .replace(/^(?:\s*(?:عن|حول|في|على|بخصوص)\s*)+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };
  var v506IsRes = isResearchAsk;
  isResearchAsk = function (t) {
    var s = String(t == null ? '' : t);
    if (v506Self.test(s)) return false;
    return v506Res.test(s) ? true : v506IsRes(t);
  };
  var v506OA = ownerAnswer;
  ownerAnswer = async function (chatId, text) {
    var raw = String(text == null ? '' : text);
    if (v506Self.test(raw)) {
      console.log('[v506] our own report line, not a new ask');
      return 'التقرير بيتجهز، هستغرق شوية وهتلاقي الملف هنا.';
    }
    if (!v506Res.test(raw)) return v506OA(chatId, raw);
    var topic = v506Clean(raw);
    if (topic.length < 4) return 'تقرير عن إيه بالظبط؟ اكتبلي الموضوع وأنا أعمله.';
    console.log('[v506] research topic from the raw ask only: ' + topic.slice(0, 60));
    try { await audit(String(chatId || ''), topic.slice(0, 100), 'research_topic', 'v506 raw ask only'); } catch (e) {}
    var out = '';
    try { out = await researchReport(topic, chatId); } catch (e) { console.log('[v506] research failed: ' + String((e && e.message) || e)); out = ''; }
    if (out && String(out).trim()) return String(out).trim();
    console.log('[v506] research produced no file -> sources summary instead of a promise');
    try { await audit(String(chatId || ''), topic.slice(0, 100), 'research_failed', 'v506 no file, summary instead'); } catch (e) {}
    var sum = '';
    try { sum = await onChatSearchAnswer(chatId, topic); } catch (e) { sum = ''; }
    sum = String(sum == null ? '' : sum).trim();
    if (sum && sum.indexOf('مش لاقي') < 0) return 'مقدرتش أطلع التقرير كملف دلوقتي، وده ملخص سريع بمصادره:\n\n' + sum.slice(0, 900);
    return 'مقدرتش أطلع التقرير كملف دلوقتي ومفيش مصادر كفاية أعمل منها ملخص موثوق. جرّب تحدد الموضوع أكتر (بلد/سنة/نوع العقار) وأنا أعيد المحاولة.';
  };
  console.log('[v506] research: raw-ask topic, honest fallback, no file promise');
} catch (e) { console.log('[v506] skip ' + e.message); }

// v507: موضوع التقرير نضيف (شيل «عميق/شامل/مفصل») ورد البوت نفسه مايولّدش رد تاني
try {
  var v507Clean = function (raw) {
    var s = String(raw == null ? '' : raw);
    s = s.replace(/\*ليث:\*/g, ' ');
    s = s.replace(/(?:اعمل|اعملي|اعمل لي|عايز|عاوز|ممكن|لو سمحت|من فضلك|يا ليث|ليث)\s*/g, ' ');
    s = s.replace(/(?:تقرير|ريبورت|report|بحث عميق|ابحث بعمق|دراسه جدوى|دراسة جدوى|دراسه|دراسة)/g, ' ');
    s = s.replace(/(?:^|\s)(?:عميق|عميقة|شامل|شاملة|مفصل|مفصلة|سريع|سريعة)(?=\s|$)/g, ' ');
    s = s.replace(/(?:^|\s)(?:عن|حول|في|على|بخصوص|بشأن)(?=\s|$)/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  };
  v506Clean = v507Clean;
  var v507Self = /^(?:\*ليث:\*\s*)?(?:تمام، بجهز تقرير|التقرير بيتجهز|تحليل شامل|مقدرتش أطلع التقرير)/;
  var v507H = handleMessage;
  handleMessage = async function (p) {
    var t = String((p && (p.body || p.text)) || '');
    if (v507Self.test(t.trim())) {
      console.log('[v507] own report line/caption echo ignored');
      return;
    }
    return v507H(p);
  };
  console.log('[v507] clean research topic + no self-reply on our own report lines');
} catch (e) { console.log('[v507] skip ' + e.message); }

// v508: مسار التقرير بيتنفذ من فوق خالص — الموضوع من السؤال الخام، والفشل بيطلع ملخص بمصادره
try {
  var v508H = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var raw = String((p && (p.body || p.text)) || '');
      var own = false;
      try { own = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) { own = false; }
      if (own && raw && !v507Self.test(raw.trim()) && v506Res.test(raw)) {
        var topic = v507Clean(raw);
        if (topic && topic.length > 3) {
          console.log('[v508] research topic from the raw ask: ' + topic.slice(0, 60));
          try { await audit(chat, topic.slice(0, 120), 'research_started', 'v508 raw ask'); } catch (e) {}
          var out = '';
          try { out = await researchReport(topic, chat, {}); } catch (e) { console.log('[v508] research failed: ' + String((e && e.message) || e)); out = ''; }
          if (out && String(out).trim()) return;
          console.log('[v508] no file -> sources summary instead of a promise');
          try { await audit(chat, topic.slice(0, 100), 'research_failed', 'v508 no file, summary instead'); } catch (e) {}
          var sum = '';
          try { sum = await onChatSearchAnswer(chat, topic); } catch (e) { sum = ''; }
          sum = String(sum == null ? '' : sum).trim();
          try {
            if (sum && sum.indexOf('مش لاقي') < 0) await send(chat, 'مقدرتش أطلع التقرير كملف دلوقتي، وده ملخص سريع بمصادره:\n\n' + sum.slice(0, 900));
            else await send(chat, 'مقدرتش أطلع التقرير كملف دلوقتي ومفيش مصادر كفاية أعمل منها ملخص موثوق. حدد الموضوع أكتر (بلد/سنة/نوع العقار) وأنا أعيد المحاولة.');
          } catch (e) { console.log('[v508] fallback send failed: ' + String((e && e.message) || e)); }
          return;
        }
      }
    } catch (e) { console.log('[v508] research guard failed: ' + String((e && e.message) || e)); }
    return v508H(p);
  };
  console.log('[v508] research runs from the raw ask with an honest fallback');
} catch (e) { console.log('[v508] skip ' + e.message); }

// v509: مصادر السوشيال تتشال من التقرير + التقرير بيكمّل ويقول «مصادر محدودة» + مفيش سطر ريستارت للمستخدم
try {
  var v509Social = /(facebook\.com|fb\.com|youtube\.com|youtu\.be|instagram\.com|tiktok\.com|twitter\.com|x\.com|pinterest\.)/i;
  var v509Deep = gatherDeep;
  var v509LastCount = -1;
  gatherDeep = async function (topic) {
    var list = await v509Deep(topic);
    try {
      var arr = Array.isArray(list) ? list : [];
      var kept = arr.filter(function (s) { return !v509Social.test(String((s && s.url) || '')); });
      v509LastCount = kept.length;
      console.log('[v509] research sources: ' + arr.length + ' -> ' + kept.length + ' after dropping social');
      if (kept.length) return kept;
      return arr;
    } catch (e) { return list; }
  };
  var v509RR = researchReport;
  researchReport = async function (topic, cid, opts) {
    v509LastCount = -1;
    var out = await v509RR(topic, cid, opts);
    var s = String(out == null ? '' : out).trim();
    if (!s) {
      if (v509LastCount >= 0 && v509LastCount < 5) {
        try { await send(cid, 'ملاحظة: المصادر المتاحة للموضوع ده محدودة (' + v509LastCount + ' مصدر بعد استبعاد السوشيال ميديا).', { fast: true }); } catch (e) {}
      }
      return '';
    }
    console.log('[v509] research returned a line: ' + s.slice(0, 60));
    try { await send(cid, s.slice(0, 600)); } catch (e) {}
    return '';
  };
  var v509SIC = sendInChat;
  sendInChat = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    if (t.indexOf('وقت ما كنت واقف') >= 0) {
      console.log('[v509] restart line blocked before it reaches the user');
      try { await audit(String(chatId || ''), 'restart', 'dropped_restart', 'v509 no user-facing restart line'); } catch (e) {}
      return true;
    }
    return v509SIC(chatId, text, opts);
  };
  console.log('[v509] social sources dropped, limited-sources note, restart line never sent');
} catch (e) { console.log('[v509] skip ' + e.message); }

// v510: رسالة فاضية بتاخد رد قصير بدل صمت
try {
  var v510H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '').trim();
      var hasMedia = !!(p && (p.hasMedia || p.media));
      if (c && !t && !hasMedia && p && p.fromMe !== true) {
        console.log('[v510] empty message -> short line chat=' + c);
        try { await audit(c, 'empty', 'empty_message', 'v510 empty inbound'); } catch (e) {}
        try { await send(c, 'مبعتش حاجة — اكتب سؤالك وأنا أرد.'); } catch (e) {}
        return;
      }
    } catch (e) {}
    return v510H(p);
  };
  console.log('[v510] empty messages get a short line');
} catch (e) { console.log('[v510] skip ' + e.message); }

// v511: إقرار التقرير صادق (مفيش وعد بملف) + الكاتب بيبني التقرير قسم قسم + فشل الكتابة = ملخص موسوم
try {
  var v511Send = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    if (t.indexOf('بجهز تقرير عن') >= 0 || t.indexOf('بجهز التقرير') >= 0) {
      return v511Send(chatId, 'تمام، شغال على التقرير — هبعتلك أول ما يجهز.', opts);
    }
    if (t.indexOf('مش قادر أكتب التقرير') >= 0) {
      console.log('[v511] writer failed -> labelled summary');
      try { await audit(String(chatId || ''), t.slice(0, 80), 'report_write_failed', 'v511 writer empty'); } catch (e) {}
      var sum = '';
      try { sum = await onChatSearchAnswer(String(chatId || ''), String(globalThis.v502Q || '')); } catch (e) { sum = ''; }
      sum = String(sum == null ? '' : sum).trim();
      if (sum && sum.indexOf('مش لاقي') < 0) {
        return v511Send(chatId, 'مش قادر أطلع تقرير كامل دلوقتي. ده ملخص سريع مش تقرير:\n\n' + sum.slice(0, 900), opts);
      }
      return v511Send(chatId, 'مش قادر أطلع تقرير كامل دلوقتي ومفيش مصادر كفاية أعمل منها ملخص موثوق. حدد الموضوع أكتر وأنا أعيد.', opts);
    }
    return v511Send(chatId, t, opts);
  };
  var v511Parse = function (s) {
    try { var m = String(s || '').match(/\{[\s\S]*\}/); if (!m) return null; return JSON.parse(m[0]); } catch (e) { return null; }
  };
  var v511Lines = function (sources) {
    return (sources || []).map(function (s, i) { return '[' + (i + 1) + '] ' + String((s && s.title) || '').slice(0, 120) + ' — ' + (s && s.url) + '\n' + String((s && s.text) || '').slice(0, 1200); }).join('\n\n');
  };
  var v511W = writeReport;
  writeReport = async function (topic, sub, sources) {
    try {
      var lines = v511Lines(sources);
      var sys1 = 'إنت باحث مصري. رد بـ JSON بس بالشكل: {"title":"...","summary":["جملة","جملة"],"sections":["عنوان قسم","عنوان قسم"]} — من غير أي كلام تاني.';
      var ask1 = 'الموضوع: ' + topic + '\n' + (sub && sub.length ? 'الأسئلة الفرعية: ' + sub.join(' | ') + '\n' : '') + 'اكتب عنوان التقرير، ملخص تنفيذي في ٥ جمل، و٧ عناوين أقسام تغطي: الأرقام الرسمية، التمويل والتشغيل، الأسعار، القطاعات الأكثر تأثرًا، المقارنة الدولية، التوقعات، وما ينقص من البيانات.\n\nالمصادر:\n' + lines;
      var o1 = '';
      try { o1 = await askGemini('research', ask1, 'auto', sys1); } catch (e) { o1 = ''; }
      var head = v511Parse(o1);
      if (!head || !head.title || !Array.isArray(head.sections) || !head.sections.length) {
        console.log('[v511] outline failed, falling back to one-shot');
        return await v511W(topic, sub, sources);
      }
      var sections = [];
      for (var i = 0; i < head.sections.length; i++) {
        var h = String(head.sections[i] == null ? '' : head.sections[i]).slice(0, 120);
        if (!h) continue;
        var sys2 = 'إنت باحث مصري. رد بـ JSON بس بالشكل: {"p":["فقرة","فقرة","فقرة"],"b":["نقطة","نقطة"]} — ممنوع أي رقم مش في المصادر، وكل رقم جنبه [رقم المصدر].';
        var ask2 = 'القسم المطلوب: ' + h + '\nالموضوع: ' + topic + '\nاكتب ٣ فقرات (٤٠-٧٠ كلمة للفقرة) و٢-٤ نقاط من المصادر اللي تحت بس.\n\nالمصادر:\n' + lines;
        var o2 = '';
        try { o2 = await askGemini('research', ask2, 'auto', sys2); } catch (e) { o2 = ''; }
        var sec = v511Parse(o2);
        if (!sec || !Array.isArray(sec.p) || !sec.p.length) { console.log('[v511] section failed: ' + h.slice(0, 30)); continue; }
        sections.push({ h: h, p: sec.p.map(String), b: (sec.b || []).map(String) });
      }
      if (sections.length < 4) {
        console.log('[v511] only ' + sections.length + ' sections, falling back to one-shot');
        return await v511W(topic, sub, sources);
      }
      console.log('[v511] report built section by section: ' + sections.length + ' sections');
      return { title: String(head.title), summary: (head.summary || []).map(String), sections: sections };
    } catch (e) {
      console.log('[v511] section builder failed: ' + String((e && e.message) || e));
      return await v511W(topic, sub, sources);
    }
  };
  console.log('[v511] honest ack + section-by-section writer + labelled summary on failure');
} catch (e) { console.log('[v511] skip ' + e.message); }

// v512: ردودنا نفسها مايبدأش بيها تقرير + أقسام أطول تعدّي بوابة عدد الكلمات
try {
  var v512Self = /^(?:\*ليث:\*\s*)?(?:تمام، شغال على التقرير|تمام، بجهز|التقرير بيتجهز|تحليل شامل|مقدرتش أطلع التقرير|مش قادر أطلع تقرير|ملاحظة: المصادر)/;
  var v512H = handleMessage;
  handleMessage = async function (p) {
    var t = String((p && (p.body || p.text)) || '').trim();
    if ((p && p.fromMe === true) && (v512Self.test(t) || v506Res.test(t))) {
      console.log('[v512] our own line never starts a report');
      return;
    }
    return v512H(p);
  };
  var v512W = writeReport;
  writeReport = async function (topic, sub, sources) {
    var doc = await v512W(topic, sub, sources);
    try {
      var n = 0;
      (doc && doc.sections || []).forEach(function (s) { (s.p || []).forEach(function (p) { n += String(p).split(/\s+/).length; }); (s.b || []).forEach(function (b) { n += String(b).split(/\s+/).length; }); });
      console.log('[v512] report words=' + n + ' sections=' + ((doc && doc.sections) || []).length);
      if (!doc || !doc.sections || !doc.sections.length) return doc;
      if (n < 1500) {
        console.log('[v512] too short, rewriting sections longer');
        var lines = (sources || []).map(function (s, i) { return '[' + (i + 1) + '] ' + String((s && s.title) || '').slice(0, 120) + ' — ' + (s && s.url) + '\n' + String((s && s.text) || '').slice(0, 1200); }).join('\n\n');
        var sys2 = 'إنت باحث مصري. رد بـ JSON بس بالشكل: {"p":["فقرة","فقرة","فقرة","فقرة","فقرة"],"b":["نقطة","نقطة","نقطة"]} — ممنوع أي رقم مش في المصادر، وكل رقم جنبه [رقم المصدر].';
        for (var i = 0; i < doc.sections.length; i++) {
          var sec = doc.sections[i];
          var ask = 'القسم: ' + String(sec.h || '') + '\nالموضوع: ' + topic + '\nاكتب ٥ فقرات، كل فقرة من ٧٠ إلى ٩٠ كلمة، و٣ نقاط، من المصادر اللي تحت بس.\n\nالمصادر:\n' + lines;
          var o = '';
          try { o = await askGemini('research', ask, 'auto', sys2); } catch (e) { o = ''; }
          try {
            var m = String(o || '').match(/\{[\s\S]*\}/);
            var j = m ? JSON.parse(m[0]) : null;
            if (j && Array.isArray(j.p) && j.p.length >= 3) { sec.p = j.p.map(String); sec.b = (j.b || []).map(String); }
          } catch (e) {}
        }
        var n2 = 0;
        doc.sections.forEach(function (s) { (s.p || []).forEach(function (p) { n2 += String(p).split(/\s+/).length; }); });
        console.log('[v512] rewritten words=' + n2);
      }
    } catch (e) { console.log('[v512] length pass failed: ' + String((e && e.message) || e)); }
    return doc;
  };
  console.log('[v512] self-line guard + longer sections');
} catch (e) { console.log('[v512] skip ' + e.message); }

// v513: فشل التقرير بيطلع رسالة واحدة موسومة «ملخص» + محاولة مصادر تانية لو العدد قليل
try {
  var v513Fail = /(مش قادر أكتب التقرير|جمعت \d+ مصدر بس قدرت أكتب|مش لاقي مصادر كفاية|جهزت الملف بس مش قادر أبعته|مش قادر أطلع تقرير)/;
  var v513S = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    if (v513Fail.test(t)) {
      console.log('[v513] report failure line -> one labelled summary');
      try { await audit(String(chatId || ''), t.slice(0, 90), 'report_write_failed', 'v513 gate/writer failure'); } catch (e) {}
      var q = String(globalThis.v502Q || '').trim();
      var sum = '';
      if (q) { try { sum = await onChatSearchAnswer(String(chatId || ''), q); } catch (e) { sum = ''; } }
      sum = String(sum == null ? '' : sum).trim();
      if (sum && sum.indexOf('مش لاقي') < 0) return v513S(chatId, 'مش قادر أطلع تقرير كامل موثوق للموضوع ده دلوقتي. ده ملخص سريع مش تقرير:\n\n' + sum.slice(0, 900), opts);
      return v513S(chatId, 'مش قادر أطلع تقرير كامل موثوق للموضوع ده دلوقتي، ومفيش مصادر كفاية أعمل منها ملخص. حدد الموضوع أكتر (سنة/بلد/نوع) وأنا أعيد.', opts);
    }
    return v513S(chatId, t, opts);
  };
  var v513G = gatherDeep;
  gatherDeep = async function (topic) {
    var a = await v513G(topic);
    var arr = Array.isArray(a) ? a : [];
    if (arr.length >= 12) return arr;
    console.log('[v513] only ' + arr.length + ' sources, one more pass');
    var more = [];
    try { more = await v513G(String(topic) + ' 2026 تحليل أسعار سوق تقرير'); } catch (e) { more = []; }
    var seen = {};
    arr.forEach(function (s) { if (s && s.url) seen[String(s.url)] = 1; });
    (Array.isArray(more) ? more : []).forEach(function (s) { if (s && s.url && !seen[String(s.url)]) { seen[String(s.url)] = 1; arr.push(s); } });
    console.log('[v513] merged sources=' + arr.length);
    return arr;
  };
  console.log('[v513] single labelled failure line + extra source pass');
} catch (e) { console.log('[v513] skip ' + e.message); }

// v514: علامة الحساب تغلب مسار السعر — «كام ١٣ في ٧» رياضيات مش سعر
try {
  var v514PriceWord = /(سعر|أسعار|اسعار|بكام|بكم|كام يكلف|تكلفة|جنيه|دولار|ريال|يورو|درهم|دينار|استرليني|بيتكوين|ذهب|دهب|فضة|فضه)/;
  var v514Math = /[×÷+−]|(?:^|\s)(?:ضرب|قسمة|زائد|ناقص|ناتج|جذر|حاصل)(?:\s|$)|٪|%|\d\s*(?:في|×|\*)\s*\d|\d\s*[-]\s*\d/;
  var v514IsPrice = function (q) {
    var s = String(q == null ? '' : q);
    if (v514Math.test(s)) return false;
    if (v514PriceWord.test(s)) return true;
    try { if (looksLikePriceQuestion(s) || priceishQ(s)) return true; } catch (e) {}
    return false;
  };
  v500IsPrice = v514IsPrice;
  v502IsPriceQ = v514IsPrice;
  var v514W = needsWebSearch;
  needsWebSearch = function (q) {
    var s = String(q == null ? '' : q);
    if (v514Math.test(s) && !v514PriceWord.test(s)) {
      console.log('[v514] arithmetic wins -> model');
      return false;
    }
    return v514W(q);
  };
  console.log('[v514] arithmetic beats the price path');
} catch (e) { console.log('[v514] skip ' + e.message); }

// v515: حارس السعر على مسار السعر بس + التقرير مابيعلّقش الشات وميسيبش رسالة بلا أثر
try {
  var v515PriceTurn = {};
  var v515LP = livePrice;
  livePrice = async function (text, cid) { v515PriceTurn[String(cid || '')] = Date.now(); return v515LP(text, cid); };
  var v515MM = multiMarketPrice;
  multiMarketPrice = async function (text, cid) { v515PriceTurn[String(cid || '')] = Date.now(); return v515MM(text, cid); };
  var v515P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var out = await v515P(chatId, incoming, text, regen, opts);
    var s = String(out == null ? '' : out);
    if (!s) return out;
    var onPriceRoute = (Date.now() - Number(v515PriceTurn[String(chatId || '')] || 0)) < 180000;
    if (!onPriceRoute) return out;
    if (s.indexOf('مش لاقي سعر محدّث') >= 0) return s;
    var dates = [];
    try { dates = v497Dates(s); } catch (e) { dates = []; }
    var newest = dates.length ? Math.max.apply(null, dates) : 0;
    if (!newest || (Date.now() - newest) > 86400000) {
      console.log('[v515] price route reply without a fresh date -> stale line');
      try { await audit(String(chatId || ''), String(incoming).slice(0, 80), 'price_stale', 'v515 price route only'); } catch (e) {}
      return v500STALE;
    }
    return out;
  };
  var v515H = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var raw = String((p && (p.body || p.text)) || '');
      var own = false;
      try { own = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) { own = false; }
      if (chat) { delete v515PriceTurn[chat]; }
      if (own && raw && (p && p.fromMe !== true) && !v507Self.test(raw.trim()) && v506Res.test(raw)) {
        try { await audit(chat, raw.slice(0, 200), 'inbound', 'v515 research inbound'); } catch (e) {}
        var topic = v507Clean(raw);
        if (!topic || topic.length <= 3) {
          try { await audit(chat, raw.slice(0, 100), 'report_not_started', 'v515 empty topic'); } catch (e) {}
          try { await send(chat, 'مش قادر أبدأ التقرير دلوقتي — اكتبلي الموضوع (سنة/بلد/نوع) وأنا أعيد.'); } catch (e) {}
          return;
        }
        console.log('[v515] research starts without blocking the chat: ' + topic.slice(0, 50));
        try { await audit(chat, topic.slice(0, 120), 'research_started', 'v515 fire and forget'); } catch (e) {}
        researchReport(topic, chat, {}).catch(async function (e) {
          console.log('[v515] research failed: ' + String((e && e.message) || e));
          try { await audit(chat, topic.slice(0, 100), 'report_not_started', 'v515 throw'); } catch (e2) {}
          try { await send(chat, 'مش قادر أبدأ التقرير دلوقتي — جرّب تاني بعد شوية.'); } catch (e2) {}
        });
        return;
      }
    } catch (e) { console.log('[v515] research guard failed: ' + String((e && e.message) || e)); }
    return v515H(p);
  };
  console.log('[v515] stale guard only on the price route + research never blocks the chat');
} catch (e) { console.log('[v515] skip ' + e.message); }

// v516: التحية مسار حتمي قبل أي حاجة + مفيش «جرّب تسألني تاني» بدل إجابة + مين كتب/مؤلف = موديل
try {
  var v516Greet = /^(?:السلام عليكم|السلام عليكم ورحمة الله|السلام عليكم ورحمه الله|سلام عليكم|سلام)$/;
  var v516H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '').trim();
      if (c && t && (p && p.fromMe !== true) && t.length <= 40) {
        var n = String(t).replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[^\u0621-\u064Aa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (v516Greet.test(n)) {
          console.log('[v516] deterministic greeting chat=' + c);
          try { await audit(c, t.slice(0, 60), 'fast_greeting', 'v516 greeting gate first'); } catch (e) {}
          try { await send(c, 'وعليكم السلام ورحمة الله وبركاته 🌿'); } catch (e) {}
          return;
        }
      }
    } catch (e) {}
    return v516H(p);
  };
  var v516S = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    if (t.indexOf('لسه بدور') >= 0) {
      var line = 'مش لاقي إجابة موثوقة للسؤال ده دلوقتي.';
      try {
        var m = t.match(/المصادر اللي دوّرت فيها:[^\n]*/);
        if (m) line += '\n\n' + m[0];
      } catch (e) {}
      console.log('[v516] punt line -> honest not-found');
      try { await audit(String(chatId || ''), t.slice(0, 90), 'no_answer_line', 'v516 replaced the punt'); } catch (e) {}
      return v516S(chatId, line, opts);
    }
    return v516S(chatId, t, opts);
  };
  var v516W = needsWebSearch;
  needsWebSearch = function (q) {
    var s = String(q == null ? '' : q);
    if (/(مين كتب|مين مؤلف|مين الف|مؤلف كتاب|كاتب رواية|مين اللي كتب)/.test(s)) {
      console.log('[v516] who-wrote question -> model');
      try { globalThis.v495ModelFirst = true; } catch (e) {}
      try { audit('router', s.slice(0, 90), 'route_decided', 'v516 who-wrote model-first'); } catch (e) {}
      return false;
    }
    return v516W(q);
  };
  console.log('[v516] greeting first, no punt line, who-wrote goes to the model');
} catch (e) { console.log('[v516] skip ' + e.message); }

// v517: النية من بنية الرسالة — تحية خالصة / حساب / طلب تقرير، مش قاموس أسئلة
try {
  // تحية = رسالة اجتماعية خالصة: مفيش أرقام، مفيش علامة سؤال، مفيش فعل طلب، وكل كلمة من قاموس اجتماعي مغلق
  var v517SocialTok = /^(?:السلام|سلام|وعليكم|عليكم|ورحمة|ورحمه|الله|وبركاته|وبركات|أهلا|اهلا|أهلًا|اهلن|هاي|هلا|هلو|هايلو|صباح|مساء|النور|الخير|الخيري|ازيك|إزيك|ازيكم|اخبارك|أخبارك|اخباركوا|عامل|عامله|عاملة|ايه|إيه|يا|ليث|تمام|شكرا|شكرًا|متشكر|تسلم|تسلملي|باي|تصبح|على|خير|مرحبا|مرحبًا|كيف|حالك|حالكم|good|morning|evening|hi|hello|hey)$/;
  var v517GreetCore = /(السلام|سلام|أهلا|اهلا|مرحبا|هاي|هلا|هلو|صباح|مساء|ازيك|إزيك|اخبارك|أخبارك|شكرا|شكرًا|متشكر|تسلم|باي|تصبح|hi|hello|hey|good)/;
  var v517IsSocial = function (t) {
    var s = String(t == null ? '' : t).trim();
    if (!s || s.length > 40) return false;
    if (/[0-9\u0660-\u0669]/.test(s)) return false;
    if (/[?؟]/.test(s)) return false;
    var n = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[^\u0621-\u064Aa-zA-Z ]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!n) return false;
    if (!v517GreetCore.test(n)) return false;
    var toks = n.split(' ').filter(Boolean);
    if (!toks.length || toks.length > 6) return false;
    for (var i = 0; i < toks.length; i++) { if (!v517SocialTok.test(toks[i])) return false; }
    return true;
  };
  var v517Reply = function (n) {
    if (/(السلام|سلام)/.test(n)) return 'وعليكم السلام ورحمة الله وبركاته 🌿';
    if (/(شكرا|شكرًا|متشكر|تسلم)/.test(n)) return 'العفو 🙏 تحت أمرك.';
    if (/(صباح)/.test(n)) return 'صباح النور ☀️';
    if (/(مساء)/.test(n)) return 'مساء النور 🌇';
    if (/(باي|تصبح)/.test(n)) return 'تصبح على خير 🌙';
    return 'أهلاً بيك 👋 محتاج حاجة؟';
  };
  var v517H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && (p && p.fromMe !== true) && v517IsSocial(t)) {
        console.log('[v517] pure social message -> deterministic greeting chat=' + c);
        try { await audit(c, t.slice(0, 60), 'fast_greeting', 'v517 structural social gate'); } catch (e) {}
        try { await send(c, v517Reply(t)); } catch (e) {}
        return;
      }
    } catch (e) {}
    return v517H(p);
  };
  // الحساب: أرقام + علامة عملية (رموز أو كلمات أو كسور أو أس) — تغلب أي كلمة سعرية
  var v517D = '[0-9\u0660-\u0669]';
  var v517Math = new RegExp('[×÷+−*/^]|(?:^|\\s)(?:ضرب|قسمة|زائد|ناقص|ناتج|حاصل|جذر|أس|اس|مرفوع|ضعف|ثلث|تلت|ربع|رباع|أرباع|نصف|نص)(?:\\s|$)|٪|%|' + v517D + '\\s*(?:في|×|\\*)\\s*' + v517D + '|' + v517D + '\\s*[-]\\s*' + v517D);
  var v517PriceWord = /(سعر|أسعار|اسعار|بكام|بكم|كام يكلف|تكلفة|جنيه|دولار|ريال|يورو|درهم|دينار|استرليني|بيتكوين|ذهب|دهب|فضة|فضه)/;
  var v517IsPrice = function (q) {
    var s = String(q == null ? '' : q);
    if (v517Math.test(s)) return false;
    if (v517PriceWord.test(s)) return true;
    try { if (looksLikePriceQuestion(s) || priceishQ(s)) return true; } catch (e) {}
    return false;
  };
  v514IsPrice = v517IsPrice;
  v500IsPrice = v517IsPrice;
  v502IsPriceQ = v517IsPrice;
  var v517W = needsWebSearch;
  needsWebSearch = function (q) {
    var s = String(q == null ? '' : q);
    if (v517Math.test(s) && !v517PriceWord.test(s)) {
      console.log('[v517] arithmetic structure -> model');
      try { globalThis.v495ModelFirst = true; } catch (e) {}
      return false;
    }
    return v517W(q);
  };
  // طلب تقرير: نية ملف/تقرير (أي صيغة) + موضوع
  v506Res = /(تقرير|ريبورت|report|بحث\s*(?:عميق|معمق|موسع)|دراس[ةه]|تحليل\s*معمق|حلل\s*لي)/;
  console.log('[v517] structure-based intent: social / arithmetic / report request');
} catch (e) { console.log('[v517] skip ' + e.message); }

// v519: رسايل محمد نفسه (self-chat) مش «صدى» — الصدى هو ردودنا بس
try {
  var v519Ours = /^(?:\*ليث:\*\s*)?(?:تمام، شغال على التقرير|تمام، بجهز|التقرير بيتجهز|تحليل شامل|مقدرتش أطلع التقرير|مش قادر أطلع تقرير|ملاحظة: المصادر|وعليكم السلام|أهلاً بيك|اهلا بيك|صباح النور|مساء النور|العفو|تصبح على خير)/;
  v512Self = v519Ours;
  v507Self = v519Ours;
  var v519H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      var own = false;
      try { own = !!(OWN_IDS && OWN_IDS.has(c)); } catch (e) { own = false; }
      // التحية: بتتخدم لمحمد نفسه كمان، إلا لو النص هو ردّنا
      if (c && t && !v519Ours.test(t.trim()) && v517IsSocial(t)) {
        console.log('[v519] social -> greeting chat=' + c + ' fromMe=' + !!(p && p.fromMe));
        try { await audit(c, t.slice(0, 60), 'fast_greeting', 'v519 social gate'); } catch (e) {}
        try { await send(c, v517Reply(t)); } catch (e) {}
        return;
      }
      // طلب تقرير من محمد نفسه (self-chat) لازم يشتغل — الصدى بس هو اللي بيتجاهل
      if (own && t && !v519Ours.test(t.trim()) && v506Res.test(t)) {
        try { await audit(c, t.slice(0, 200), 'inbound', 'v519 research inbound'); } catch (e) {}
        var topic = v507Clean(t);
        if (!topic || topic.length <= 3) {
          try { await audit(c, t.slice(0, 100), 'report_not_started', 'v519 empty topic'); } catch (e) {}
          try { await send(c, 'مش قادر أبدأ التقرير دلوقتي — اكتبلي الموضوع (سنة/بلد/نوع) وأنا أعيد.'); } catch (e) {}
          return;
        }
        console.log('[v519] research fire and forget: ' + topic.slice(0, 50));
        try { await audit(c, topic.slice(0, 120), 'research_started', 'v519 from the raw ask'); } catch (e) {}
        researchReport(topic, c, {}).catch(async function (e) {
          try { await audit(c, topic.slice(0, 100), 'report_not_started', 'v519 throw'); } catch (e2) {}
          try { await send(c, 'مش قادر أبدأ التقرير دلوقتي — جرّب تاني بعد شوية.'); } catch (e2) {}
        });
        return;
      }
    } catch (e) { console.log('[v519] gate failed: ' + String((e && e.message) || e)); }
    return v519H(p);
  };
  console.log('[v519] own messages are not echoes; only our reply lines are');
} catch (e) { console.log('[v519] skip ' + e.message); }

// v520: الحساب البحت بيتحسب في الكود — محلل آمن بدون eval، رد فوري، صفر موديل
try {
  var v520Digit = function (s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  };
  var v520WordNum = { 'صفر': 0, 'واحد': 1, 'واحدة': 1, 'اثنين': 2, 'اتنين': 2, 'اثنان': 2, 'ثلاثة': 3, 'تلاتة': 3, 'اربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'تمانية': 8, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10, 'عشرين': 20, 'عشرون': 20, 'ثلاثين': 30, 'ثلاثون': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'تسعين': 90, 'مية': 100, 'مئة': 100, 'ميه': 100, 'الف': 1000 };
  var v520L = '[\\u0621-\\u064A]';
  var v520Rep = function (s, words, to) {
    for (var i = 0; i < words.length; i++) {
      var re = new RegExp('(^|[^\\u0621-\\u064A])' + words[i] + '([^\\u0621-\\u064A]|$)', 'g');
      s = s.replace(re, function (m, a, b) { return a + ' ' + to + ' ' + b; });
    }
    return s;
  };
  var v520ToExpr = function (raw) {
    var s = v520Digit(String(raw || '')).toLowerCase();
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
    s = s.replace(/[؟?،,!.]+/g, ' ').replace(/[×✕]/g, '*').replace(/[÷]/g, '/').replace(/[−–—]/g, '-').replace(/[٪]/g, '%');
    s = v520Rep(s, ['ثلاثة\\s*ارباع', 'ثلاثة\\s*أرباع', 'تلات\\s*اربع'], '(3/4)');
    s = v520Rep(s, ['نص', 'نصف'], '(1/2)');
    s = v520Rep(s, ['ربع'], '(1/4)');
    s = v520Rep(s, ['تلت', 'ثلث'], '(1/3)');
    s = v520Rep(s, ['خمس'], '(1/5)');
    s = v520Rep(s, ['عشر'], '(1/10)');
    s = v520Rep(s, ['كام', 'كم', 'احسب', 'احسبلي', 'احسبها', 'ناتج', 'حاصل', 'ايه', 'إيه', 'هو', 'يساوي', 'تساوي', 'بيساوي', 'الناتج', 'من فضلك', 'لو سمحت', 'يا ليث', 'ليث', 'قولي', 'قلي'], ' ');
    s = v520Rep(s, ['مرفوع\\s*(?:لأس|ل\\s*أس|الى|إلى)'], '^');
    s = v520Rep(s, ['أس', 'اس'], '^');
    s = v520Rep(s, ['مضروب\\s*في'], '*');
    s = v520Rep(s, ['ضرب'], '*');
    s = v520Rep(s, ['مقسوم\\s*(?:على|علي)'], '/');
    s = v520Rep(s, ['قسمة'], '/');
    s = v520Rep(s, ['زائد', 'نجمع', 'جمع', 'واجمع'], '+');
    s = v520Rep(s, ['ناقص', 'نطرح', 'طرح'], '-');
    s = v520Rep(s, ['جذر', 'الجذر\\s*التربيعي'], ' sqrt ');
    s = s.replace(/(\d|\))\s*في\s*(\d|\()/g, '$1*$2');
    s = s.replace(/(\d|\))\s*على\s*(\d|\()/g, '$1/$2');
    s = s.replace(/(\d)\s*%\s*من\s*(\d|\()/g, '$1/100*$2');
    s = s.replace(/%/g, '/100');
    s = s.replace(/\)\s*(\d)/g, ')*$1').replace(/(\d)\s*\(/g, '$1*(');
    var keys = Object.keys(v520WordNum).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < keys.length; i++) {
      var re = new RegExp('(^|[^\\u0621-\\u064A])' + keys[i] + '([^\\u0621-\\u064A]|$)', 'g');
      s = s.replace(re, function (m, a, b) { return a + ' ' + v520WordNum[keys[i]] + ' ' + b; });
    }
    return s.replace(/\s+/g, ' ').trim();
  };
  var v520Eval = function (expr) {
    var src = String(expr || '');
    if (!src) return null;
    var flat = src.replace(/sqrt/g, '');
    if (!/^[\d\s.+\-*/^()%]+$/.test(flat)) return null;
    var pos = 0;
    var peek = function () { while (src[pos] === ' ') pos++; return src[pos]; };
    var num = function () { var st = pos; while (pos < src.length && /[0-9.]/.test(src[pos])) pos++; if (st === pos) return null; var v = Number(src.slice(st, pos)); return isFinite(v) ? v : null; };
    var exprFn, termFn, powFn, unaryFn, primFn;
    primFn = function () {
      var c = peek();
      if (c === '(') { pos++; var v = exprFn(); if (peek() === ')') pos++; return v; }
      if (src.substr(pos, 4) === 'sqrt') { pos += 4; var a = primFn(); return a == null ? null : Math.sqrt(a); }
      if (c === '-') { pos++; var u = unaryFn(); return u == null ? null : -u; }
      if (c === '+') { pos++; return unaryFn(); }
      return num();
    };
    unaryFn = function () { return primFn(); };
    powFn = function () { var base = unaryFn(); if (base == null) return null; if (peek() === '^') { pos++; var ex = powFn(); if (ex == null) return null; return Math.pow(base, ex); } return base; };
    termFn = function () {
      var v = powFn(); if (v == null) return null;
      for (;;) { var c = peek(); if (c === '*' || c === '/') { pos++; var r = powFn(); if (r == null) return null; v = (c === '*') ? v * r : v / r; } else break; }
      return v;
    };
    exprFn = function () {
      var v = termFn(); if (v == null) return null;
      for (;;) { var c = peek(); if (c === '+' || c === '-') { pos++; var r = termFn(); if (r == null) return null; v = (c === '+') ? v + r : v - r; } else break; }
      return v;
    };
    var out = exprFn();
    while (src[pos] === ' ') pos++;
    if (pos !== src.length) return null;
    if (out == null || !isFinite(out)) return null;
    return out;
  };
  var v520Fmt = function (n) {
    var x = Math.round(Number(n) * 1e6) / 1e6;
    var s = String(x);
    if (s.indexOf('e') >= 0) s = x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    return s.replace(/[0-9]/g, function (d) { return String.fromCharCode(0x0660 + Number(d)); });
  };
  var v520Calc = function (raw) {
    var e = v520ToExpr(raw);
    if (!e || !/\d/.test(e)) return null;
    if (!/[+\-*/^%]|sqrt/.test(e)) return null;
    var v = v520Eval(e);
    if (v == null) return null;
    return { expr: e, value: v };
  };
  var v520H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && !v519Ours.test(t.trim())) {
        var r = v520Calc(t);
        if (r) {
          console.log('[v520] local math: ' + r.expr + ' = ' + r.value);
          try { await audit(c, String(t).slice(0, 80), 'local_math', 'v520 ' + r.expr + ' = ' + r.value); } catch (e) {}
          try { await send(c, 'الناتج: ' + v520Fmt(r.value)); } catch (e) {}
          return;
        }
      }
    } catch (e) { console.log('[v520] math gate failed: ' + String((e && e.message) || e)); }
    return v520H(p);
  };
  console.log('[v520] local arithmetic without eval, zero model');
} catch (e) { console.log('[v520] skip ' + e.message); }

// v521: تحية+سؤال = التحية بادئة والباقي يتحسب · الحفظ والاسترجاع · رسالة نتيجة واحدة لكل تقرير
try {
  var v521Greet = /^(?:السلام\s*عليكم(?:\s*ورحمة\s*الله(?:\s*وبركاته)?)?|سلام\s*عليكم|أهلا|اهلا|أهلًا|هاي|هلا|هلو|صباح\s*الخير|صباح\s*النور|مساء\s*الخير|مساء\s*النور|ازيك|إزيك)[\s،,.:!؟?-]+/;
  var v521GreetBack = function (g) {
    var s = String(g || '');
    if (/(السلام|سلام)/.test(s)) return 'وعليكم السلام';
    if (/(صباح)/.test(s)) return 'صباح النور';
    if (/(مساء)/.test(s)) return 'مساء النور';
    return 'أهلاً بيك';
  };
  var v521H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && !v519Ours.test(t.trim())) {
        var g = String(t).match(v521Greet);
        if (g) {
          var rest = String(t).slice(g[0].length).trim();
          if (rest.length > 2) {
            var r = v520Calc(rest);
            if (r) {
              console.log('[v521] greeting + math: ' + r.expr + ' = ' + r.value);
              try { await audit(c, String(t).slice(0, 80), 'local_math', 'v521 greet+math ' + r.expr); } catch (e) {}
              try { await send(c, v521GreetBack(g[0]) + ' — الناتج: ' + v520Fmt(r.value)); } catch (e) {}
              return;
            }
          }
        }
      }
    } catch (e) { console.log('[v521] greet+math failed: ' + String((e && e.message) || e)); }
    return v521H(p);
  };
  var v521FC = factsCommand;
  factsCommand = async function (text) {
    var t = String(text == null ? '' : text).trim();
    var m = t.match(/^(?:حفظت|احفظ|احفظلي|أحفظ|سجل|سجللي|خد\s*بالك|افتكر|افتكرلي|معلومة)\s*[:،]?\s+([\s\S]+)$/);
    if (m && String(m[1]).trim().length >= 2) {
      var fact = String(m[1]).trim();
      await pool.query('insert into facts (text) values ($1)', [fact]);
      console.log('[v521] fact saved: ' + fact.slice(0, 80));
      return 'تمام، حفظت: ' + fact;
    }
    return v521FC(text);
  };
  var v521Recall = /(بتاعي|بتاعتي|اللي قلتلك|اللي حفظت|اللي سجلت|فاكر|فاكرة|افتكرت|قولي اللي|الموعد|الميعاد|حفظته)/;
  var v521H2 = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && v521Recall.test(t) && !v517IsSocial(t) && !v519Ours.test(t.trim())) {
        var facts = [];
        try { facts = await factsList(); } catch (e) { facts = []; }
        if (facts.length) {
          console.log('[v521] recall question with ' + facts.length + ' facts');
          var a = '';
          try { a = await composeFromFacts(t, facts, c); } catch (e) { a = ''; }
          if (a && a !== CANNOT_ANSWER) {
            try { await audit(c, t.slice(0, 80), 'facts_recall', 'v521 answered from ' + facts.length + ' facts'); } catch (e) {}
            try { await send(c, String(a).slice(0, 900)); } catch (e) {}
            return;
          }
        }
      }
    } catch (e) { console.log('[v521] recall failed: ' + String((e && e.message) || e)); }
    return v521H2(p);
  };
  // حالة التقرير: إقرار واحد + نتيجة واحدة بالظبط لكل طلب
  var v521State = {};
  var v521Key = function (chatId) { return String(chatId || ''); };
  var v521New = function (chatId) { v521State[v521Key(chatId)] = { ack: false, result: false, at: Date.now() }; };
  var v521S = send;
  send = async function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    var k = v521Key(chatId);
    var st = v521State[k];
    if (st && (Date.now() - st.at) < 600000) {
      if (t.indexOf('شغال على التقرير') >= 0 || t.indexOf('بجهز تقرير') >= 0) {
        if (st.ack) {
          console.log('[v521] duplicate ack suppressed');
          try { await audit(k, 'ack', 'report_duplicate_suppressed', 'v521 ack already sent'); } catch (e) {}
          return true;
        }
        st.ack = true;
        return v521S(chatId, t, opts);
      }
      if (/(مش قادر أكتب|مش لاقي مصادر كفاية|جهزت الملف|ملخص سريع مش تقرير|تحليل شامل|مش قادر أطلع تقرير)/.test(t)) {
        if (st.result) {
          console.log('[v521] duplicate report result suppressed');
          try { await audit(k, t.slice(0, 60), 'report_duplicate_suppressed', 'v521 result already sent'); } catch (e) {}
          return true;
        }
        st.result = true;
        return v521S(chatId, t, opts);
      }
    }
    return v521S(chatId, t, opts);
  };
  var v521H3 = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && v506Res.test(t) && !v519Ours.test(t.trim())) {
        v521New(c);
      }
    } catch (e) {}
    return v521H3(p);
  };
  console.log('[v521] greeting prefix + facts save/recall + one result per report');
} catch (e) { console.log('[v521] skip ' + e.message); }

// v523: الحقائق مربوطة بالشات — ممنوع معلومة شات تبان في شات تاني
try {
  var v523ALS = null;
  try { v523ALS = new (require('async_hooks').AsyncLocalStorage)(); } catch (e) { v523ALS = null; }
  var v523Cur = function () {
    try { var st = v523ALS && v523ALS.getStore(); return String((st && st.chat) || ''); } catch (e) { return ''; }
  };
  try { pool.query('alter table facts add column if not exists chat_id text').catch(function () {}); } catch (e) {}
  var v523FL = factsList;
  factsList = async function (chatId) {
    var c = String(chatId || v523Cur() || '');
    if (!c) return await v523FL();
    var r = await pool.query('select text from facts where chat_id = $1 or chat_id is null order by id', [c]);
    return r.rows.map(function (x) { return x.text; });
  };
  var v523FC = factsCommand;
  factsCommand = async function (text, chatId) {
    var c = String(chatId || v523Cur() || '');
    var t = String(text == null ? '' : text).trim();
    var m = t.match(/^(?:حفظت|احفظ|احفظلي|أحفظ|سجل|سجللي|خد\s*بالك|افتكر|افتكرلي|معلومة)\s*[:،]?\s+([\s\S]+)$/);
    if (m && String(m[1]).trim().length >= 2) {
      var fact = String(m[1]).trim();
      await pool.query('insert into facts (text, chat_id) values ($1, $2)', [fact, c || null]);
      console.log('[v523] fact saved chat=' + (c || '-'));
      return 'تمام، حفظت: ' + fact;
    }
    if (/^(?:امسح الحقائق|مسح الحقائق|clear facts)$/.test(norm(t))) {
      if (!c) return 'مش عارف أمسح من غير شات معروف.';
      await pool.query('delete from facts where chat_id = $1', [c]);
      return 'مسحت حقائق الشات ده.';
    }
    return v523FC(t, c);
  };
  var v523H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    if (!v523ALS) return v523H(p);
    return v523ALS.run({ chat: c }, function () { return v523H(p); });
  };
  console.log('[v523] facts scoped per chat + async-local chat id');
} catch (e) { console.log('[v523] skip ' + e.message); }

// v524: استرجاع الحقائق بالكود — مطابقة كلمات السؤال بنص الحقيقة، بلا موديل
try {
  var v524Stop = /^(?:ايه|إيه|فين|امتى|إمتى|متى|هو|هي|بتاعي|بتاعتي|اللي|قلتلك|حفظت|سجلت|قولي|فاكر|فاكرة|افتكرت|الموعد|الميعاد|كان|كانت|على|عن|من|في|ال|يا|دلوقتي|امبارح|النهاردة)$/;
  var v524Toks = function (s) {
    return String(s == null ? '' : s).replace(/[^\u0621-\u064A0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w && w.length > 1 && !v524Stop.test(w); });
  };
  var v524Pick = function (q, facts) {
    var qt = v524Toks(q);
    if (!qt.length) return null;
    var scored = [];
    for (var i = 0; i < facts.length; i++) {
      var ft = v524Toks(facts[i]);
      var hit = 0;
      for (var j = 0; j < qt.length; j++) { if (ft.indexOf(qt[j]) >= 0) hit++; }
      if (hit) scored.push({ fact: String(facts[i]), hit: hit });
    }
    if (!scored.length) return null;
    scored.sort(function (a, b) { return b.hit - a.hit; });
    var top = [];
    for (var k = 0; k < scored.length && k < 3; k++) { if (scored[k].hit === scored[0].hit) top.push(scored[k].fact); }
    return top;
  };
  var v524H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && v521Recall.test(t) && !v517IsSocial(t) && !v519Ours.test(t.trim())) {
        var fs = [];
        try { fs = await factsList(c); } catch (e) { fs = []; }
        var pick = fs.length ? v524Pick(t, fs) : null;
        if (pick && pick.length) {
          var ans = (pick.length === 1) ? pick[0] : ('اللي عندي:\n' + pick.map(function (x, k) { return (k + 1) + ') ' + x; }).join('\n'));
          try { await audit(c, t.slice(0, 80), 'facts_recall_code', 'v524 matched ' + pick.length); } catch (e) {}
          try { await send(c, String(ans).slice(0, 900)); } catch (e) {}
          return;
        }
      }
    } catch (e) { console.log('[v524] recall failed: ' + String((e && e.message) || e)); }
    return v524H(p);
  };
  console.log('[v524] deterministic fact recall, zero model');
} catch (e) { console.log('[v524] skip ' + e.message); }

// v526: شات محمد مايفضلش ساكت — لو الدورة مابعتتش أي حاجة، رد حتمي بدل البلع
try {
  var v526ALS = new (require('async_hooks').AsyncLocalStorage)();
  var v526Send = send;
  send = async function (chatId, text, opts) {
    try {
      var st0 = v526ALS.getStore();
      if (st0 && String(chatId || '') === st0.chat) {
        if (st0.fallback) { console.log('[v526] late reply after fallback chat=' + chatId); try { await audit(String(chatId || ''), String(text || '').slice(0, 60), 'fallback_blocked_by_late_reply', 'v526 late reply'); } catch (e) {} }
        st0.sent = true;
      }
    } catch (e) {}
    return v526Send(chatId, text, opts);
  };
  var v526H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    var t = String((p && (p.body || p.text)) || '');
    var own = false;
    try { own = OWN_IDS.has(c); } catch (e) { own = false; }
    if (!c || !t || !own) return v526H(p);
    var st = { chat: c, sent: false };
    await v526ALS.run(st, function () { return v526H(p); });
    var waited = 0;
    while (!st.sent && waited < 3000) { await new Promise(function (r) { setTimeout(r, 250); }); waited += 250; }
    var mode = 'canned';
    try { mode = await getSetting('mode', 'canned'); } catch (e) {}
    if (!st.sent && mode !== 'smart') {
      console.log('[v526] no reply this turn -> deterministic fallback chat=' + c);
      try { await audit(c, t.slice(0, 80), 'no_reply_fallback', 'v526 deterministic fallback'); } catch (e) {}
      try { await send(c, 'مش لاقي إجابة واضحة للسؤال ده. اكتبه بطريقة تانية أو قولي محتاج إيه بالظبط وأنا أساعدك.'); st.fallback = true; } catch (e) {}
    }
  };
  console.log('[v526] owner chat never ends silent in canned mode');
} catch (e) { console.log('[v526] skip ' + e.message); }


// v528: مرحلة التحقق النهائي — المكان الوحيد اللي بيلمس نص الرد قبل الإرسال
try {
  var v528SrcRx = /المصادر\s*:|أرقام\s+من\s+المصادر\s*:/;
  var v528StripSrc = function (t) {
    return String(t == null ? '' : t).replace(/(?:\n\s*)+(?:المصادر(?:\s+اللي\s+دوّرت\s+فيها)?|أرقام\s+من\s+المصادر)\s*:[^\n]*/g, '').trim();
  };
  var v528IsAlert = function (t) { return /^\s*(?:⚠️|📋\s*ملخص)/.test(String(t == null ? '' : t)); };
  var v528AckRx = /(?:شغال على التقرير|بجهز التقرير|التقرير بيتجهز)/;
  var v528NoteRx = /^\s*ملاحظة\s*:/;
  var v528Reports = {};
  var v528Validate = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t = String(text == null ? '' : text);
    var own = false;
    try { own = OWN_IDS.has(c); } catch (e) { own = false; }
    var media = !!(opts && (opts.media || opts.file || opts.url || opts.document || opts.ptt || opts.image));
    if (!t.trim() && !media) {
      try { await audit(c, '', 'empty_reply_blocked', 'v528 empty text after filters'); } catch (e) {}
      return { action: 'drop', text: '', why: 'empty' };
    }
    if (own && v528IsAlert(t)) {
      try { await audit(c, t.slice(0, 80), 'alert_not_reply', 'v528 alert to owner chat suppressed'); } catch (e) {}
      return { action: 'drop', text: '', why: 'alert_not_reply' };
    }
    var searched = (globalThis.search_ok === 1) || !!(opts && String(opts.srcText || '').trim());
    if (!searched && v528SrcRx.test(t)) {
      var cutSrc = v528StripSrc(t);
      if (cutSrc) {
        try { await audit(c, cutSrc.slice(-80), 'src_block_dropped', 'v528 no search this turn'); } catch (e) {}
        t = cutSrc;
      }
    }
    var st = v528Reports[c];
    if (st && (Date.now() - Number(st.at || 0) > 600000)) { delete v528Reports[c]; st = null; }
    if (v528AckRx.test(t)) {
      v528Reports[c] = { at: Date.now(), result: false };
      return { action: 'send', text: t, why: 'report_ack' };
    }
    if (st && !st.result && !v528NoteRx.test(t)) {
      st.result = true; st.at = Date.now();
      return { action: 'send', text: t, why: 'report_result' };
    }
    if (st && st.result) {
      try { await audit(c, t.slice(0, 60), 'report_duplicate_suppressed', 'v528 one result per report'); } catch (e) {}
      return { action: 'drop', text: '', why: 'report_duplicate' };
    }
    return { action: 'send', text: t, why: 'plain' };
  };
  var v528HasSrc = function (x) { return /https?:\/\/|المصادر|المصدر/.test(String(x == null ? '' : x)); };
  var v528Count = function (x) { return String(x == null ? '' : x).split('\n').filter(function (y) { return String(y).trim(); }).length; };
  var v528Guard = function (orig, x) {
    var o = String(x == null ? '' : x);
    var t = String((orig && orig.text) == null ? '' : orig.text);
    if (!t.trim()) return { text: o, changed: false };
    if (v528Count(o) < 2) return { text: o, changed: false };
    if (!v528HasSrc(o)) return { text: o, changed: false };
    return { text: t, changed: !!(orig && orig.changed) };
  };
  var v528S487 = v487Strip;
  v487Strip = function (x) { return v528Guard(v528S487(x), x); };
  var v528S488 = v488Strip;
  v488Strip = function (x) { return v528Guard(v528S488(x), x); };
  var v528Send = send;
  send = async function (chatId, text, opts) {
    var v = await v528Validate(chatId, text, opts);
    if (v.action === 'drop') { console.log('[v528] drop (' + v.why + ') chat=' + String(chatId || '')); return false; }
    return v528Send(chatId, v.text, opts);
  };
  var v528H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c = String((p && (p.from || p.chatId)) || '');
      var t = String((p && (p.body || p.text)) || '');
      if (c && t && !v519Ours.test(t.trim())) {
        var st0 = v528Reports[c];
        if (st0 && st0.result) delete v528Reports[c];
      }
    } catch (e) {}
    return v528H(p);
  };
  globalThis.v528Stage = true;
  console.log('[v528] final validation stage: empty, alert, sources, one-result — one place');
} catch (e) { console.log('[v528] skip ' + e.message); }

// v529: وقف حلقة البلع — ردودنا نفسها مايتعاملش معاها كرسالة داخلة + البديل مرة واحدة لكل رسالة
try {
  var v529Own = /^(?:\*ليث:\*\s*)?(?:مش لاقي إجابة واضحة للسؤال ده|تمام، شغال على التقرير|مش قادر أطلع تقرير|جمعت \d+ مصدر|ملاحظة: المصادر|اللي عندي:|وعليكم السلام|أهلاً بيك|صباح النور|مساء النور|مش لاقي سعر محدّث)/;
  var v529Seen = {};
  var v529Recent = {};
  var v529H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    var t = String((p && (p.body || p.text)) || '');
    var id = String((p && p.id) || '');
    if (t && v529Own.test(t.trim())) {
      console.log('[v529] our own line ignored chat=' + c);
      try { await audit(c, t.slice(0, 60), 'own_line_ignored', 'v529 loop guard'); } catch (e) {}
      return;
    }
    if (id) {
      if (v529Seen[id]) {
        console.log('[v529] duplicate inbound id ignored chat=' + c);
        try { await audit(c, t.slice(0, 60), 'duplicate_inbound_id', 'v529 same message id'); } catch (e) {}
        return;
      }
      v529Seen[id] = Date.now();
      if (Object.keys(v529Seen).length > 500) { v529Seen = {}; }
    }
    return v529H(p);
  };
  var v529Send = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t = String(text == null ? '' : text);
    var k = c + '|' + t.slice(0, 120);
    var now = Date.now();
    if (v529Recent[k] && (now - v529Recent[k]) < 60000) {
      console.log('[v529] duplicate send suppressed chat=' + c);
      try { await audit(c, t.slice(0, 60), 'duplicate_suppressed', 'v529 same text within 60s'); } catch (e) {}
      try { var st9 = v526ALS && v526ALS.getStore(); if (st9 && String(chatId || '') === st9.chat) st9.sent = true; } catch (e) {}
      return false;
    }
    v529Recent[k] = now;
    if (Object.keys(v529Recent).length > 300) { v529Recent = {}; }
    return v529Send(chatId, t, opts);
  };
  console.log('[v529] own lines ignored, duplicate sends suppressed');
} catch (e) { console.log('[v529] skip ' + e.message); }
// v531: قفل الخدمة مايتفتحش لوحده — env له أولوية، وأوامر التشغيل من الـsweep replay بتتجاهل
try {
  var v531Get = getSetting;
  getSetting = async function (k, d) {
    if (String(k) === 'paused') {
      var e = String(process.env.PAUSED || process.env.V531_PAUSED || '').trim();
      if (e === '1') return '1';
    }
    return v531Get(k, d);
  };
  var v531Cmd = /^(?:تشغيل|كمل|resume|start|شغل تاني|شيل الوقف|الغاء الوقف|إلغاء الوقف)$/;
  var v531H = handleMessage;
  handleMessage = async function (p) {
    try {
      var src = String((p && p.source) || '');
      var t = String((p && (p.body || p.text)) || '').trim();
      if (/sweep/i.test(src) && v531Cmd.test(norm(t))) {
        console.log('[v531] command from a sweep replay ignored');
        try { await audit(String((p && (p.from || p.chatId)) || ''), t.slice(0, 60), 'sweep_command_ignored', 'v531 replay cannot flip paused'); } catch (e) {}
        return;
      }
    } catch (e) {}
    return v531H(p);
  };
  console.log('[v531] paused env priority + sweep replay cannot flip it');
} catch (e) { console.log('[v531] skip ' + e.message); }
// v532: سقف الحارس + قاطع الحلقة — الحساب قبل استثناء الـguard، والسقف لكل شات
try {
  var v532GuardAt = {};
  var v532ChatAt = {};
  var v532CapNotified = {};
  var v532LastTxt = {};
  var v532Notified = {};
  var v532Send = send;
  var v532Limit = 5;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t = (text == null) ? '' : String(text);
    var isGuard = !!(opts && opts.guard === true);
    var nowC = Date.now();
    var allAt = (v532ChatAt[c] || []).filter(function (x) { return nowC - x < 60000; });
    if (allAt.length >= 8) {
      v532ChatAt[c] = allAt;
      try { await audit(c, t.slice(0, 60), 'chat_rate_cap', 'v532 8 sends/min per chat'); } catch (e) {}
      console.log('[v532] chat rate cap hit chat=' + c);
      var lastC = Number(v532CapNotified[c] || 0);
      if (!lastC || nowC - lastC > 600000) {
        v532CapNotified[c] = nowC;
        try { await v532Send(c, '⚠️ وقفت الإرسال في الشات ده مؤقتًا — كمية رسايل غير طبيعية.', { guard: true }); } catch (e) {}
      }
      return false;
    }
    allAt.push(nowC);
    v532ChatAt[c] = allAt;
    var st = v532LastTxt[c] || { text: '', n: 0, at: 0 };
    var nowT = Date.now();
    if (t && t === st.text && (nowT - Number(st.at || 0)) < 120000) { st.n += 1; } else { st.text = t; st.n = 1; }
    st.at = nowT;
    v532LastTxt[c] = st;
    if (t && st.n >= 3) {
      try { await audit(c, t.slice(0, 60), 'loop_breaker_tripped', 'v532 3 identical consecutive replies'); } catch (e) {}
      console.log('[v532] loop breaker tripped chat=' + c);
      var lastN = Number(v532Notified[c] || 0);
      if (!lastN || Date.now() - lastN > 600000) {
        v532Notified[c] = Date.now();
        try { await v532Send(c, '⚠️ وقفت الردود المتكررة في الشات ده — محتاج مراجعة.', { guard: true }); } catch (e) {}
      }
      return false;
    }
    if (isGuard) {
      var now = Date.now();
      var arr = (v532GuardAt[c] || []).filter(function (x) { return now - x < 60000; });
      if (arr.length >= v532Limit) {
        v532GuardAt[c] = arr;
        try { await audit(c, t.slice(0, 60), 'guard_cap_hit', 'v532 guard cap ' + v532Limit + '/min'); } catch (e) {}
        console.log('[v532] guard cap hit chat=' + c);
        return false;
      }
      arr.push(now);
      v532GuardAt[c] = arr;
    }
    return v532Send(chatId, t, opts);
  };
  console.log('[v532] guard cap 5/min per chat counted before the guard bypass + loop breaker');
} catch (e) { console.log('[v532] skip ' + e.message); }
// v533: نفس الحدث مايتعالجش مرتين — wa_id متخزن في الداتابيز، فالحارس بيعيش بعد الريستارت
try {
  try { pool.query('alter table audit_log add column if not exists wa_id text').catch(function () {}); } catch (e) {}
  try { pool.query('create index if not exists audit_log_wa_idx on audit_log (wa_id)').catch(function () {}); } catch (e) {}
  var v533H = handleMessage;
  handleMessage = async function (p) {
    var c = String((p && (p.from || p.chatId)) || '');
    var t = String((p && (p.body || p.text)) || '');
    var waId = String((p && p.id) || '');
    if (c && t && waId && !/^sweep-/i.test(waId)) {
      try {
        var dup = await pool.query("select id from audit_log where wa_id=$1 and kind in ('in','inbound','sent','in_wa') limit 1", [waId]);
        if (dup.rows.length) {
          console.log('[v533] duplicate event after restart ignored wa_id=' + waId.slice(0, 24));
          try { await audit(c, t.slice(0, 60), 'duplicate_inbound_id', 'v533 wa_id already handled'); } catch (e) {}
          return;
        }
        await pool.query("insert into audit_log (chat_id, text, kind, reason, build, wa_id) values ($1,$2,'in_wa',$3,$4,$5)", [c, String(t).slice(0, 500), 'v533 first sight of this wa_id', 'v533', waId]);
      } catch (e) { console.log('[v533] dup check failed: ' + String((e && e.message) || e)); }
    }
    return v533H(p);
  };
  console.log('[v533] persistent wa_id dedup across restarts');
} catch (e) { console.log('[v533] skip ' + e.message); }
// v534: paused قفل حقيقي على أعمق نقطة إرسال — بيمنع حتى شات محمد (الكونسول) والتذكيرات
try {
  var v534Send = send;
  send = async function (chatId, text, opts) {
    var locked = false;
    try {
      var e1 = String(process.env.PAUSED || process.env.V531_PAUSED || '').trim();
      if (e1 === '1') locked = true;
      if (!locked) { if ((await getSetting('paused', '0')) === '1') locked = true; }
    } catch (e) { locked = false; }
    if (locked) {
      try { await audit(String(chatId || ''), String(text == null ? '' : text).slice(0, 120), 'blocked_paused', 'v534 hard lock'); } catch (e) {}
      console.log('[v534] paused hard lock, send blocked chat=' + chatId);
      return false;
    }
    return v534Send(chatId, text, opts);
  };
  console.log('[v534] paused blocks every send path including console and reminders');
} catch (e) { console.log('[v534] skip ' + e.message); }
// v535: (1) قفل paused يمتد لمسارات الإرسال الخام اللي مش بتعدي على send()
//            (ستيكر / تفاعل / فويس / ملف / تايبينج) — على شات محمد نفسه كمان
//       (2) رسالة مش سؤال واضح -> سكوت، مش اعتذار («مش لاقي إجابة» ممنوعة على المجاملة)
//       (3) رد واحد لكل رسالة داخلة — مفيش اعتذار تاني بعد رد اتبعت فعلاً
// المبدأ: التصنيف بالشكل (؟ / رابط / رقم+معامل / أداة استفهام أو طلب) — مفيش قاموس أسئلة ومفيش مطابقة نص سؤال.
try {
  var v535Canned = /مش لاقي إجابة واضحة|مش لاقي إجابة موثوقة|السؤال ده محتاج وقت أطول|الرد واخد وقت أطول من المعتاد|مش فاهم قصدك|مش لاقي سعر محدّث|مش لاقي مصادر/;
  var v535In = new Map();
  var v535Gen = new Map();
  var v535RepliedGen = new Map();

  function v535Asks(t, media) {
    var s = String(t == null ? '' : t).trim();
    if (media) return true;
    if (!s) return false;
    if (/[?؟]/.test(s)) return true;
    if (/https?:\/\//i.test(s)) return true;
    if (/\d\s*[+\-*/×÷=^%]\s*\d/.test(s)) return true;
    if (/(^|\s)(هل|ايه|إيه|كام|بكام|امتى|إمتى|فين|مين|ليه|ليش|ازاي|إزاي|عايز|عاوز|محتاج|ممكن|اعمل|سجل|فكرني|احسب|اكتب|ابعت|قولي|وريني|نزل|ابحث|دور|what|how|why|when|where|who|which)(\s|$)/i.test(s)) return true;
    return false;
  }

  var v535H = handleMessage;
  handleMessage = async function (p) {
    try {
      var c0 = String((p && (p.from || p.chatId)) || '');
      var t0 = String((p && (p.body || p.text)) || '');
      var media0 = !!(p && (p.hasMedia || (p.media && (p.media.url || p.media.mimetype)) || (p.type && String(p.type) !== 'text')));
      if (c0) {
        var g0 = (v535Gen.get(c0) || 0) + 1;
        v535Gen.set(c0, g0);
        v535In.set(c0, { text: t0, media: media0, ts: Date.now(), gen: g0 });
      }
    } catch (e) {}
    return v535H(p);
  };

  var v535Send = send;
  send = async function (chatId, text, opts) {
    var c = String(chatId || '');
    var t = String(text == null ? '' : text);
    try {
      if (v535Canned.test(t)) {
        var inb = v535In.get(c) || null;
        var notQuestion = !!(inb && !v535Asks(inb.text, inb.media));
        // الرد التاني ممنوع بس لو الرسالة الحالية نفسها اتجاوبت خلاص (نفس الجيل)
        var soonAfter = !!(inb && v535RepliedGen.get(c) === inb.gen);
        if (notQuestion || soonAfter) {
          var why = notQuestion ? 'not a question' : 'already replied to this inbound';
          try { await audit(c, t.slice(0, 120), 'no_reply', 'v535 silence: ' + why); } catch (e) {}
          console.log('[v535] silence, no apology chat=' + c + ' why=' + why);
          return false;
        }
      }
    } catch (e) {}
    var r = await v535Send(chatId, text, opts);
    try { if (r !== false) { var i1 = v535In.get(c); if (i1) v535RepliedGen.set(c, i1.gen); } } catch (e) {}
    return r;
  };
  console.log('[v535] silence for non-questions + one reply per inbound');
} catch (e) { console.log('[v535] skip ' + e.message); }

// v535b: نفس القفل على المسارات الخام اللي بتكلم WAHA من غير send()
try {
  var v535PausedNow = async function () {
    try { if (String(process.env.PAUSED || process.env.V531_PAUSED || '').trim() === '1') return true; } catch (e) {}
    try { if ((await getSetting('paused', '0')) === '1') return true; } catch (e) {}
    return false;
  };
  var v535Lock = async function (name, chatId) {
    var locked = false;
    try { locked = await v535PausedNow(); } catch (e) { locked = false; }
    if (!locked) return false;
    try { await audit(String(chatId || ''), name, 'blocked_paused', 'v535 raw path lock'); } catch (e) {}
    console.log('[v535] paused lock blocked ' + name + ' chat=' + chatId);
    return true;
  };
  if (typeof sendStickerById === 'function') {
    var v535Sticker = sendStickerById;
    sendStickerById = async function (chatId, id) {
      if (await v535Lock('sendSticker', chatId)) return { ok: false, error: 'paused' };
      return v535Sticker(chatId, id);
    };
  }
  if (typeof reactTo === 'function') {
    var v535React = reactTo;
    reactTo = async function (chatId, messageId, reaction) {
      if (await v535Lock('reaction', chatId)) return false;
      return v535React(chatId, messageId, reaction);
    };
  }
  if (typeof voiceNote === 'function') {
    var v535Voice = voiceNote;
    voiceNote = async function (chatId, text) {
      if (await v535Lock('voiceNote', chatId)) return false;
      return v535Voice(chatId, text);
    };
  }
  if (typeof sendFileBytes === 'function') {
    var v535File = sendFileBytes;
    sendFileBytes = async function (chatId, buf, filename, mimetype, caption) {
      if (await v535Lock('sendFileBytes', chatId)) return { ok: false, reason: 'paused' };
      return v535File(chatId, buf, filename, mimetype, caption);
    };
  }
  if (typeof typingOn === 'function') {
    var v535Typing = typingOn;
    typingOn = async function (chatId) {
      if (await v535Lock('typing', chatId)) return false;
      return v535Typing(chatId);
    };
  }
  console.log('[v535] paused lock armed on sticker/reaction/voice/file/typing');
} catch (e) { console.log('[v535b] skip ' + e.message); }
// v536: قالب التحية مايمسكش سؤال — لو الرسالة فيها سؤال/طلب واضح، التحية تتخطى والمسار العادي يكمل
// نفس منطق v535Asks: شكل الرسالة (؟ / رابط / رقم+معامل / أداة استفهام أو طلب)، مفيش قاموس أسئلة.
try {
  var v536Asks = (typeof v535Asks === 'function') ? v535Asks : function () { return false; };
  var v536Route = needsWebSearch;
  needsWebSearch = function (t) {
    var r = v536Route(t);
    try {
      if (typeof V424_REASON !== 'undefined' && V424_REASON === 'greeting' && v536Asks(t, false)) {
        V424_REASON = '';
        console.log('[v536] greeting template skipped: the message asks something');
        audit('chat', String(t || '').slice(0, 60), 'greeting_skipped', 'v536 asks-something').catch(function () {});
      }
    } catch (e) {}
    return r;
  };
  if (typeof v517IsSocial === 'function') {
    var v536Social = v517IsSocial;
    v517IsSocial = function (q) {
      try { if (v536Asks(q, false)) return false; } catch (e) {}
      return v536Social(q);
    };
  }
  console.log('[v536] greeting templates yield to real questions');
} catch (e) { console.log('[v536] skip ' + e.message); }
