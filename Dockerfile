FROM devlikeapro/waha:noweb

USER root

# أدوات توليد PDF العربي: python3 + reportlab + تشكيل الحروف + خطوط عربية
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-pip fonts-noto-core fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && (pip3 install --break-system-packages --no-cache-dir reportlab arabic-reshaper python-bidi \
        || pip3 install --no-cache-dir reportlab arabic-reshaper python-bidi) \
    && python3 -c "import reportlab, arabic_reshaper, bidi; print('[build] pdf libs ok', reportlab.Version)"

# WAHA's own code lives in /app and its entrypoint runs `node dist/main` from there,
# so the image's WORKDIR stays untouched. Our service goes in /srv/app.
COPY app/package.json /srv/app/package.json
RUN npm --prefix /srv/app install --omit=dev --no-audit --no-fund

COPY app/server.js /srv/app/server.js
COPY app/pdf.py /srv/app/pdf.py
COPY start.sh /start.sh
RUN chmod +x /start.sh

ENV PORT=10000
EXPOSE 10000

CMD ["/start.sh"]
