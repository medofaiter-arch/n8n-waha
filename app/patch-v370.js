
// ===== v370: شات محمد نفسه مفتوح دايمًا =====
console.log('[app] build: v370-ownerchat-on');
try {
  const v370On = isChatOn;
  isChatOn = async function (chatId) {
    const c = String(chatId || '');
    try { if (OWN_IDS.has(c)) return true; } catch (e) {}
    return v370On(chatId);
  };
  console.log('[v370] owner chat always on');
} catch (e) { console.log('[v370] wrap failed: ' + String((e && e.message) || e)); }
