// v425: التحية بتترد من القالب قبل ما الموديل يتنادى أصلاً
try {
  var v425G = askGemini;
  askGemini = function (chatId, text, mode, extra, modelName) {
    try {
      if (typeof V424_REASON !== 'undefined' && V424_REASON === 'greeting') {
        var r = V424_REPLIES[V424_i % V424_REPLIES.length];
        V424_i++;
        console.log('[v425] greeting answered before the model');
        audit('chat', String(text || '').slice(0, 60), 'greeting_template', 'v425').catch(function () {});
        return Promise.resolve(r);
      }
    } catch (e) {}
    return v425G.call(null, chatId, text, mode, extra, modelName);
  };
  console.log('[v425] greeting short-circuit armed');
} catch (e) { console.log('[v425] skip ' + e.message); }
