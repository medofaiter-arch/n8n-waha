# n8n 2.x needs Node >= 24; the WAHA image ships Node 22.
# Copy a Node 24 runtime in and use it for n8n only, leaving WAHA on its own Node.
FROM node:24-slim AS node24

FROM devlikeapro/waha:noweb

USER root

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential python3 ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY --from=node24 /usr/local/ /opt/node24/

RUN /opt/node24/bin/node /opt/node24/lib/node_modules/npm/bin/npm-cli.js install -g n8n@latest --no-audit --no-fund

COPY start.sh /start.sh
RUN chmod +x /start.sh

ENV N8N_PORT=10000
EXPOSE 10000

CMD ["/start.sh"]
