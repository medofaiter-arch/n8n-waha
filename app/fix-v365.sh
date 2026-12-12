#!/bin/sh
# v365: مصادر أكتر في إجابة البحث (٨ بدل ٥)
set -u
python3 - <<'PY'
import io, sys
p = '/srv/app/server.js'
s = io.open(p, encoding='utf-8').read()
edits = [
    ("if (merged.length < 3 && queries[1])", "if (merged.length < 8 && queries[1])"),
    ("out2.length >= 5", "out2.length >= 8"),
    ("eg2.slice(0, 3).concat(other2.slice(0, 2))", "eg2.slice(0, 5).concat(other2.slice(0, 3))"),
    ("out2.length ? out2 : srcs.slice(0, 5)", "out2.length ? out2 : srcs.slice(0, 8)"),
]
for old, new in edits:
    n = s.count(old)
    if n != 1:
        print('[v365] FAILED match count %d for: %s' % (n, old[:60]))
        sys.exit(1)
    s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)
print('[v365] 4 edits applied, %d bytes' % len(s))
PY
node --check /srv/app/server.js && echo '[v365] syntax ok'
