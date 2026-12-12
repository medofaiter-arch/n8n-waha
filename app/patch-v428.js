// v428: «تقرير عن ...» بيروح لمسار البحث العميق قبل أي راوتر + عزل السياق لكل رد محادثة
try {
  var v428G = askGemini;
  askGemini = function (chatId, text, mode, extra, modelName) {
    var t = String(text == null ? '' : text);
    var x = String(extra == null ? '' : extra);
    try {
      var isSearch = x.indexOf('المصادر:') >= 0 || x.indexOf('السؤال:') >= 0;
      var chatRoute = (typeof V414_CHAT !== 'undefined') && V414_CHAT === true;
      if (!isSearch && (t.length <= 40 || chatRoute)) {
        return v428G.call(null, String(chatId || '') + ':iso', t, mode, x + '\nالرسالة الحالية دي لوحدها — رد عليها من غير أي اعتماد على كلام قديم.', modelName);
      }
    } catch (e) {}
    return v428G.call(null, chatId, t, mode, x, modelName);
  };
  var v428Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var raw = String((p && (p.body || p.text)) || '');
      if (raw && typeof isResearchAsk === 'function' && isResearchAsk(raw)) {
        var own = false;
        try { own = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) {}
        if (own) {
          var topic = String(researchTopic(raw) || '').trim();
          if (topic && topic.length > 3) {
            console.log('[v428] research started: ' + topic.slice(0, 60));
            audit(chat, topic.slice(0, 120), 'research_started', 'v428').catch(function () {});
            researchReport(topic, chat, {}).catch(function (e) { console.log('[v428] research failed: ' + e.message); });
            return;
          }
        }
      }
    } catch (e) { console.log('[v428] research guard failed: ' + e.message); }
    return v428Base(p);
  };
  console.log('[v428] research first + chat isolation armed');
} catch (e) { console.log('[v428] skip ' + e.message); }
