// v426: الرسايل القصيرة الاجتماعية بتوصل للموديل من غير تاريخ الشات — مفيش سحب لإجابة قديمة
try {
  var v426G = askGemini;
  askGemini = function (chatId, text, mode, extra, modelName) {
    var t = String(text == null ? '' : text);
    var x = String(extra == null ? '' : extra);
    try {
      var isSearch = x.indexOf('المصادر:') >= 0 || x.indexOf('السؤال:') >= 0;
      var shortSocial = t.length <= 40 && !isSearch;
      if (shortSocial) {
        var iso = String(chatId || '') + ':iso';
        console.log('[v426] short message answered with no chat history');
        return v426G.call(null, iso, t, mode, x + '\nالرسالة الحالية دي لوحدها — رد عليها من غير أي اعتماد على كلام قديم.', modelName);
      }
    } catch (e) {}
    return v426G.call(null, chatId, t, mode, x, modelName);
  };
  console.log('[v426] short-message history isolation armed');
} catch (e) { console.log('[v426] skip ' + e.message); }
