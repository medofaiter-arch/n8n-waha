#!/usr/bin/env python3
# v447: حارس وقت البناء — أي مسار إرسال جديد لـWAHA لازم يتسجل هنا ويتعدى على البوابة
import io, re, sys

F = '/srv/app/server.js'
src = io.open(F, encoding='utf-8').read()

ALLOWED = {
    'sendText', 'sendFile', 'sendDocument', 'sendSticker', 'sendVoice',
    'reaction', 'sendReaction', 'startTyping',
}
# كل نداء WAHA من نوع إرسال/تفاعل، بأي صيغة اقتباس أو بناء نص
pat = re.compile(r"/api/(?:send[A-Za-z]+|reaction|startTyping)\b")
found = sorted(set(m.group(0).split('/')[-1] for m in pat.finditer(src)))

bad = [f for f in found if f not in ALLOWED]
if bad:
    print('[gates] FAIL: مسار إرسال مش مسجل: ' + ', '.join(bad))
    print('[gates] سجّله في ALLOWED هنا، وتأكد إنه بيعدي على outboundAllowed، وبعدين ابني تاني')
    sys.exit(1)

if src.count('outboundAllowed(') < 2:
    print('[gates] FAIL: outboundAllowed مش مستخدمة كفاية — البوابة مش متسلحة')
    sys.exit(1)

print('[gates] ok — %d endpoint مسجل: %s' % (len(found), ', '.join(found)))
