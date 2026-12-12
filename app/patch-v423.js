// v423: حارس الهوية بالنمط + صفر شك على الحساب + تقرير بالأشخاص مش إحصائيات
try {
  var V423_MATH = false;
  var v423Route = needsWebSearch;
  needsWebSearch = function (t) {
    var r = v423Route(t);
    try { V423_MATH = (V414_CHAT === true && /(احسب|كام يساوي|كم يساوي|احسبها|احسبلي)/.test(norm(String(t || '')))); } catch (e) { V423_MATH = false; }
    return r;
  };
  var v423Soften = softenUnsourcedNumbers;
  softenUnsourcedNumbers = function (t, opts) {
    if (V423_MATH) return String(t == null ? '' : t);
    return v423Soften(t, opts);
  };
  var V423_SELF = /(^|[\s،.])(أنا|انا)\s+(في|فى|عند|رايح|رايحة|جاي|جاية|مشغول|مشغولة|فاضي|فاضية|نمت|خلصت|هعمل|هروح|مروح|قاعد|واقفة|واقف|مش موجود|موجود|مش فاضي|مشغول شوية)/;
  var V423_LINE = 'أنا ليث، مساعد محمد الآلي. محمد مش موجود دلوقتي — تحب أوصّله حاجة؟';
  var v423Send = sendInChat;
  sendInChat = async function (chatId, text) {
    var s = String(text == null ? '' : text);
    var own = false;
    try { own = !!(OWN_IDS && OWN_IDS.has(String(chatId || ''))); } catch (e) {}
    if (!own && V423_SELF.test(s)) {
      console.log('[v423] first-person reply about himself blocked');
      audit('send', s.slice(0, 120), 'identity_guard', 'v423 pattern').catch(function () {});
      s = V423_LINE;
    }
    return await v423Send(chatId, s);
  };
  var v423Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var t = norm(String((p && (p.body || p.text)) || '')).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(تقرير|التقرير|تقرير النشاط|تقرير نشاطي)$/.test(t)) {
        var isOwn = false;
        try { isOwn = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) {}
        if (isOwn) {
          var body = '';
          try { body = await returnReport(false); } catch (e) { console.log('[v423] report failed: ' + e.message); }
          if (!body || !String(body).trim()) {
            var parts = ['📊 *تقرير*'];
            try {
              var others = (await pool.query("select chat_id, count(*)::int as n, max(created_at) as last from audit_log where kind='in' and created_at > now() - interval '24 hours' and chat_id not like '%@newsletter' and chat_id <> 'status@broadcast' group by chat_id")).rows;
              var mine = others.filter(function (r) { try { return !OWN_IDS.has(r.chat_id); } catch (e) { return true; } });
              if (!mine.length) parts.push('• مفيش حد كلّمك من آخر تقرير.');
              else {
                parts.push('• كلّمك ' + mine.length + ' حد:');
                for (var i = 0; i < mine.length; i++) parts.push('   ' + (i + 1) + ') ' + mine[i].chat_id + ' — ' + mine[i].n + ' رسالة');
              }
            } catch (e) { parts.push('• تعذّر قراءة السجل.'); }
            try {
              var dr = (await pool.query("select count(*)::int as n from drafts where status='pending'")).rows[0].n;
              var ps = (await pool.query('select count(*)::int as n from pending_sends')).rows[0].n;
              if (dr || ps) parts.push('• مستني قرارك: ' + dr + ' مسودة و' + ps + ' رسالة مجدولة.');
              else parts.push('• مفيش حاجة مستنية قرارك.');
            } catch (e) {}
            body = parts.join('\n');
          }
          await sendInChat(chat, String(body));
          audit(chat, t.slice(0, 60), 'command_report', 'v423 report').catch(function () {});
          console.log('[v423] report answered');
          return;
        }
      }
    } catch (e) { console.log('[v423] guard failed: ' + e.message); }
    return v423Base(p);
  };
  console.log('[v423] identity pattern + math no-hedge + people report armed');
} catch (e) { console.log('[v423] skip ' + e.message); }
