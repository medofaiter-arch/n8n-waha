// ===== v357: كلمات التشغيل من أرقام محمد بس =====
console.log('[app] build: v357-ownerwords');
const V357_OWN = new Set(['201030703861@c.us', '262921271693459@lid']);
const v357HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const chat = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    const sender = String((p && (p.author || p.participant || p.sender || '')) || '');
    const isOwner = (p && p.fromMe === true) || V357_OWN.has(sender) || V357_OWN.has(chat);
    const isWord = t && (V329_ON.test(t) || V329_OFF.test(t));
    if (isWord && !isOwner) {
      const key = 'activation_denied:' + chat;
      const done = String(await getSetting(key, '0'));
      if (done !== '1') {
        await setSetting(key, '1');
        await audit(chat, raw.slice(0, 80), 'activation_denied', 'v357 word from non-owner');
        console.log('[v357] activation word denied chat=' + chat);
      }
      return;
    }
  } catch (e) { console.log('[v357] owner check failed: ' + String((e && e.message) || e)); }
  return v357HBase(p);
};
console.log('[v357] activation words are owner-only');
