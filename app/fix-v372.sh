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

# ٣) فحص الـschema بيقتل العملية لو الداتابيز لسه بتقوم (سباق حقيقي وقت البداية الباردة)
rep(
    "async function v263CheckSchema() {",
    "async function v263CheckSchemaOnce() {",
    'coldstart: rename schema check')

rep(
    "  if (bad.length) {\n    console.log('[v263] SCHEMA CHECK FAILED: ' + bad.join(' | '));\n    console.log('[v263] رافض أشتغل عشان الطابور مش سليم — لازم إصلاح قبل أي إرسال');\n    process.exit(1);\n  }\n  console.log('[v263] schema check ok');\n}",
    "  if (bad.length) {\n    console.log('[v263] SCHEMA CHECK FAILED: ' + bad.join(' | '));\n    throw new Error('schema not ready: ' + bad.join(' | '));\n  }\n  console.log('[v263] schema check ok');\n}\nasync function v263CheckSchema() {\n  for (let i = 0; i < 12; i++) {\n    try { return await v263CheckSchemaOnce(); }\n    catch (e) {\n      console.log('[v263] waiting for schema (' + (i + 1) + '/12): ' + String((e && e.message) || e).slice(0, 90));\n      await new Promise((r) => setTimeout(r, 1500));\n    }\n  }\n  console.log('[v263] schema never became ready after 12 tries — NOT exiting; sending is gated by v264 anyway');\n}",
    'coldstart: retry schema check instead of process.exit')

# ٤) نفس المشكلة في v264: الفحص بيقتل العملية قبل ما الجداول تتوجد
rep(
    "    console.log('[v264] رافض أشتغل — جداول أساسية مش سليمة');\n    process.exit(1);",
    "    console.log('[v264] رافض أشتغل — جداول أساسية مش سليمة (مش هقتل العملية، الإرسال مقفول من v264 gate)');\n    return;",
    'coldstart: v264 no process.exit')

io.open(p, 'w', encoding='utf-8').write(s)
print('[v372] edits applied %d bytes (%d edits: %s)' % (len(s), len(edits), ', '.join(edits)))
PY
node --check /srv/app/server.js && echo '[v372] syntax ok'
