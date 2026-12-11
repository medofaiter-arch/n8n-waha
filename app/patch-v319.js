// ===== v319: قائمة السماح المطلقة — صفر إرسال لأي رقم غير أرقام محمد =====
console.log('[app] build: v319-allowlist');
const v319Build = 'v319-allowlist';
const V319_ALLOW = new Set(['201030703861@c.us', '262921271693459@lid']);
const V319_TESTCHAT = '125782546477138@lid';
const v319Base = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  if (!V319_ALLOW.has(c) && c !== V319_TESTCHAT) {
    const stamp = new Date().toISOString();
    console.log('[v319] blocked_not_allowed chat=' + c + ' at=' + stamp + ' | ' + String(text || '').slice(0, 40));
    try { await audit(c, text, 'blocked_not_allowed', 'v319 not in allowlist at ' + stamp); } catch (e) {}
    return false;
  }
  return v319Base(chatId, text, opts);
};
console.log('[v319] allowlist armed: only owner ids can be sent to');
