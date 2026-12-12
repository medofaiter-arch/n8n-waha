// ===== v361: توكن إدارة بديل (ADMIN_TOKEN_NEW) =====
console.log('[app] build: v361-admintoken2');
try {
  const v361New = String(process.env.ADMIN_TOKEN_NEW || '');
  if (v361New) {
    server.prependListener('request', (req) => {
      try {
        const auth = String(req.headers.authorization || '');
        if (auth === 'Bearer ' + v361New) {
          req.headers.authorization = 'Bearer ' + String(process.env.ADMIN_TOKEN || '');
        }
      } catch (e) {}
    });
    console.log('[v361] admin token override armed');
  } else {
    console.log('[v361] no ADMIN_TOKEN_NEW set');
  }
} catch (e) { console.log('[v361] failed: ' + String((e && e.message) || e)); }
