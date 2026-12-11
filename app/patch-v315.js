// ===== v315: بوابة الإرسال الخارجي + صف sim لكل منع =====
console.log('[app] build: v315-externaloff');
const v315Build = 'v315-externaloff';
const v315Base = send;
send = async function (chatId, text, opts) {
  const c = String(chatId || '');
  let own = false;
  try { own = OWN_IDS.has(c); } catch (e) {}
  let ext = '0';
  try { ext = await getSetting('external_send', '0'); } catch (e) {}
  if (!own && ext !== '1') {
    console.log('[v315] EXTERNAL SEND BLOCKED chat=' + c + ' | ' + String(text || '').slice(0, 90));
    try { await audit(c, text, 'blocked', 'v315 external_send off'); } catch (e) {}
    try { await recordOutbox(c, text, true, 'v315 external_send off'); } catch (e) {}
    return false;
  }
  if (c === '125782546477138@lid') {
    console.log('[v315] test chat sim row: ' + String(text || '').slice(0, 80));
    try { await audit(c, text, 'sim', 'v315 test chat sim only'); } catch (e) {}
    return false;
  }
  return v315Base(chatId, text, opts);
};
console.log('[v315] external send blocked unless setting external_send=1');
