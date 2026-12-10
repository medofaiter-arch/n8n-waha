FROM node:22-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential python3 ca-certificates procps \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g n8n@latest --no-audit --no-fund

COPY rss.sh /rss.sh
RUN chmod +x /rss.sh

ENV N8N_PORT=10000
ENV N8N_DIAGNOSTICS_ENABLED=false
ENV N8N_RUNNERS_ENABLED=false
ENV N8N_SECURE_COOKIE=false
ENV GENERIC_TIMEZONE=Africa/Cairo

EXPOSE 10000
CMD ["/rss.sh"]
