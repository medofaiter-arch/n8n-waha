#!/usr/bin/env python3
# v460: حارس وقت البناء
# 1) أي endpoint إرسال جديد لازم يتسجل
# 2) أي هاندلر /admin بينادي دالة إرسال لازم يكون مقفول أو بيعدي على بوابة أو بيبعت لشات محمد نفسه
# 3) بوابة الرد الفاضي لازم تكون موجودة
# 4) ممنوع أي شات بالحرف في OWN_IDS
import io, re, sys

F = '/srv/app/server.js'
src = io.open(F, encoding='utf-8').read()

ALLOWED_ENDPOINTS = {
    'sendText', 'sendFile', 'sendDocument', 'sendSticker', 'sendVoice',
    'reaction', 'sendReaction', 'startTyping',
}

SEND_CALLS = re.compile(r"(sendInChat\(|sendFileBytes\(|sendStickerById\(|voiceNote\(|reactTo\(|typingOn\(|makePdfAndSend\(|await send\(|/api/send|/api/reaction)")
GATES = re.compile(r"(outboundAllowed|OWN_IDS\.has|fileGate|gate_override|gate_denied|selfChatId\(\)|endpoint_closed)")

pat = re.compile(r"/api/(?:send[A-Za-z]+|reaction|startTyping)\b")
found = sorted(set(m.group(0).split('/')[-1] for m in pat.finditer(src)))
bad = [f for f in found if f not in ALLOWED_ENDPOINTS]
if bad:
    print('[gates] FAIL: مسار إرسال مش مسجل: ' + ', '.join(bad))
    print('[gates] سجّله في ALLOWED_ENDPOINTS وتأكد إنه بيعدي على outboundAllowed')
    sys.exit(1)

marks = [(m.start(), m.group(1)) for m in re.finditer(r"url\.pathname === '/admin/([a-z0-9\-/]+)'", src)]
ungated = []
for i, (pos, name) in enumerate(marks):
    end = marks[i + 1][0] if i + 1 < len(marks) else pos + 3000
    body = src[pos:end]
    if SEND_CALLS.search(body) and not GATES.search(body):
        ungated.append(name)
if ungated:
    print('[gates] FAIL: هاندلر أدمن بيبعت من غير بوابة: ' + ', '.join(sorted(set(ungated))))
    print('[gates] يا إما تقفله (endpoint_closed)، يا إما تقصره على شات محمد (OWN_IDS/selfChatId)، يا إما تعدّيه على outboundAllowed')
    sys.exit(1)

if src.count('outboundAllowed') < 2:
    print('[gates] FAIL: outboundAllowed مش مستخدمة — البوابة مش متسلحة')
    sys.exit(1)

if '[v460] empty_reply blocked' not in src:
    print('[gates] FAIL: بوابة الرد الفاضي مش موجودة — أي رد فاضي لازم يترفض قبل الإرسال ويسجل empty_reply')
    sys.exit(1)

literal_adds = re.findall(r"OWN_IDS\.add\(\s*['\"]", src)
if literal_adds:
    print('[gates] FAIL: فيه شات متضاف لـOWN_IDS بالحرف — مسموح بس OWN و OWN_LID')
    sys.exit(1)
adds = len(re.findall(r"OWN_IDS\.add\(", src))

print('[gates] ok — %d endpoint، %d هاندلر أدمن، %d إضافة OWN_IDS، بوابة الرد الفاضي موجودة' % (len(found), len(marks), adds))
