FROM devlikeapro/waha:noweb

USER root

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential python3 ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g n8n@latest --no-audit --no-fund

COPY start.sh /start.sh
RUN chmod +x /start.sh

ENV N8N_PORT=10000
EXPOSE 10000

CMD ["/start.sh"]
