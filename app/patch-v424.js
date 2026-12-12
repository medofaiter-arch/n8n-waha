// v424: التحية بتترد من قالب ثابت — مش من الموديل، فمفيش سحب لإجابة قديمة
try {
  var V424_REASON = '';
  var v424Route = needsWebSearch;
  needsWebSearch = function (t) {
    var r = v424Route(t);
    try {
      var n = norm(String(t || ''));
      V424_REASON = /^(السلام|سلام|صباح|مساء|اهلا|أهلا|هاي|هلا|ازيك|إزيك|اخبارك|أخبارك|شكرا|شكرًا|تسلم|تمام|ماشي|اوك|أوك|انت مين|إنت مين|انتي مين|إنتي مين)( |$)/.test(n.replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim()) ? 'greeting' : '';
    } catch (e) { V424_REASON = ''; }
    return r;
  };
  var V424_REPLIES = ['أهلاً بيك 👋 عامل إيه؟', 'هاي 👋 محتاج حاجة؟', 'أهلاً 🙂 قولي محتاج إيه؟'];
  var V424_i = 0;
  var v424Draft = composeDraft;
  composeDraft = function (incoming, force, chatId, opts) {
    if (V424_REASON === 'greeting') {
      var r = V424_REPLIES[V424_i % V424_REPLIES.length];
      V424_i++;
      console.log('[v424] greeting answered from a template');
      audit('chat', String(incoming || '').slice(0, 60), 'greeting_template', 'v424').catch(function () {});
      return Promise.resolve(r);
    }
    return v424Draft(incoming, force, chatId, opts);
  };
  console.log('[v424] greeting template armed');
} catch (e) { console.log('[v424] skip ' + e.message); }
