// ===== v326: مفتاح الخدمة (فعّل/اقفل) — مقفول افتراضيًا، ومحفوظ في الداتابيز =====
console.log('[app] build: v326-service-switch');
const v326Build = 'v326-service-switch';
const V326_OWN = new Set(['201030703861@c.us', '262921271693459@lid']);
const V326_TEST = '125782546477138@lid';
const V326_ON = /(فعّل الخدمة|فعل الخدمة|شغّل الخدمة|شغل الخدمة|افتح الخدمة)/;
const V326_OFF = /(اقفل الخدمة|قفل الخدمة|أقفل الخدمة|وقف الخدمة|اغلق الخدمة|أغلق الخدمة)/;
const v326SendBase = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let on = '0';
  try { on = String(await getSetting('service_on', '0')); } catch (e) {}
  if (on !== '1') {
    if (V326_OWN.has(c) || c === V326_TEST) return v326SendBase(chatId, text, opts);
    console.log('[v326] service_off blocked chat=' + c);
    try { await audit(c, text, 'service_off', 'v326 service off at ' + new Date().toISOString()); } catch (e) {}
    return false;
  }
  try { if (!V319_ALLOW.has(c) && c !== V326_TEST) V319_ALLOW.add(c); } catch (e) {}
  return v326SendBase(chatId, text, opts);
};
const v326HandleBase = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    if (V326_OWN.has(c) && t) {
      if (V326_ON.test(t)) {
        await setSetting('service_on', '1');
        await audit(c, raw, 'service_on', 'v326 owner switched service ON');
        console.log('[v326] SERVICE ON by owner');
        await send(c, 'تمام، الخدمة اتفتحت — هرد على أي حد من دلوقتي.', { fast: true });
        return;
      }
      if (V326_OFF.test(t)) {
        await setSetting('service_on', '0');
        await audit(c, raw, 'service_off', 'v326 owner switched service OFF');
        console.log('[v326] SERVICE OFF by owner');
        await send(c, 'تمام، الخدمة اتقفلت — مش هرد على حد لحد ما تقولي فعّل الخدمة.', { fast: true });
        return;
      }
    }
  } catch (e) { console.log('[v326] command failed: ' + String((e && e.message) || e)); }
  return v326HandleBase(p);
};
console.log('[v326] service switch armed (default OFF)');
