#!/bin/sh
# يشيل بلوكات v311–v314 المكسورة من tail وقت البناء، ويفشل البناء لو النتيجة مش سليمة.
set -eu
F=/srv/app/server.tail.js
MARK='===== v311'

[ -f "$F" ] || { echo "[fix] FAIL: $F missing"; exit 1; }

if grep -q "$MARK" "$F"; then
  L=$(grep -n "$MARK" "$F" | head -1 | cut -d: -f1)
  echo "[fix] cutting broken blocks from line $L"
  head -n $((L - 1)) "$F" > "$F.fixed"
  awk 'BEGIN{n=0} {lines[NR]=$0} END{last=NR; while(last>0 && lines[last] ~ /^[[:space:]]*$/) last--; for(i=1;i<=last;i++) print lines[i]}' "$F.fixed" > "$F.trim"
  mv "$F.trim" "$F"
  rm -f "$F.fixed"
else
  echo "[fix] no broken marker found, nothing to cut"
fi

if grep -q 'removeAllListeners' "$F"; then
  echo "[fix] FAIL: removeAllListeners still present"
  exit 1
fi
if ! tail -n 3 "$F" | grep -q 'v310'; then
  echo "[fix] FAIL: tail does not end with the v310 marker"
  tail -n 3 "$F"
  exit 1
fi
S=$(wc -c < "$F")
echo "[fix] final tail size $S bytes"
if [ "$S" -lt 500000 ]; then
  echo "[fix] FAIL: tail too small ($S) - refusing to build"
  exit 1
fi
echo "[fix] OK: server.tail.js restored to v310"
