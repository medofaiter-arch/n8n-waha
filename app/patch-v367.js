// ===== v367: صف blocked_external مع كل صف sim =====
console.log('[app] build: v367-blockedlog');
try {
  const v367A = audit;
  audit = async function (chatId, text, kind, reason) {
    const out = await v367A(chatId, text, kind, reason);
    try {
      if (kind === 'sim') {
        await v367A(chatId, String(text == null ? '' : text).slice(0, 300), 'blocked_external', 'sim reply not sent: external chat ' + String(chatId));
      }
    } catch (e) { console.log('[v367] blocked log failed: ' + String((e && e.message) || e)); }
    return out;
  };
  console.log('[v367] blocked_external rows armed');
} catch (e) { console.log('[v367] wrap failed: ' + String((e && e.message) || e)); }
