// ===== v332: الخدمة مقفولة افتراضيًا وبعد أي restart =====
console.log('[app] build: v332-servicedefault');
const V332_BOOT = new Date().toISOString();
(async () => {
  try {
    const st = String(await getSetting('service_on', '0'));
    const pend = String(await getSetting('service_pending_at', ''));
    if (pend) {
      await setSetting('service_pending_at', '');
      await audit('system', 'boot cleared pending', 'service_pending_cleared', 'v332 cleared at ' + V332_BOOT);
      console.log('[v332] stale pending activation cleared at boot');
    }
    if (st !== '1') { await setSetting('service_on', '0'); }
    console.log('[v332] boot service_on=' + st + ' pending=' + (pend ? 'cleared' : 'none'));
  } catch (e) { console.log('[v332] boot check failed: ' + String((e && e.message) || e)); }
})();
setInterval(async () => {
  try {
    const pend = String(await getSetting('service_pending_at', ''));
    if (!pend) return;
    if (Date.parse(pend) < Date.parse(V332_BOOT)) {
      await setSetting('service_pending_at', '');
      console.log('[v332] dropped pending from before this boot');
    }
  } catch (e) {}
}, 60000);
try {
  server.prependListener('request', async (req, res) => {
    try {
      if (!req.url || req.url.indexOf('/admin/service-state') !== 0) return;
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/admin/service-state') return;
      const tok = String(process.env.ADMIN_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      if (tok && auth !== 'Bearer ' + tok) { res.writeHead(404); return res.end('not found'); }
      const out = {
        service_on: String(await getSetting('service_on', '0')),
        service_pending_at: String(await getSetting('service_pending_at', '')),
        service_last_msg_at: String(await getSetting('service_last_msg_at', '')),
        boot_at: V332_BOOT,
      };
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    } catch (e) {
      try { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: String((e && e.message) || e) })); } catch (x) {}
    }
  });
  console.log('[v332] /admin/service-state armed');
} catch (e) { console.log('[v332] endpoint failed: ' + String((e && e.message) || e)); }
