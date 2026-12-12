#!/bin/sh
# v368: bootSweep يشوف صفوف in كمان + ميردش على القديم ويسجله dropped_stale
set -u
python3 - <<'PY'
import io, sys
p = '/srv/app/server.js'
s = io.open(p, encoding='utf-8').read()

old_kind = "where a.kind='inbound' and a.created_at > now() - interval '30 minutes'"
new_kind = "where a.kind in ('inbound','in') and a.created_at > now() - interval '10 minutes'"
if s.count(old_kind) != 1:
    print('[v368] FAILED kind edit count=%d' % s.count(old_kind)); sys.exit(1)
s = s.replace(old_kind, new_kind)

old_rows = "    const rows = r.rows || [];\n"
new_rows = """    const rows = r.rows || [];
    try {
      const stq = await pool.query("select a.id, a.chat_id, a.text from audit_log a where a.kind in ('inbound','in') and a.created_at <= now() - interval '10 minutes' and a.created_at > now() - interval '2 hours' and not exists (select 1 from audit_log b where b.chat_id=a.chat_id and b.id > a.id and b.kind in ('sent','sim','blocked','failed','dropped_stale')) order by a.id asc limit 20");
      for (const sr of (stq.rows || [])) {
        await audit(String(sr.chat_id), String(sr.text || '').slice(0, 120), 'dropped_stale', 'older than 10 min, not answered').catch(() => {});
      }
      if ((stq.rows || []).length) console.log('[v368] stale marked: ' + stq.rows.length);
    } catch (e) { console.log('[v368] stale mark failed: ' + String((e && e.message) || e)); }
"""
if s.count(old_rows) != 1:
    print('[v368] FAILED rows edit count=%d' % s.count(old_rows)); sys.exit(1)
s = s.replace(old_rows, new_rows)
io.open(p, 'w', encoding='utf-8').write(s)
print('[v368] edits applied %d bytes' % len(s))
PY
node --check /srv/app/server.js && echo '[v368] syntax ok'
