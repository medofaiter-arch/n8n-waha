#!/bin/sh
set -u

export N8N_PORT="${PORT:-10000}"
echo "[start] n8n will own Render's PORT ($N8N_PORT); WAHA is pinned to internal port 3000"

# Memory report loop, so the peak is visible in the log.
(
  while true; do
    total=$(grep -h VmRSS /proc/[0-9]*/status 2>/dev/null | awk '{s+=$2} END {printf "%.0f", s/1024}')
    echo "[rss] container RSS total ${total} MB"
    sleep 30
  done
) &

# WAHA runs in the background, but only after n8n has bound its port, so the two
# never fight over 0.1 CPU and 512 MB during n8n's first-run initialisation.
(
  if [ "${WAHA_ENABLED:-1}" != "1" ]; then echo "[start] WAHA disabled (WAHA_ENABLED=${WAHA_ENABLED:-1}) - measuring n8n alone"; exit 0; fi
  export PORT=3000
  export WHATSAPP_API_PORT=3000
  export NODE_OPTIONS="--max-old-space-size=180"
  echo "[start] waiting for n8n to listen on 127.0.0.1:$N8N_PORT"
  i=0
  while [ "$i" -lt 120 ]; do
    if /opt/node24/bin/node -e "const s=require('net').connect(Number(process.argv[1]),'127.0.0.1');s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));" "$N8N_PORT"; then
      echo "[start] n8n is listening on $N8N_PORT, starting WAHA"
      break
    fi
    i=$((i + 1))
    sleep 5
  done
  while true; do
    echo "[start] launching WAHA on :3000"
    /entrypoint.sh
    code=$?
    echo "[start] WAHA exited with code $code, restarting in 5s"
    sleep 5
  done
) &

# n8n stays in the foreground and owns the public port.
export N8N_LISTEN_ADDRESS=0.0.0.0
export NODE_OPTIONS="--max-old-space-size=420"
echo "[start] n8n binary resolves to: $(command -v n8n || echo MISSING)"
echo "[start] n8n $(n8n --version 2>&1 | tail -1) | N8N_RUNNERS_MODE=${N8N_RUNNERS_MODE:-unset} | runner token set: $([ -n "${N8N_RUNNERS_AUTH_TOKEN:-}" ] && echo yes || echo no) | n8n heap cap 420 | waha heap cap 180"
echo "[start] launching n8n on port $N8N_PORT"
( n8n start 2>&1; echo $? > /tmp/n8n.code ) | tee /tmp/n8n.log
code=$(cat /tmp/n8n.code 2>/dev/null || echo 1)
echo "[start] n8n exited with code $code"
echo "[start] ---- first 20 lines of n8n output ----"
head -20 /tmp/n8n.log
echo "[start] ---- last 40 lines of n8n output ----"
tail -40 /tmp/n8n.log
exit "$code"
