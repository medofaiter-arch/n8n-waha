#!/usr/bin/env python3
# v453: حارس وقت البناء — أي مسار إرسال جديد لـWAHA، وأي هاندلر أدمن بينادي دالة إرسال
# من غير بوابة، وأي زيادة في OWN_IDS، بتفشل البناء.
import io, re, sys

F = '/srv/app/server.js'
src = io.open(F, encoding='utf-8').read()

ALLOWED_ENDPOINTS = {
    'sendText', 'sendFile', 'sendDocument', 'sendSticker', 'sendVoice',
    'reaction', 'sendReaction', 'startTyping',
}

# أي نداء لدالة إرسال، في أي مكان (مش الـURL بس)
SEND_CALLS = re.compile(r"(sendInChat\(|sendFileBytes\(|sendStickerById\(|voiceNote\(|reactTo\(|typingOn\(|makePdfAndSend\(|await send\(|/api/send|/api/reaction)")

# علامات إن الهاندلر مقفول: بوابة، أو قصر على شات محمد نفسه، أو مقفول خالص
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

literal_adds = re.findall(r"OWN_IDS\.add\(\s*['\"]", src)
if literal_adds:
    print('[gates] FAIL: فيه شات متضاف لـOWN_IDS بالحرف — مسموح بس OWN و OWN_LID')
    sys.exit(1)
adds = len(re.findall(r"OWN_IDS\.add\(", src))

print('[gates] ok — %d endpoint، %d هاندلر أدمن، %d إضافة OWN_IDS' % (len(found), len(marks), adds))
