#!/bin/sh
# v372: (١) مهلة على نداء Gemini الأساسي، (٢) audit يفشل بصوت عالي بدل ما يبلع الخطأ
# كل تعديل بيتأكد إنه لقى مطابق واحد بالظبط، والبيلد بيفشل لو مالقاش.
set -u
python3 - <<'PY'
import io, sys
p = '/srv/app/server.js'
s = io.open(p, encoding='utf-8').read()
orig = s
edits = []

def rep(old, new, label):
    global s
    n = s.count(old)
    if n != 1:
        print('[v372] FAIL: %s -> found %d matches (need 1)' % (label, n)); sys.exit(1)
    s = s.replace(old, new)
    edits.append(label)

# ١) geminiCall: نداء بدون أي مهلة بيعلّق البحث كله لحد قطع v302 بعد ١١٠ ثانية
rep(
    "    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body });",
    "    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY }, body, signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined) });",
    'geminiCall: 30s timeout')

# ٢) audit كانت بتعمل .catch وتبلع أي فشل كتابة => ضياع الأثر بالكامل وقت عطل الداتابيز
rep(
    "reason ? String(reason).slice(0, 300) : null, BUILD]).catch((e) => console.log('[audit] write failed: ' + e.message));",
    "reason ? String(reason).slice(0, 300) : null, BUILD]).catch((e) => { console.log('[audit] write failed: ' + e.message); throw e; });",
    'audit: rethrow on write failure')

io.open(p, 'w', encoding='utf-8').write(s)
print('[v372] edits applied %d bytes (%d edits: %s)' % (len(s), len(edits), ', '.join(edits)))
PY
node --check /srv/app/server.js && echo '[v372] syntax ok'
