#!/bin/sh
# v366: استعلامات أوسع لكل سؤال سعر + دمج لحد ٨ مصادر
set -u
python3 - <<'PY'
import io, sys
p = '/srv/app/server.js'
s = io.open(p, encoding='utf-8').read()
old1 = "[subject + ' \u0633\u0639\u0631 \u0641\u064a \u0645\u0635\u0631 ' + thisYear, subjectForeign + ' price in USD ' + thisYear]"
new1 = ("[subject + ' \u0633\u0639\u0631 \u0641\u064a \u0645\u0635\u0631 ' + thisYear, "
        "subjectForeign + ' price in Egypt ' + thisYear, "
        "subjectForeign + ' price ' + thisYear, "
        "subjectForeign + ' review ' + thisYear, "
        "subjectForeign + ' site:amazon.eg', "
        "subjectForeign + ' site:jumia.com.eg', "
        "subjectForeign + ' site:noon.com', "
        "subject + ' \u0623\u0641\u0636\u0644 ' + thisYear]")
old2 = "if (merged.length < 8 && queries[1]) {"
new2 = ("for (const extraQ of queries.slice(1)) { if (merged.length >= 8) break; "
        "const secondQ = await runOne(extraQ); "
        "for (const s of ((secondQ && secondQ.sources) || [])) { const u = String(s.url || ''); "
        "if (!u || seenU.has(u)) continue; seenU.add(u); merged.push(s); } "
        "console.log('[v366] extra query done merged=' + merged.length); } "
        "if (false) {")
for old, new in ((old1, new1), (old2, new2)):
    n = s.count(old)
    if n != 1:
        print('[v366] FAILED count %d for %s' % (n, old[:50]))
        sys.exit(1)
    s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)
print('[v366] 2 edits applied %d bytes' % len(s))
PY
node --check /srv/app/server.js && echo '[v366] syntax ok'
