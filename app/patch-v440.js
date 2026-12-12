// v440: بوابة واحدة للإرسال — أي ملف خارجي بيتقفل بنفس شرط النص، وممنوع تكرار نفس الملف
try {
  var v440Recent = new Map();
  var v440Hash = function (buf) {
    try { return require('crypto').createHash('sha1').update(buf).digest('hex'); } catch (e) { return 'nohash'; }
  };
  var v440Base = sendFileBytes;
  sendFileBytes = async function (chatId, buf, filename, mimetype, caption) {
    var c = String(chatId || '');
    var own = false;
    try { own = OWN_IDS.has(c); } catch (e) { own = false; }
    var ext = '0';
    try { ext = await getSetting('external_send', '0'); } catch (e) { ext = '0'; }
    if (!own && ext !== '1') {
      console.log('[v440] EXTERNAL FILE BLOCKED chat=' + c + ' | ' + String(filename || '').slice(0, 60));
      try { await audit(c, String(filename || 'file').slice(0, 120), 'blocked', 'v440 external_send off (file)'); } catch (e) {}
      try { await recordOutbox(c, String(filename || 'file'), true, 'v440 external file blocked'); } catch (e) {}
      return { ok: false, reason: 'external_blocked' };
    }
    var key = c + '|' + v440Hash(buf);
    var now = Date.now();
    var prev = v440Recent.get(key) || 0;
    if (now - prev < 10 * 60 * 1000) {
      console.log('[v440] duplicate file blocked chat=' + c + ' | ' + String(filename || '').slice(0, 60) + ' | ' + Math.round((now - prev) / 1000) + 's ago');
      try { await audit(c, String(filename || 'file').slice(0, 120), 'blocked', 'v440 duplicate file within 10 min'); } catch (e) {}
      return { ok: false, reason: 'duplicate_file' };
    }
    var out = await v440Base(chatId, buf, filename, mimetype, caption);
    if (out && out.ok) { v440Recent.set(key, now); if (v440Recent.size > 200) { v440Recent.clear(); v440Recent.set(key, now); } }
    return out;
  };
  console.log('[v440] single gate for files armed');
} catch (e) { console.log('[v440] skip ' + e.message); }
