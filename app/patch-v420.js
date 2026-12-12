// v420: ليث مايتكلمش بصيغة محمد — مفيش «أنا في البيت» ولا ادعاء بمعرفة مكانه
try {
  var V420_ID = /(أنا محمد|انا محمد|أنا في البيت|انا في البيت|أنا مشغول|انا مشغول|أنا موجود|انا موجود|مكاني|أنا رايح|انا رايح|أنا جاي|انا جاي|أنا عند|انا عند|أنا مش في البيت|انا مش في البيت)/;
  var V420_LINE = 'أنا ليث، مساعد محمد الآلي. محمد مش موجود دلوقتي — تحب أوصّله حاجة؟';
  var v420Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var own = false;
    try { own = !!(OWN_IDS && OWN_IDS.has(String(chatId || ''))); } catch (e) {}
    if (!own && V420_ID.test(s)) {
      console.log('[v420] blocked a first-person-as-Mohamed reply');
      audit('send', s.slice(0, 120), 'identity_guard', 'v420 replied as Mohamed').catch(function () {});
      s = V420_LINE;
    }
    return await v420Send(chatId, s);
  };
  console.log('[v420] identity guard armed');
} catch (e) { console.log('[v420] skip ' + e.message); }
