// ===== v330: صف لكل رسالة مقفولة + استثناء القنوات =====
console.log('[app] build: v330-chatswitch2');
const v330Base = v329Base;
const V330_SKIP = /@newsletter$|@broadcast$/;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    const t = norm(raw);
    if (!c || !t) return v330Base(p);
    if (V330_SKIP.test(c)) return;
    if (V329_OWN.has(c)) return v330Base(p);
    const key = 'chat_active:' + c;
    if (V329_OFF.test(t)) {
      await setSetting(key, '0');
      await audit(c, raw.slice(0, 120), 'chat_stopped', 'stop word');
      console.log('[v330] chat stopped: ' + c);
      return;
    }
    if (V329_ON.test(t)) {
      await setSetting(key, '1');
      await audit(c, raw.slice(0, 120), 'chat_started', 'start word');
      console.log('[v330] chat started: ' + c);
      return v330Base(p);
    }
    let active = '0';
    try { active = String(await getSetting(key, '0')); } catch (e) {}
    if (active !== '1') {
      await audit(c, raw.slice(0, 120), 'chat_inactive', 'chat off');
      return;
    }
  } catch (e) { console.log('[v330] switch failed: ' + String((e && e.message) || e)); }
  return v330Base(p);
};
console.log('[v330] per-chat switch v2 armed (row per message, channels skipped)');
