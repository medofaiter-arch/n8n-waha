FROM devlikeapro/waha:noweb

USER root

# WAHA's own code lives in /app - keep our service out of it.
WORKDIR /srv/app
COPY app/package.json /srv/app/package.json
RUN npm install --omit=dev --no-audit --no-fund

COPY app/server.js /srv/app/server.js
COPY start.sh /start.sh
RUN chmod +x /start.sh

ENV PORT=10000
EXPOSE 10000

CMD ["/start.sh"]
