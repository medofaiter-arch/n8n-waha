// v391: sanitize the "always say انت" instruction in every prompt, and add the sources block on send() too
function v391fixPrompt(s) {
  var t = String(s == null ? '' : s);
  try {
    t = t.replace(/ممنوع تتكلم عن محمد بصيغة الغائب[^.\n]*\.?/g, 'كلم محمد بـ«انت» لو بتتكلم عنه هو شخصيًا، ولو الجملة عن أي حاجة أو شخص تاني استخدم ضميرها الطبيعي (هو/هي).');
    t = t.replace(/كلمه بـ«انت» على طول\.?/g, 'لو بتتكلم عن محمد نفسه كلمه بـ«انت»؛ ولو عن حاجة تانية استخدم ضميرها.');
    t = t.replace(/كلمه بانت على طول\.?/g, 'لو بتتكلم عن محمد نفسه كلمه بـ«انت»؛ ولو عن حاجة تانية استخدم ضميرها.');
  } catch (e) {}
  return t;
}
function v391wrap(name, fn) {
  return function () {
    var args = Array.prototype.slice.call(arguments);
    for (var i = 0; i < args.length; i++) { if (typeof args[i] === 'string') args[i] = v391fixPrompt(args[i]); }
    return fn.apply(null, args);
  };
}
try { var v391a = askGemini; askGemini = v391wrap('askGemini', v391a); } catch (e) { console.log('[v391] askGemini skip'); }
try { var v391b = askGroq; askGroq = v391wrap('askGroq', v391b); } catch (e) { console.log('[v391] askGroq skip'); }
try { var v391c = geminiText; geminiText = v391wrap('geminiText', v391c); } catch (e) { console.log('[v391] geminiText skip'); }
try { var v391d = geminiCall; geminiCall = v391wrap('geminiCall', v391d); } catch (e) { console.log('[v391] geminiCall skip'); }
console.log('[v391] prompt sanitizer armed');
function v391addSources(t) {
  var out = String(t == null ? '' : t);
  try {
    var recent = V389_SEARCH_AT && (Date.now() - V389_SEARCH_AT < 3 * 60 * 1000);
    if (!recent) return out;
    var doms = v389Domains();
    if (!doms.length) return out;
    if (out.indexOf('المصادر:') >= 0 || out.indexOf('المصادر اللي دوّرت فيها') >= 0) return out;
    if (out.indexOf('مش لاقي معلومات كافية') === 0) out = out + '\n\nالمصادر اللي دوّرت فيها: ' + doms.join(' · ');
    else out = out + '\n\nالمصادر: ' + doms.join(' · ');
    audit('src_block', out.slice(-120), 'src_block_added', doms.length + ' domains').catch(function () {});
  } catch (e) {}
  return out;
}
try { var v391s = send; send = function (chatId, text, opts) { return v391s(chatId, v391addSources(text), opts); }; } catch (e) { console.log('[v391] send skip'); }
try { var v391s2 = sendInChat; sendInChat = function (chatId, text, opts) { return v391s2(chatId, v391addSources(text), opts); }; } catch (e) { console.log('[v391] sendInChat skip'); }
console.log('[v391] sources block on send paths armed');
