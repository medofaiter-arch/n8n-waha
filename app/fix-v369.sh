#!/bin/sh
# v369: bootSweep كل دقيقة بدل مرة واحدة عند البوت
set -u
python3 - <<'PY'
import io, sys
p = '/srv/app/server.js'
s = io.open(p, encoding='utf-8').read()
old = "    setTimeout(() => { bootSweep(); }, 4000);\n"
new = ("    setTimeout(() => { bootSweep(); }, 4000);\n"
       "    setInterval(() => { try { BOOT_SWEEP_DONE = false; bootSweep(); } catch (e) { console.log('[v369] sweep tick failed: ' + String((e && e.message) || e)); } }, 60000);\n")
n = s.count(old)
if n != 1:
    print('[v369] FAILED count %d' % n); sys.exit(1)
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)
print('[v369] sweep timer armed %d bytes' % len(s))
PY
node --check /srv/app/server.js && echo '[v369] syntax ok'
