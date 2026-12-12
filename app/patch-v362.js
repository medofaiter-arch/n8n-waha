
// ===== v362: صف in لكل رسالة داخلة + تعطيل livePrice + شيل وقت الهدوء =====
console.log('[app] build: v362-inlog-noprice-noquiet');
try {
  livePrice = async function () { return null; };
  console.log('[v362] livePrice disabled');
} catch (e) { console.log('[v362] price disable failed: ' + String((e && e.message) || e)); }
try {
  v284InQuiet = function () { return false; };
  console.log('[v362] quiet hours removed');
} catch (e) { console.log('[v362] quiet disable failed: ' + String((e && e.message) || e)); }
const v362HBase = handleMessage;
handleMessage = async function (p) {
  try {
    const chat = String((p && (p.from || p.chatId)) || '');
    const raw = String((p && (p.body || p.text)) || '');
    let isEcho = false;
    try {
      const last = sentRecent.get(chat);
      isEcho = !!(last && last.text === raw && Date.now() - last.ts < 120000);
    } catch (e2) {}
    if (raw && !isEcho) {
      await audit(chat, raw.slice(0, 2000), 'in', 'v362 incoming');
    }
  } catch (e) { console.log('[v362] in-log failed: ' + String((e && e.message) || e)); }
  return v362HBase(p);
};
console.log('[v362] incoming log armed');
