// ===== v317: فلتر تسريب التعليمات الداخلية =====
console.log('[app] build: v317-leakfilter');
const v317Build = 'v317-leakfilter';
const V317_LEAK = /(JSON|json|برومبت|prompt|system prompt|نموذج لغوي|موديل الذكاء|الموديل اللي|تعليماتي|تعليمات النظام|تعليمات داخلية|قواعد صارمة|الالتزام بالتنسيق|بتنسيق ال|تنسيق الـ|افتراضات خارجية|كود البرمجة|مخطط الرد)/;
const V317_GREET_HEAD = /^(وعليكم السلام|السلام عليكم|أهلاً|أهلا|هاي|مرحباً|مساء الخير|صباح الخير)/;
const v317Base = send;
send = async function (chatId, text, opts) {
  let t = String(text == null ? '' : text);
  try {
    const m = t.match(V317_LEAK);
    if (m) {
      const head = t.match(V317_GREET_HEAD);
      const fixed = head ? (head[1] + '، أقدر أساعدك إزاي؟') : 'معلش، مش فاهم قصدك بالظبط. قولي إيه اللي محتاجه وأنا أساعدك.';
      console.log('[v317] leak blocked (' + m[1] + ') chat=' + chatId + ' | was: ' + t.slice(0, 80));
      t = fixed;
    }
  } catch (e) { console.log('[v317] leak filter failed: ' + String((e && e.message) || e)); }
  return v317Base(chatId, t, opts);
};
console.log('[v317] leak filter armed');
