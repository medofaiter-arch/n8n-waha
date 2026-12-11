// ===== v329: مفتاح تشغيل لكل شات بكلمتين (يا ليث / وقف يا ليث) =====
console.log('[app] build: v329-chatswitch');
const v329Build = 'v329-chatswitch';
const V329_OWN = new Set(['201030703861@c.us', '262921271693459@lid']);
const V329_ON = /(^|\s)(يا\s*)?ليث(\s|$|،|,|\.|!|؟|\?)/;
const V329_OFF = /وقف\s+(يا\s+)?ليث/;
const v329Base = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    if (!c || !t) return v329Base(p);
    if (V329_OWN.has(c)) return v329Base(p);
    const key = 'chat_active:' + c;
    if (V329_OFF.test(t)) {
      await setSetting(key, '0');
      await audit(c, raw, 'chat_stopped', 'v329 stop word');
      console.log('[v329] chat stopped: ' + c);
      return;
    }
    if (V329_ON.test(t)) {
      await setSetting(key, '1');
      await audit(c, raw, 'chat_started', 'v329 start word');
      console.log('[v329] chat started: ' + c);
      return v329Base(p);
    }
    let active = '0';
    try { active = String(await getSetting(key, '0')); } catch (e) {}
    if (active !== '1') {
      const lastKey = 'chat_inactive_logged:' + c;
      const last = Number(String(await getSetting(lastKey, '0')) || '0');
      if (!last || Date.now() - last > 6 * 60 * 60 * 1000) {
        await setSetting(lastKey, String(Date.now()));
        await audit(c, raw, 'chat_inactive', 'v329 chat not started yet');
        console.log('[v329] chat_inactive logged once: ' + c);
      }
      return;
    }
  } catch (e) { console.log('[v329] switch failed: ' + String((e && e.message) || e)); }
  return v329Base(p);
};
console.log('[v329] per-chat switch armed');
