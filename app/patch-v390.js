// v390: capture sources from every model call, add the block at send, and fix «انت + اسم لاتيني»
function v390cap(args) {
  try {
    for (var a = 0; a < args.length; a++) {
      var s = String(args[a] || '');
      if (s.length > 40 && s.indexOf('المصادر:') >= 0) V385_SRC = s;
    }
  } catch (e) {}
}
try { var v390g1 = askGemini; askGemini = function () { v390cap(arguments); return v390g1.apply(null, arguments); }; } catch (e) { console.log('[v390] askGemini skip'); }
try { var v390g2 = askGroq; askGroq = function () { v390cap(arguments); return v390g2.apply(null, arguments); }; } catch (e) { console.log('[v390] askGroq skip'); }
try { var v390g3 = geminiText; geminiText = function () { v390cap(arguments); return v390g3.apply(null, arguments); }; } catch (e) { console.log('[v390] geminiText skip'); }
try { var v390g4 = geminiCall; geminiCall = function () { v390cap(arguments); return v390g4.apply(null, arguments); }; } catch (e) { console.log('[v390] geminiCall skip'); }
console.log('[v390] source capture widened');
try {
  var v390S = sendInChat;
  sendInChat = function (chatId, text, opts) {
    var t = String(text == null ? '' : text);
    try {
      var recent = V389_SEARCH_AT && (Date.now() - V389_SEARCH_AT < 3 * 60 * 1000);
      var doms = recent ? v389Domains() : [];
      if (!recent) audit('src_block', 'no recent search', 'src_block_skip', 'no-search').catch(function () {});
      else if (!doms.length) audit('src_block', 'no domains captured', 'src_block_skip', 'empty').catch(function () {});
      else if (t.indexOf('المصادر:') < 0 && t.indexOf('المصادر اللي دوّرت فيها') < 0) {
        if (t.indexOf('مش لاقي معلومات كافية') === 0) t = t + '\n\nالمصادر اللي دوّرت فيها: ' + doms.join(' · ');
        else t = t + '\n\nالمصادر: ' + doms.join(' · ');
        audit('src_block', String(t).slice(-120), 'src_block_added', doms.length + ' domains').catch(function () {});
      }
    } catch (e) { console.log('[v390] add skip ' + e.message); }
    return v390S(chatId, t, opts);
  };
  console.log('[v390] sources block at send armed');
} catch (e) { console.log('[v390] send wrap skip ' + e.message); }
try {
  var v390P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v390P(chatId, incoming, text, regen, opts);
    var s = String(r == null ? '' : r);
    s = s.replace(/(^|[\s،.؟!:\n])(انت|إنت)\s+([A-Za-z][A-Za-z0-9.\-]*)/g, function (m, pre, pr, w) {
      console.log('[v390] pronoun fixed before latin name: ' + w);
      return pre + 'هو ' + w;
    });
    return s;
  };
  console.log('[v390] latin-name pronoun fix armed');
} catch (e) { console.log('[v390] pronoun skip ' + e.message); }
