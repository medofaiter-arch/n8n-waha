// ===== v343: تقنيع كل الأسرار في اللوجات =====
(function () {
  const KEYS = ['WAHA_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'OPENROUTER_API_KEY', 'SERPER_API_KEY', 'TAVILY_API_KEY', 'ADMIN_TOKEN', 'DB_POSTGRESDB_PASSWORD', 'GOOGLE_CLIENT_SECRET', 'PANEL_EMAIL', 'DATABASE_URL'];
  const secrets = [];
  for (const k of KEYS) {
    const v = String(process.env[k] || '');
    if (v && v.length >= 6) secrets.push(v);
  }
  const pat = /([A-Za-z0-9_\-]{24,})/g;
  function redact(s) {
    let out = String(s);
    for (const v of secrets) { if (out.indexOf(v) >= 0) out = out.split(v).join('***'); }
    try {
      out = out.replace(/\b(Bearer|apikey|x-api-key|X-API-KEY|Authorization|api_key|apiKey|password|token|secret)(["']?\s*[:=]\s*["']?)([A-Za-z0-9_\-\.]{8,})/gi, '$1$2***');
    } catch (e) {}
    return out;
  }
  function wrap(fn) {
    return function () {
      try {
        const args = Array.prototype.slice.call(arguments).map(function (a) {
          if (typeof a === 'string') return redact(a);
          if (a instanceof Error) return redact(a.stack || a.message || String(a));
          if (a && typeof a === 'object') { try { return redact(JSON.stringify(a)); } catch (e) { return '[obj]'; } }
          return a;
        });
        return fn.apply(console, args);
      } catch (e) { return fn.apply(console, arguments); }
    };
  }
  for (const m of ['log', 'warn', 'error', 'info', 'debug']) { try { console[m] = wrap(console[m]); } catch (e) {} }
  console.log('[app] build: v343-logredact');
  console.log('[v343] log redaction armed with ' + secrets.length + ' secrets');
})();
