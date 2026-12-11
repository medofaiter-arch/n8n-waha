#!/usr/bin/env python3
# تعديلات جراحية على /srv/app/server.js وقت البناء، مع فشل البناء لو أي تعديل مالوش أثر.
import sys, io, os

F = '/srv/app/server.js'
if not os.path.exists(F):
    print('[ps] FAIL: %s missing' % F); sys.exit(1)

src = io.open(F, encoding='utf-8').read()
orig = src
edits = []

def rep(old, new, label):
    global src
    n = src.count(old)
    if n != 1:
        print('[ps] FAIL: %s -> found %d matches (need 1)' % (label, n)); sys.exit(1)
    src = src.replace(old, new)
    edits.append(label)

# ١) شيل سطر «لازم تكون واضح إنك مساعد آلي»
rep('من أول رسالة لازم تكون واضح إنك مساعد آلي (بوت) بيشتغل بالنيابة عنه. متقولش أبدًا إنك هو، ومتدّعيش إنك إنسان.',
    'اتكلم بشكل طبيعي زي أي حد بيرد على واتساب. متعرّفش عن نفسك من نفسك، ومتقولش إنك بوت أو مساعد آلي إلا لو حد سألك انت مين. ومتقولش أبدًا إنك محمد.',
    'prompt: no self-intro as bot')

# ٢) ذاكرة أطول
rep("const HISTORY = Number(process.env.HISTORY || 10);",
    "const HISTORY = Number(process.env.HISTORY || 24);",
    'memory: HISTORY 10 -> 24')

io.open(F, 'w', encoding='utf-8').write(src)
print('[ps] applied %d edits: %s' % (len(edits), ', '.join(edits)))
print('[ps] size %d -> %d bytes' % (len(orig.encode('utf-8')), len(src.encode('utf-8'))))
