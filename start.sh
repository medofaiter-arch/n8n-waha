#!/bin/sh
set -u

# WAHA runs in the background and is restarted if it ever exits.
(
  export NODE_OPTIONS="--max-old-space-size=160"
  while true; do
    /entrypoint.sh
    echo "waha exited with $?, restarting in 5s"
    sleep 5
  done
) &

# n8n stays in the foreground so the container lives as long as n8n does.
export NODE_OPTIONS="--max-old-space-size=256"
exec n8n start
