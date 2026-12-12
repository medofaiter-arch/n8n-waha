// v442: استعلام مقروء من audit_log بالشات أو نص البحث (للتحقيق في الحوادث)
try {
  const v442Orig = server.listeners('request').slice();
  server.removeAllListeners('request');
  server.on('request', async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/admin/auditq') {
        const want = 'Bearer ' + ADMIN_TOKEN;
        const auth = String(req.headers.authorization || '');
        if (!ADMIN_TOKEN || auth !== want) { res.writeHead(404); return res.end('not found'); }
        const chat = String(u.searchParams.get('chat') || '').trim();
        const q = String(u.searchParams.get('q') || '').trim();
        const kind = String(u.searchParams.get('kind') || '').trim();
        const lim = Math.min(3000, Math.max(1, Number(u.searchParams.get('limit') || 500)));
        const params = [];
        let sql = 'select id, created_at, chat_id, kind, reason, text, build from audit_log where 1=1';
        if (chat) { params.push('%' + chat + '%'); sql += ' and chat_id ilike $' + params.length; }
        if (q) { params.push('%' + q + '%'); sql += ' and (text ilike $' + params.length + ' or reason ilike $' + params.length + ' or chat_id ilike $' + params.length + ')'; }
        if (kind) { params.push(kind); sql += ' and kind = $' + params.length; }
        params.push(lim);
        sql += ' order by id desc limit $' + params.length;
        const rows = (await pool.query(sql, params)).rows;
        console.log('[v442] auditq chat=' + chat + ' q=' + q + ' kind=' + kind + ' -> ' + rows.length);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ count: rows.length, rows }));
      }
    } catch (e) { console.log('[v442] auditq error: ' + String((e && e.message) || e)); }
    for (const fn of v442Orig) { try { await fn(req, res); } catch (e) {} return; }
  });
  console.log('[v442] auditq armed');
} catch (e) { console.log('[v442] skip ' + e.message); }
