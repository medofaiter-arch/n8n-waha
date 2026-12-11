// ===== v341: استبدال السطر الجاف على مخرج الموديل نفسه =====
console.log('[app] build: v341-nocanned');
const v341AskBase = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  const out = await v341AskBase(chatId, text, mode, extra, modelName);
  try {
    let t = String(out == null ? '' : out);
    if (t.indexOf('معلش، خليني أساعدك') === 0 || t.trim() === 'معلش، خليني أساعدك في حاجة تانية — عايز إيه؟') {
      const q = String(text || '');
      const greet = q && V335_GREET.test(norm(q));
      const alt = greet ? V335_GREET_REPLY : 'معاك يا غالي، قولي إيه اللي محتاجه وأنا أساعدك. 🙂';
      console.log('[v341] canned model line replaced (greet=' + !!greet + ')');
      return alt;
    }
  } catch (e) { console.log('[v341] canned check failed: ' + String((e && e.message) || e)); }
  return out;
};
console.log('[v341] canned line guard armed');
