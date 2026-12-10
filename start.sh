#!/bin/sh
set -u

echo "[start] n8n will own Render's PORT (${PORT:-10000}); WAHA is pinned to internal port 3000"

# WAHA runs in the background. PORT and WHATSAPP_API_PORT are pinned so WAHA can
# never grab Render's public port (WAHA uses PORT if it is set, otherwise 3000).
(
  export PORT=3000
  export WHATSAPP_API_PORT=3000
  export NODE_OPTIONS="--max-old-space-size=160"
  sleep 5
  while true; do
    echo "[start] launching WAHA on :3000"
    /entrypoint.sh
    code=$?
    echo "[start] WAHA exited with code $code, restarting in 5s"
    sleep 5
  done
) &

# n8n stays in the foreground and owns the public port.
export N8N_PORT="${PORT:-10000}"
export N8N_LISTEN_ADDRESS=0.0.0.0
export NODE_OPTIONS="--max-old-space-size=256"
echo "[start] n8n binary resolves to: $(command -v n8n || echo MISSING)"
echo "[start] launching n8n on port $N8N_PORT"
( n8n start 2>&1; echo $? > /tmp/n8n.code ) | tee /tmp/n8n.log
code=$(cat /tmp/n8n.code 2>/dev/null || echo 1)
echo "[start] n8n exited with code $code"
echo "[start] ---- first 20 lines of n8n output ----"
head -20 /tmp/n8n.log
echo "[start] ---- last 40 lines of n8n output ----"
tail -40 /tmp/n8n.log
exit "$code"
