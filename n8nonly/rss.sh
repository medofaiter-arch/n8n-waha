#!/bin/sh
set -u

# Report total resident memory of every process in the container, every 20s.
(
  while true; do
    total=$(awk '/VmRSS/ {s+=$2} END {printf "%.0f", s/1024}' /proc/[0-9]*/status 2>/dev/null)
    echo "[rss] container RSS total ${total} MB"
    sleep 20
  done
) &

echo "[start] launching n8n alone on port ${PORT:-10000}"
export N8N_PORT="${PORT:-10000}"
n8n start
code=$?
echo "[start] n8n exited with code $code"
exit $code
