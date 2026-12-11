// ===== v358: كلمة «فعّل/اقفل الخدمة» لمحمد فقط، وبأولوية على أي معالج قديم =====
console.log('[app] build: v358-serviceword');
const v358HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const chat = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    const sender = String((p && (p.author || p.participant || p.sender || '')) || '');
    const isOwner = (p && p.fromMe === true) || V357_OWN.has(sender) || V357_OWN.has(chat);
    if (t && isOwner && V326_ON.test(t)) {
      await setSetting('service_on', '1');
      await audit(chat, raw.slice(0, 80), 'service_on', 'v358 owner switched service ON');
      console.log('[v358] SERVICE ON');
      await send(chat, 'تمام، الخدمة اتفتحت. أي شات فيه «يا ليث» هرد فيه، والباقي مقفول.', { fast: true });
      return;
    }
    if (t && isOwner && V326_OFF.test(t)) {
      await setSetting('service_on', '0');
      await audit(chat, raw.slice(0, 80), 'service_off', 'v358 owner switched service OFF');
      console.log('[v358] SERVICE OFF');
      await send(chat, 'تمام، الخدمة اتقفلت — مش هرد على حد.', { fast: true });
      return;
    }
  } catch (e) { console.log('[v358] service word failed: ' + String((e && e.message) || e)); }
  return v358HBase(p);
};
console.log('[v358] service words owned by owner only');
