// ===== v335: تحية طبيعية + إلغاء الردود القديمة =====
console.log('[app] build: v335-greetstale');
const v335LastUser = new Map();
const v335GenStart = new Map();
const v335HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const t = String((p && (p.body || p.text)) || '');
    if (c && t) v335LastUser.set(c, { t: t, at: Date.now() });
  } catch (e) {}
  return v335HBase(p);
};
const v335AskBase = askGemini;
askGemini = async function (chatId, text, mode, extra, modelName) {
  try { v335GenStart.set(String(chatId), Date.now()); } catch (e) {}
  return v335AskBase(chatId, text, mode, extra, modelName);
};
const V335_GREET = /^(ازيك|إزيك|ازيكي|إزيكي|سلام عليكم|السلام عليكم|صباح الخير|صباح الفل|مساء الخير|مساء الفل|هاي|هلا|hello|hi|أهلا|اهلا|أهلاً)(\s|$|،|!)/;
const V335_GREET_REPLY = 'أهلاً بيك، أنا ليث. أخبارك إيه؟ 🙂';
const v335SendBase = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let t = String(text == null ? '' : text);
  try {
    const st = v335GenStart.get(c);
    if (st) {
      v335GenStart.delete(c);
      if (Date.now() - st > 30000) {
        console.log('[v335] stale reply dropped for ' + c + ' after ' + (Date.now() - st) + 'ms');
        await audit(c, t.slice(0, 120), 'stale_reply', 'v335 dropped after ' + Math.round((Date.now() - st) / 1000) + 's');
        return false;
      }
    }
  } catch (e) {}
  try {
    if (V309_LEAK.test(t)) {
      const parts = t.split(/(?<=[.!؟\n])\s+/).filter((s) => s && !V309_LEAK.test(s));
      let joined = parts.join(' ').trim();
      if (joined.length < 12) {
        const q = String((v335LastUser.get(c) || {}).t || '');
        joined = V335_GREET.test(norm(q)) ? V335_GREET_REPLY : V309_ID;
      }
      console.log('[v335] leak sentence stripped (kept ' + joined.length + ' chars)');
      t = joined;
    }
  } catch (e) {}
  return v335SendBase(chatId, t, opts);
};
console.log('[v335] greeting-safe leak filter + stale reply drop armed');
