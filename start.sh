#!/bin/sh
set -u

# Render Secret File: all app + WAHA settings live here, never in the repo.
if [ -f /etc/secrets/app.env ]; then
  set -a
  . /etc/secrets/app.env
  set +a
  echo "[start] loaded /etc/secrets/app.env"
else
  echo "[start] WARNING: /etc/secrets/app.env not found"
fi

# WAHA keeps the WhatsApp session (Baileys creds + keys) on local disk by
# default, and Render wipes the filesystem on every deploy, restart and
# spin-down - which would cost a fresh QR scan each time. Point WAHA's session
# store at Postgres so the session survives all three.
if [ -z "${WHATSAPP_SESSIONS_POSTGRESQL_URL:-}" ] && [ -n "${DATABASE_URL:-}" ]; then
  export WHATSAPP_SESSIONS_POSTGRESQL_URL="$DATABASE_URL"
fi
if [ -n "${WHATSAPP_SESSIONS_POSTGRESQL_URL:-}" ]; then
  echo "[start] WAHA session storage: postgres $(printf '%s' "$WHATSAPP_SESSIONS_POSTGRESQL_URL" | sed -E 's#//[^@]*@#//***@#')"
else
  echo "[start] WAHA session storage: LOCAL FILES - session lost on every restart"
fi

export APP_PORT="${PORT:-10000}"
# Shared only by processes in this container. Rotates on startup and never logs.
WHATSAPP_HOOK_HMAC_KEY="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("hex"))')" || exit 1
[ -n "$WHATSAPP_HOOK_HMAC_KEY" ] || exit 1
export WHATSAPP_HOOK_HMAC_KEY
export WHATSAPP_HOOK_URL="http://127.0.0.1:$APP_PORT/webhook/waha"
echo "[start] node $(node -v 2>&1) | npm $(npm -v 2>&1)"
echo "[start] app owns Render's PORT ($APP_PORT); WAHA is pinned to internal port 3000"

# Memory report loop so the peak is visible in the log.
(
  while true; do
    total=$(awk '/VmRSS/ {s+=$2} END {printf "%.0f", s/1024}' /proc/[0-9]*/status 2>/dev/null)
    app=0; waha=0; py=0
    for d in /proc/[0-9]*; do
      r=$(awk '/VmRSS/ {print $2}' "$d/status" 2>/dev/null)
      [ -n "$r" ] || continue
      c=$(tr '\000' ' ' < "$d/cmdline" 2>/dev/null)
      case "$c" in
        *server.js*) app=$((app + r)) ;;
        *dist/main*) waha=$((waha + r)) ;;
        *pdf.py*) py=$((py + r)) ;;
      esac
    done
    app=$((app / 1024)); waha=$((waha / 1024)); py=$((py / 1024))
    echo "[rss] container RSS total ${total} MB | app ${app:-0} | waha ${waha:-0} | python ${py:-0}"
    sleep 30
  done
) &

# WAHA starts only after the app has bound its port, so the two never compete
# for 0.1 CPU and 512 MB during startup.
(
  export PORT=3000
  export WHATSAPP_API_PORT=3000
  export NODE_OPTIONS="--max-old-space-size=240"
  # v457: قفل الستور — WAHA كان بياخد 353MB وهو بيحمّل تاريخ الشاتات في الذاكرة
  export WHATSAPP_STORE_ENABLED="false"
  export WHATSAPP_STORE_FULLSYNC="false"
  echo "[start] waiting for the app to listen on 127.0.0.1:$APP_PORT"
  i=0
  while [ "$i" -lt 120 ]; do
    if node -e "const s=require('net').connect(Number(process.argv[1]),'127.0.0.1');s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));" "$APP_PORT"; then
      echo "[start] app is listening on $APP_PORT, starting WAHA"
      break
    fi
    i=$((i + 1))
    sleep 5
  done
  if [ "$i" -ge 120 ]; then
    echo "[start] app never bound port $APP_PORT - NOT starting WAHA"
    exit 0
  fi
  while true; do
    echo "[start] launching WAHA on :3000"
    /entrypoint.sh
    code=$?
    echo "[start] WAHA exited with code $code, restarting in 5s"
    sleep 5
  done
) &

export NODE_OPTIONS="--max-old-space-size=100"
echo "[start] launching app on port $APP_PORT"
( node /srv/app/server.js 2>&1; echo $? > /tmp/app.code ) | tee /tmp/app.log
code=$(cat /tmp/app.code 2>/dev/null || echo 1)
echo "[start] app exited with code $code"
echo "[start] ---- last 40 lines of app output ----"
tail -40 /tmp/app.log
exit "$code"
