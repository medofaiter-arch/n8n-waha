FROM devlikeapro/waha:noweb

USER root

# أدوات توليد PDF العربي: python3 + reportlab + تشكيل الحروف + خطوط عربية
RUN apt-get update && apt-get install -y --no-install-recommends \
 python3 python3-pip fonts-noto-core fonts-dejavu-core ca-certificates tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng \
 && rm -rf /var/lib/apt/lists/* \
 && (pip3 install --break-system-packages --no-cache-dir reportlab arabic-reshaper python-bidi \
 || pip3 install --no-cache-dir reportlab arabic-reshaper python-bidi) \
 && python3 -c "import reportlab, arabic_reshaper, bidi; print('[build] pdf libs ok', reportlab.Version)"

# WAHA's own code lives in /app and its entrypoint runs `node dist/main` from there,
# so the image's WORKDIR stays untouched. Our service goes in /srv/app.
COPY app/package.json /srv/app/package.json
RUN npm --prefix /srv/app install --omit=dev --no-audit --no-fund

# server.js is committed in two parts because the repo upload path caps a single
# file at ~256KB; they are joined back into one file here.
COPY app/server.js /srv/app/server.js
COPY app/server.tail.js /srv/app/server.tail.js
COPY app/fix-v310.sh /srv/app/fix-v310.sh
COPY app/patch-v315.js /srv/app/patch-v315.js
COPY app/patch-v316.js /srv/app/patch-v316.js
COPY app/patch-v317.js /srv/app/patch-v317.js
COPY app/patch-v318.js /srv/app/patch-v318.js
COPY app/patch-v319.js /srv/app/patch-v319.js
COPY app/patch-v320.js /srv/app/patch-v320.js
COPY app/patch-v321.js /srv/app/patch-v321.js
COPY app/patch-v322.js /srv/app/patch-v322.js
COPY app/patch-v323.js /srv/app/patch-v323.js
COPY app/patch-v324.js /srv/app/patch-v324.js
COPY app/patch-v325.js /srv/app/patch-v325.js
COPY app/patch-v326.js /srv/app/patch-v326.js
COPY app/patch-v327.js /srv/app/patch-v327.js
COPY app/patch-v329.js /srv/app/patch-v329.js
COPY app/patch-v330.js /srv/app/patch-v330.js
COPY app/patch-v331.js /srv/app/patch-v331.js
COPY app/patch-v332.js /srv/app/patch-v332.js
COPY app/patch-v333.js /srv/app/patch-v333.js
COPY app/patch-v335.js /srv/app/patch-v335.js
COPY app/patch-v336.js /srv/app/patch-v336.js
COPY app/patch-v338.js /srv/app/patch-v338.js
COPY app/patch-v339.js /srv/app/patch-v339.js
COPY app/patch-v340.js /srv/app/patch-v340.js
COPY app/patch-v341.js /srv/app/patch-v341.js
COPY app/patch-v342.js /srv/app/patch-v342.js
COPY app/patch-v343.js /srv/app/patch-v343.js
COPY app/patch-v344.js /srv/app/patch-v344.js
COPY app/patch-v345.js /srv/app/patch-v345.js
COPY app/patch-v346.js /srv/app/patch-v346.js
COPY app/patch-v347.js /srv/app/patch-v347.js
COPY app/patch-v348.js /srv/app/patch-v348.js
COPY app/patch-v349.js /srv/app/patch-v349.js
COPY app/patch-v350.js /srv/app/patch-v350.js
COPY app/patch-v351.js /srv/app/patch-v351.js
COPY app/patch-v352.js /srv/app/patch-v352.js
COPY app/patch-v357.js /srv/app/patch-v357.js
COPY app/patch-v358.js /srv/app/patch-v358.js
COPY app/patch-v361.js /srv/app/patch-v361.js
COPY app/patch-v362.js /srv/app/patch-v362.js
COPY app/patch-v363.js /srv/app/patch-v363.js
COPY app/patch-v364.js /srv/app/patch-v364.js
COPY app/fix-v365.sh /srv/app/fix-v365.sh
COPY app/fix-v366.sh /srv/app/fix-v366.sh
COPY app/patch-v367.js /srv/app/patch-v367.js
COPY app/fix-v368.sh /srv/app/fix-v368.sh
COPY app/fix-v369.sh /srv/app/fix-v369.sh
COPY app/patch-v370.js /srv/app/patch-v370.js
COPY app/patch-v371.js /srv/app/patch-v371.js
COPY app/patch-v372.js /srv/app/patch-v372.js
COPY app/fix-v372.sh /srv/app/fix-v372.sh
RUN sh /srv/app/fix-v310.sh
RUN cat /srv/app/server.tail.js >> /srv/app/server.js && rm -f /srv/app/server.tail.js
RUN cat /srv/app/patch-v315.js >> /srv/app/server.js && rm -f /srv/app/patch-v315.js
RUN cat /srv/app/patch-v316.js >> /srv/app/server.js && rm -f /srv/app/patch-v316.js
RUN cat /srv/app/patch-v317.js >> /srv/app/server.js && rm -f /srv/app/patch-v317.js
RUN cat /srv/app/patch-v318.js >> /srv/app/server.js && rm -f /srv/app/patch-v318.js
RUN cat /srv/app/patch-v319.js >> /srv/app/server.js && rm -f /srv/app/patch-v319.js
RUN cat /srv/app/patch-v320.js >> /srv/app/server.js && rm -f /srv/app/patch-v320.js
RUN cat /srv/app/patch-v321.js >> /srv/app/server.js && rm -f /srv/app/patch-v321.js
RUN cat /srv/app/patch-v322.js >> /srv/app/server.js && rm -f /srv/app/patch-v322.js
RUN cat /srv/app/patch-v323.js >> /srv/app/server.js && rm -f /srv/app/patch-v323.js
RUN cat /srv/app/patch-v324.js >> /srv/app/server.js && rm -f /srv/app/patch-v324.js
RUN cat /srv/app/patch-v325.js >> /srv/app/server.js && rm -f /srv/app/patch-v325.js
RUN cat /srv/app/patch-v326.js >> /srv/app/server.js && rm -f /srv/app/patch-v326.js
RUN cat /srv/app/patch-v327.js >> /srv/app/server.js && rm -f /srv/app/patch-v327.js
RUN cat /srv/app/patch-v329.js >> /srv/app/server.js && rm -f /srv/app/patch-v329.js
RUN cat /srv/app/patch-v330.js >> /srv/app/server.js && rm -f /srv/app/patch-v330.js
RUN cat /srv/app/patch-v331.js >> /srv/app/server.js && rm -f /srv/app/patch-v331.js
RUN cat /srv/app/patch-v332.js >> /srv/app/server.js && rm -f /srv/app/patch-v332.js
RUN cat /srv/app/patch-v333.js >> /srv/app/server.js && rm -f /srv/app/patch-v333.js
RUN cat /srv/app/patch-v335.js >> /srv/app/server.js && rm -f /srv/app/patch-v335.js
RUN cat /srv/app/patch-v336.js >> /srv/app/server.js && rm -f /srv/app/patch-v336.js
RUN cat /srv/app/patch-v338.js >> /srv/app/server.js && rm -f /srv/app/patch-v338.js
RUN cat /srv/app/patch-v339.js >> /srv/app/server.js && rm -f /srv/app/patch-v339.js
RUN cat /srv/app/patch-v340.js >> /srv/app/server.js && rm -f /srv/app/patch-v340.js
RUN cat /srv/app/patch-v341.js >> /srv/app/server.js && rm -f /srv/app/patch-v341.js
RUN cat /srv/app/patch-v342.js >> /srv/app/server.js && rm -f /srv/app/patch-v342.js
RUN cat /srv/app/patch-v343.js >> /srv/app/server.js && rm -f /srv/app/patch-v343.js
RUN cat /srv/app/patch-v344.js >> /srv/app/server.js && rm -f /srv/app/patch-v344.js
RUN cat /srv/app/patch-v345.js >> /srv/app/server.js && rm -f /srv/app/patch-v345.js
RUN cat /srv/app/patch-v346.js >> /srv/app/server.js && rm -f /srv/app/patch-v346.js
RUN cat /srv/app/patch-v347.js >> /srv/app/server.js && rm -f /srv/app/patch-v347.js
RUN cat /srv/app/patch-v348.js >> /srv/app/server.js && rm -f /srv/app/patch-v348.js
RUN cat /srv/app/patch-v349.js >> /srv/app/server.js && rm -f /srv/app/patch-v349.js
RUN cat /srv/app/patch-v350.js >> /srv/app/server.js && rm -f /srv/app/patch-v350.js
RUN cat /srv/app/patch-v351.js >> /srv/app/server.js && rm -f /srv/app/patch-v351.js
RUN cat /srv/app/patch-v352.js >> /srv/app/server.js && rm -f /srv/app/patch-v352.js
RUN cat /srv/app/patch-v357.js >> /srv/app/server.js && rm -f /srv/app/patch-v357.js
RUN cat /srv/app/patch-v358.js >> /srv/app/server.js && rm -f /srv/app/patch-v358.js
RUN cat /srv/app/patch-v361.js >> /srv/app/server.js && rm -f /srv/app/patch-v361.js
RUN cat /srv/app/patch-v362.js >> /srv/app/server.js && rm -f /srv/app/patch-v362.js
RUN cat /srv/app/patch-v363.js >> /srv/app/server.js && rm -f /srv/app/patch-v363.js
RUN cat /srv/app/patch-v364.js >> /srv/app/server.js && rm -f /srv/app/patch-v364.js
RUN sh /srv/app/fix-v365.sh
RUN sh /srv/app/fix-v366.sh
RUN cat /srv/app/patch-v367.js >> /srv/app/server.js && rm -f /srv/app/patch-v367.js
RUN sh /srv/app/fix-v368.sh
RUN sh /srv/app/fix-v369.sh
RUN cat /srv/app/patch-v370.js >> /srv/app/server.js && rm -f /srv/app/patch-v370.js
RUN cat /srv/app/patch-v371.js >> /srv/app/server.js && rm -f /srv/app/patch-v371.js
RUN cat /srv/app/patch-v372.js >> /srv/app/server.js && rm -f /srv/app/patch-v372.js
RUN sh /srv/app/fix-v372.sh
COPY app/patch-server.py /srv/app/patch-server.py
RUN python3 /srv/app/patch-server.py

COPY app/pdf.py /srv/app/pdf.py
COPY start.sh /start.sh
RUN chmod +x /start.sh

ENV PORT=10000
EXPOSE 10000

CMD ["/start.sh"]

COPY app/patch-v373.js /srv/app/patch-v373.js
RUN cat /srv/app/patch-v373.js >> /srv/app/server.js && rm -f /srv/app/patch-v373.js

COPY app/patch-v374.js /srv/app/patch-v374.js
RUN cat /srv/app/patch-v374.js >> /srv/app/server.js && rm -f /srv/app/patch-v374.js
COPY app/patch-v375.js /srv/app/patch-v375.js
RUN cat /srv/app/patch-v375.js >> /srv/app/server.js && rm -f /srv/app/patch-v375.js
COPY app/patch-v376.js /srv/app/patch-v376.js
RUN cat /srv/app/patch-v376.js >> /srv/app/server.js && rm -f /srv/app/patch-v376.js
COPY app/patch-v377.js /srv/app/patch-v377.js
RUN cat /srv/app/patch-v377.js >> /srv/app/server.js && rm -f /srv/app/patch-v377.js
COPY app/patch-v378.js /srv/app/patch-v378.js
RUN cat /srv/app/patch-v378.js >> /srv/app/server.js && rm -f /srv/app/patch-v378.js
COPY app/patch-v379.js /srv/app/patch-v379.js
RUN cat /srv/app/patch-v379.js >> /srv/app/server.js && rm -f /srv/app/patch-v379.js
COPY app/patch-v380.js /srv/app/patch-v380.js
RUN cat /srv/app/patch-v380.js >> /srv/app/server.js && rm -f /srv/app/patch-v380.js
COPY app/patch-v381.js /srv/app/patch-v381.js
RUN cat /srv/app/patch-v381.js >> /srv/app/server.js && rm -f /srv/app/patch-v381.js
COPY app/patch-v382.js /srv/app/patch-v382.js
RUN cat /srv/app/patch-v382.js >> /srv/app/server.js && rm -f /srv/app/patch-v382.js
COPY app/patch-v383.js /srv/app/patch-v383.js
RUN cat /srv/app/patch-v383.js >> /srv/app/server.js && rm -f /srv/app/patch-v383.js
COPY app/patch-v384.js /srv/app/patch-v384.js
RUN cat /srv/app/patch-v384.js >> /srv/app/server.js && rm -f /srv/app/patch-v384.js
COPY app/patch-v385.js /srv/app/patch-v385.js
RUN cat /srv/app/patch-v385.js >> /srv/app/server.js && rm -f /srv/app/patch-v385.js
COPY app/patch-v386.js /srv/app/patch-v386.js
RUN cat /srv/app/patch-v386.js >> /srv/app/server.js && rm -f /srv/app/patch-v386.js
COPY app/patch-v387.js /srv/app/patch-v387.js
RUN cat /srv/app/patch-v387.js >> /srv/app/server.js && rm -f /srv/app/patch-v387.js
COPY app/patch-v388.js /srv/app/patch-v388.js
RUN cat /srv/app/patch-v388.js >> /srv/app/server.js && rm -f /srv/app/patch-v388.js
COPY app/patch-v389.js /srv/app/patch-v389.js
RUN cat /srv/app/patch-v389.js >> /srv/app/server.js && rm -f /srv/app/patch-v389.js
COPY app/patch-v390.js /srv/app/patch-v390.js
RUN cat /srv/app/patch-v390.js >> /srv/app/server.js && rm -f /srv/app/patch-v390.js
COPY app/patch-v391.js /srv/app/patch-v391.js
RUN cat /srv/app/patch-v391.js >> /srv/app/server.js && rm -f /srv/app/patch-v391.js
COPY app/patch-v392.js /srv/app/patch-v392.js
RUN cat /srv/app/patch-v392.js >> /srv/app/server.js && rm -f /srv/app/patch-v392.js
COPY app/patch-v393.js /srv/app/patch-v393.js
RUN cat /srv/app/patch-v393.js >> /srv/app/server.js && rm -f /srv/app/patch-v393.js
COPY app/patch-v394.js /srv/app/patch-v394.js
RUN cat /srv/app/patch-v394.js >> /srv/app/server.js && rm -f /srv/app/patch-v394.js
COPY app/patch-v395.js /srv/app/patch-v395.js
RUN cat /srv/app/patch-v395.js >> /srv/app/server.js && rm -f /srv/app/patch-v395.js
COPY app/patch-v396.js /srv/app/patch-v396.js
RUN cat /srv/app/patch-v396.js >> /srv/app/server.js && rm -f /srv/app/patch-v396.js
COPY app/patch-v397.js /srv/app/patch-v397.js
RUN cat /srv/app/patch-v397.js >> /srv/app/server.js && rm -f /srv/app/patch-v397.js
COPY app/patch-v398.js /srv/app/patch-v398.js
RUN cat /srv/app/patch-v398.js >> /srv/app/server.js && rm -f /srv/app/patch-v398.js
COPY app/patch-v399.js /srv/app/patch-v399.js
RUN cat /srv/app/patch-v399.js >> /srv/app/server.js && rm -f /srv/app/patch-v399.js
COPY app/patch-v400.js /srv/app/patch-v400.js
RUN cat /srv/app/patch-v400.js >> /srv/app/server.js && rm -f /srv/app/patch-v400.js
COPY app/patch-v401.js /srv/app/patch-v401.js
RUN cat /srv/app/patch-v401.js >> /srv/app/server.js && rm -f /srv/app/patch-v401.js
COPY app/patch-v402.js /srv/app/patch-v402.js
RUN cat /srv/app/patch-v402.js >> /srv/app/server.js && rm -f /srv/app/patch-v402.js
COPY app/patch-v403.js /srv/app/patch-v403.js
RUN cat /srv/app/patch-v403.js >> /srv/app/server.js && rm -f /srv/app/patch-v403.js
COPY app/patch-v404.js /srv/app/patch-v404.js
RUN cat /srv/app/patch-v404.js >> /srv/app/server.js && rm -f /srv/app/patch-v404.js
COPY app/patch-v405.js /srv/app/patch-v405.js
RUN cat /srv/app/patch-v405.js >> /srv/app/server.js && rm -f /srv/app/patch-v405.js
COPY app/patch-v406.js /srv/app/patch-v406.js
RUN cat /srv/app/patch-v406.js >> /srv/app/server.js && rm -f /srv/app/patch-v406.js
COPY app/patch-v407.js /srv/app/patch-v407.js
RUN cat /srv/app/patch-v407.js >> /srv/app/server.js && rm -f /srv/app/patch-v407.js
COPY app/patch-v408.js /srv/app/patch-v408.js
RUN cat /srv/app/patch-v408.js >> /srv/app/server.js && rm -f /srv/app/patch-v408.js
COPY app/patch-v409.js /srv/app/patch-v409.js
RUN cat /srv/app/patch-v409.js >> /srv/app/server.js && rm -f /srv/app/patch-v409.js
COPY app/patch-v410.js /srv/app/patch-v410.js
RUN cat /srv/app/patch-v410.js >> /srv/app/server.js && rm -f /srv/app/patch-v410.js
COPY app/patch-v411.js /srv/app/patch-v411.js
RUN cat /srv/app/patch-v411.js >> /srv/app/server.js && rm -f /srv/app/patch-v411.js
COPY app/patch-v412.js /srv/app/patch-v412.js
RUN cat /srv/app/patch-v412.js >> /srv/app/server.js && rm -f /srv/app/patch-v412.js
COPY app/patch-v413.js /srv/app/patch-v413.js
RUN cat /srv/app/patch-v413.js >> /srv/app/server.js && rm -f /srv/app/patch-v413.js
COPY app/patch-v414.js /srv/app/patch-v414.js
RUN cat /srv/app/patch-v414.js >> /srv/app/server.js && rm -f /srv/app/patch-v414.js
COPY app/patch-v415.js /srv/app/patch-v415.js
RUN cat /srv/app/patch-v415.js >> /srv/app/server.js && rm -f /srv/app/patch-v415.js
COPY app/patch-v416.js /srv/app/patch-v416.js
RUN cat /srv/app/patch-v416.js >> /srv/app/server.js && rm -f /srv/app/patch-v416.js
COPY app/patch-v417.js /srv/app/patch-v417.js
RUN cat /srv/app/patch-v417.js >> /srv/app/server.js && rm -f /srv/app/patch-v417.js
COPY app/patch-v418.js /srv/app/patch-v418.js
RUN cat /srv/app/patch-v418.js >> /srv/app/server.js && rm -f /srv/app/patch-v418.js
COPY app/patch-v419.js /srv/app/patch-v419.js
RUN cat /srv/app/patch-v419.js >> /srv/app/server.js && rm -f /srv/app/patch-v419.js
COPY app/patch-v420.js /srv/app/patch-v420.js
RUN cat /srv/app/patch-v420.js >> /srv/app/server.js && rm -f /srv/app/patch-v420.js
COPY app/patch-v421.js /srv/app/patch-v421.js
RUN cat /srv/app/patch-v421.js >> /srv/app/server.js && rm -f /srv/app/patch-v421.js
COPY app/patch-v422.js /srv/app/patch-v422.js
RUN cat /srv/app/patch-v422.js >> /srv/app/server.js && rm -f /srv/app/patch-v422.js
COPY app/patch-v423.js /srv/app/patch-v423.js
RUN cat /srv/app/patch-v423.js >> /srv/app/server.js && rm -f /srv/app/patch-v423.js
COPY app/patch-v424.js /srv/app/patch-v424.js
RUN cat /srv/app/patch-v424.js >> /srv/app/server.js && rm -f /srv/app/patch-v424.js
COPY app/patch-v425.js /srv/app/patch-v425.js
RUN cat /srv/app/patch-v425.js >> /srv/app/server.js && rm -f /srv/app/patch-v425.js
COPY app/patch-v426.js /srv/app/patch-v426.js
RUN cat /srv/app/patch-v426.js >> /srv/app/server.js && rm -f /srv/app/patch-v426.js
COPY app/patch-v427.js /srv/app/patch-v427.js
RUN cat /srv/app/patch-v427.js >> /srv/app/server.js && rm -f /srv/app/patch-v427.js
COPY app/patch-v428.js /srv/app/patch-v428.js
RUN cat /srv/app/patch-v428.js >> /srv/app/server.js && rm -f /srv/app/patch-v428.js
COPY app/patch-v429.js /srv/app/patch-v429.js
RUN cat /srv/app/patch-v429.js >> /srv/app/server.js && rm -f /srv/app/patch-v429.js
COPY app/patch-v430.js /srv/app/patch-v430.js
RUN cat /srv/app/patch-v430.js >> /srv/app/server.js && rm -f /srv/app/patch-v430.js
COPY app/patch-v431.js /srv/app/patch-v431.js
RUN cat /srv/app/patch-v431.js >> /srv/app/server.js && rm -f /srv/app/patch-v431.js
COPY app/patch-v432.js /srv/app/patch-v432.js
RUN cat /srv/app/patch-v432.js >> /srv/app/server.js && rm -f /srv/app/patch-v432.js
COPY app/patch-v433.js /srv/app/patch-v433.js
RUN cat /srv/app/patch-v433.js >> /srv/app/server.js && rm -f /srv/app/patch-v433.js
COPY app/patch-v434.js /srv/app/patch-v434.js
RUN cat /srv/app/patch-v434.js >> /srv/app/server.js && rm -f /srv/app/patch-v434.js
COPY app/patch-v435.js /srv/app/patch-v435.js
RUN cat /srv/app/patch-v435.js >> /srv/app/server.js && rm -f /srv/app/patch-v435.js
COPY app/patch-v437.js /srv/app/patch-v437.js
RUN cat /srv/app/patch-v437.js >> /srv/app/server.js && rm -f /srv/app/patch-v437.js
COPY app/patch-v438.js /srv/app/patch-v438.js
RUN cat /srv/app/patch-v438.js >> /srv/app/server.js && rm -f /srv/app/patch-v438.js
COPY app/patch-v439.js /srv/app/patch-v439.js
RUN cat /srv/app/patch-v439.js >> /srv/app/server.js && rm -f /srv/app/patch-v439.js
COPY app/patch-v440.js /srv/app/patch-v440.js
RUN cat /srv/app/patch-v440.js >> /srv/app/server.js && rm -f /srv/app/patch-v440.js
COPY app/patch-v445.js /srv/app/patch-v445.js
RUN cat /srv/app/patch-v445.js >> /srv/app/server.js && rm -f /srv/app/patch-v445.js
COPY app/patch-v446.js /srv/app/patch-v446.js
RUN cat /srv/app/patch-v446.js >> /srv/app/server.js && rm -f /srv/app/patch-v446.js
COPY app/patch-v452.js /srv/app/patch-v452.js
RUN cat /srv/app/patch-v452.js >> /srv/app/server.js && rm -f /srv/app/patch-v452.js
COPY app/check-gates.py /srv/app/check-gates.py
RUN python3 /srv/app/check-gates.py
