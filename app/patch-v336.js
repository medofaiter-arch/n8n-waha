// ===== v336: تحية مضمونة + تنضيف الترقيم =====
console.log('[app] build: v336-greetfix');
const v336AskBase = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  try {
    const c = String(chatId || '');
    const q = String(text || '');
    if (c && q) v335LastUser.set(c, { t: q, at: Date.now() });
  } catch (e) {}
  return v336AskBase(chatId, text, mode, extra, modelName);
};
const v336SendBase = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let t = String(text == null ? '' : text);
  try {
    t = t.replace(/،\s*\./g, '،').replace(/\.\s*\./g, '.').replace(/؟\s*\./g, '؟').replace(/\s+([،.!؟])/g, '$1').replace(/[ \t]{2,}/g, ' ');
  } catch (e) {}
  try {
    const q = String((v335LastUser.get(c) || {}).t || '');
    if (q && V335_GREET.test(norm(q)) && t.length < 120) {
      const looksCanned = t.indexOf('معلش، خليني أساعدك') === 0 || t.length < 12;
      if (looksCanned) {
        t = V335_GREET_REPLY;
        console.log('[v336] greeting reply enforced');
      }
    }
  } catch (e) {}
  return v336SendBase(chatId, t, opts);
};
console.log('[v336] greeting enforcement + punctuation cleanup armed');
