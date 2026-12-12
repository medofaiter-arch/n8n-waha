#!/usr/bin/env python3
# v470: حارس وقت البناء
# 1) أي endpoint إرسال جديد لازم يتسجل
# 2) أي هاندلر /admin بينادي دالة إرسال لازم يكون مقفول أو بيعدي على بوابة أو بيبعت لشات محمد نفسه
# 3) بوابة الرد الفاضي + سلسلة الإعادة موجودة
# 4) تتبع search_ok + حارس بلوك المصادر من غير بحث موجودين
# 5) ممنوع أي شات بالحرف في OWN_IDS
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
    sys.exit(1)

if src.count('outboundAllowed') < 2:
    print('[gates] FAIL: outboundAllowed مش مستخدمة — البوابة مش متسلحة')
    sys.exit(1)

if '[v460] empty_reply blocked' not in src:
    print('[gates] FAIL: بوابة الرد الفاضي مش موجودة — أي رد فاضي لازم يترفض قبل الإرسال ويسجل empty_reply')
    sys.exit(1)

if '[v464] empty reply chain armed' not in src:
    print('[gates] FAIL: سلسلة الرد الفاضي (إعادة توليد ثم بديل مسجل) مش موجودة')
    sys.exit(1)

if '[v466] search_ok tracked per turn' not in src:
    print('[gates] FAIL: تتبع search_ok مش موجود — بلوك المصادر لازم يرتبط ببحث فعلي في نفس الدورة')
    sys.exit(1)

if 'src_block_dropped' not in src:
    print('[gates] FAIL: حارس بلوك المصادر (منع المصادر من غير بحث) مش موجود')
    sys.exit(1)

if '[v469] reply watchdog armed' not in src:
    print('[gates] FAIL: حارس التعليق مش موجود — أي تعليق في التوليد لازم يطلّع بديل مسجل')
    sys.exit(1)

literal_adds = re.findall(r"OWN_IDS\.add\(\s*['\"]", src)
if literal_adds:
    print('[gates] FAIL: فيه شات متضاف لـOWN_IDS بالحرف — مسموح بس OWN و OWN_LID')
    sys.exit(1)
adds = len(re.findall(r"OWN_IDS\.add\(", src))

print('[gates] ok — %d endpoint، %d هاندلر أدمن، %d إضافة OWN_IDS، كل حراس الرد موجودة' % (len(found), len(marks), adds))

# v475: بلوك المصادر ممنوع يقرا من بول عام، وأي إضافة لازم تكون من بحث الدورة نفسها
pool_bad = []
if re.search(r"String\(\(?typeof V385_SRC", src):
    pool_bad.append('V385_SRC')
if re.search(r"v392Hosts\.map\(", src):
    pool_bad.append('v392Hosts')
for m in re.finditer(r"v344Search\.get\('last'\)", src):
    a = src.rfind('\n', 0, m.start()) + 1
    b = src.find('\n', m.end())
    line = src[a:b if b > 0 else len(src)]
    if 'search_ok' not in line:
        pool_bad.append('v344Search slot')
if pool_bad:
    print('[gates] FAIL: قراءة من بول مصادر عام: ' + ', '.join(sorted(set(pool_bad))))
    sys.exit(1)
if '[v475]' not in src:
    print('[gates] FAIL: حارس المصادر v475 مش موجود')
    sys.exit(1)
if '[v476]' not in src:
    print('[gates] FAIL: بوابة الأسئلة الشخصية v476 مش موجودة')
    sys.exit(1)
print('[gates] ok: sources only from this turn search + personal gate')

# v507: موضوع البحث لازم ييجي من سؤال المستخدم الخام — أي قراءة لسياق تيرن سابق تفشّل البناء
import re as _re
_bad = [ln.strip()[:120] for ln in src.splitlines() if 'researchTopic(' in ln and _re.search(r'(ctxGet|lastTurn|prevTurn|followMerge|v349Raw|ctxSet)', ln)]
if _bad:
    print('[gates] FAIL: موضوع البحث بيتقرا من سياق تيرن سابق: ' + ' | '.join(_bad[:3]))
    sys.exit(1)
if '[v506] research topic from the raw ask only' not in src:
    print('[gates] FAIL: مسار التقرير مش مثبت على السؤال الخام')
    sys.exit(1)
print('[gates] ok: research topic from the raw ask only')

# v516: التحية مسار حتمي قبل أي تصنيف
if '[v516] deterministic greeting chat=' not in src:
    print('[gates] FAIL: بوابة التحية الحتمية مش موجودة')
    sys.exit(1)
print('[gates] ok: deterministic greeting gate present')


# v517: ممنوع مطابقة سؤال بنصه في مسارات التصنيف (regex literals only, char classes stripped)
import re as _re2
_qhits = []
for _m in _re2.finditer(r'/([^/\n]{6,240})/[gimsuy]*', src):
    _body = _re2.sub(r'\[[^\]]*\]', '', _m.group(1))
    for _q in _re2.finditer(r'[\u0621-\u064A]+(?:\s+[\u0621-\u064A]+){2,}\s*؟', _body):
        _qhits.append(_q.group(0)[:50])
if _qhits:
    print('[gates] FAIL: مطابقة سؤال بنصه في مسار تصنيف: ' + ' | '.join(_qhits[:3]))
    sys.exit(1)
print('[gates] ok: no literal question matching in classification')


# v523: أي فلتر بيرجّع نص فاضي = البناء يفشل · أي مسار بيبعت نص فاضي = البناء يفشل
if _re2.search(r"text:\s*''\s*,\s*changed:\s*true", src):
    print('[gates] FAIL: فلتر بيرجّع نص فاضي')
    sys.exit(1)
if 'filters never empty a reply' not in src:
    print('[gates] FAIL: حارس v522 (الفلتر مايفضّيش الرد) مش موجود')
    sys.exit(1)
if 'empty_reply_blocked' not in src:
    print('[gates] FAIL: حارس منع الإرسال الفاضي مش موجود')
    sys.exit(1)
if 'if (!t.trim() && !media)' not in src:
    print('[gates] FAIL: بوابة النص الفاضي قبل الإرسال مش موجودة')
    sys.exit(1)
print('[gates] ok: no filter empties a reply, empty sends blocked')

if 'final validation stage' not in src:
    print('[gates] FAIL: مرحلة التحقق النهائي v528 مش موجودة')
    sys.exit(1)
print('[gates] ok: final validation stage present')
