// ===== v327: تفعيل الخدمة بعد ٨ دقايق سكوت، أو فورًا بكلمة استعجال =====
console.log('[app] build: v327-service-timer');
const v327Build = 'v327-service-timer';
const V327_URG = /(حالا|حالًا|دلوقتي|دلوقت|بسرعة|على طول|فورا|فورًا|الان|الآن|بلمح البصر)/;
const v327Base = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    if (V326_OWN.has(c) && t) {
      try { await setSetting('service_last_msg_at', new Date().toISOString()); } catch (e) {}
      if (V326_ON.test(t) && !V327_URG.test(t)) {
        const at = new Date(Date.now() + 8 * 60 * 1000).toISOString();
        await setSetting('service_pending_at', at);
        await audit(c, raw, 'service_pending', 'v327 activation scheduled for ' + at);
        console.log('[v327] activation scheduled at ' + at);
        await send(c, 'تمام، هستنى ٨ دقايق من آخر رسالة منك وبعدها أفتح الخدمة. لو عايزها فورًا قول «فعّل الخدمة حالا».', { fast: true });
        return;
      }
      if (V326_OFF.test(t)) {
        try { await setSetting('service_pending_at', ''); } catch (e) {}
      }
    }
  } catch (e) { console.log('[v327] wrap failed: ' + String((e && e.message) || e)); }
  return v327Base(p);
};
setInterval(async () => {
  try {
    const pend = String(await getSetting('service_pending_at', ''));
    if (!pend) return;
    const when = Date.parse(pend);
    if (!when || Date.now() < when) return;
    const last = Date.parse(String(await getSetting('service_last_msg_at', '') || '0'));
    if (last && Date.now() - last < 8 * 60 * 1000) return;
    await setSetting('service_on', '1');
    await setSetting('service_pending_at', '');
    await audit('system', 'service auto-on', 'service_on', 'v327 scheduled activation fired');
    console.log('[v327] scheduled activation fired');
  } catch (e) { console.log('[v327] sweeper failed: ' + String((e && e.message) || e)); }
}, 60000);
console.log('[v327] 8-minute activation timer armed');
