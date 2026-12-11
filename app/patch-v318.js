// ===== v318: وقف مسار التنبيهات على رقم محمد 201030703861@c.us =====
console.log('[app] build: v318-alertsoff');
const v318Build = 'v318-alertsoff';
const V318_ALERT_JID = '201030703861@c.us';
try {
  v284AlertOwner = async function (chatId, text, why) {
    console.log('[v318] owner alert suppressed (alerts off): ' + String(why || '').slice(0, 60) + ' chat=' + chatId);
  };
  console.log('[v318] v284AlertOwner disabled');
} catch (e) { console.log('[v318] alert override failed: ' + String((e && e.message) || e)); }
const v318Base = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  if (c === V318_ALERT_JID) {
    console.log('[v318] send to owner alert JID blocked: ' + String(text || '').slice(0, 70));
    try { await audit(c, text, 'blocked', 'v318 alerts off'); } catch (e) {}
    return false;
  }
  return v318Base(chatId, text, opts);
};
console.log('[v318] alerts path closed');
