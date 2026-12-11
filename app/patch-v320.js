// ===== v320: صف blocked_not_allowed صريح لأي شات بره القائمة =====
console.log('[app] build: v320-allowlog');
const v320Build = 'v320-allowlog';
const V320_ALLOW = new Set(['201030703861@c.us', '262921271693459@lid']);
const V320_TESTCHAT = '125782546477138@lid';
const v320AuditBase = audit;
audit = async function (chatId, text, kind, reason) {
  try {
    const c = String(chatId || '');
    const k = String(kind || '');
    if (!V320_ALLOW.has(c) && c !== V320_TESTCHAT && (k === 'no_reply' || k === 'blocked' || k === 'held_risk')) {
      console.log('[v320] blocked_not_allowed chat=' + c + ' was=' + k + ' why=' + String(reason || '').slice(0, 50));
      return v320AuditBase(chatId, text, 'blocked_not_allowed', 'v320 not in allowlist (was ' + k + ': ' + String(reason || 'none').slice(0, 60) + ')');
    }
  } catch (e) { console.log('[v320] audit wrap failed: ' + String((e && e.message) || e)); }
  return v320AuditBase(chatId, text, kind, reason);
};
console.log('[v320] allowlist refusals now logged as blocked_not_allowed');
