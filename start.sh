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
echo "[start] launching n8n on port $N8N_PORT"
n8n start
code=$?
echo "[start] n8n exited with code $code"
exit $code
