// v422: «تقرير» أول حاجة في المسار + الردود القصيرة متورّثش إجابة قديمة
try {
  var v422G = askGemini;
  askGemini = function (chatId, text, mode, extra, modelName) {
    var t = String(text == null ? '' : text);
    var x = String(extra == null ? '' : extra);
    if (t.length <= 200 && x.indexOf('المصادر:') < 0 && x.indexOf('السؤال:') < 0) {
      x = x + '\nقاعدة صارمة: رد على الرسالة الحالية بس. ممنوع تكرر أو تكمل أي رد قلته قبل كده، وممنوع تذكر رقم أو موضوع من رسالة قديمة. لو الرسالة تحية رد تحية قصيرة، ولو مش فاهم اسأل سؤال توضيحي قصير.';
    }
    return v422G.call(null, chatId, t, mode, x, modelName);
  };
  var v422Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var raw = String((p && (p.body || p.text)) || '');
      var t = norm(raw).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      console.log('[v422] entry chat=' + chat + ' text=' + raw.slice(0, 30));
      if (/^(تقرير|التقرير|تقرير النشاط|تقرير نشاطي)$/.test(t)) {
        var isOwn = false;
        try { isOwn = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) {}
        if (isOwn) {
          var body = '';
          try { body = await returnReport(false); } catch (e) { console.log('[v422] report failed: ' + e.message); }
          if (!body || !String(body).trim()) {
            try {
              var rows = (await pool.query("select kind, count(*)::int as n from audit_log where created_at > now() - interval '24 hours' group by kind")).rows;
              var get = function (k) { for (var i = 0; i < rows.length; i++) { if (rows[i].kind === k) return rows[i].n; } return 0; };
              var last = (await pool.query("select text from audit_log where kind='sent' order by id desc limit 1")).rows[0];
              var parts = ['📊 *تقرير آخر ٢٤ ساعة*', '• رسايل داخلة: ' + get('in'), '• ردود اتبعتت: ' + get('sent'), '• قرارات توجيه: ' + get('route_decided')];
              var sk = get('skipped_newsletter') + get('skipped_status');
              if (sk) parts.push('• قنوات وستاتوس اتجاهلت: ' + sk);
              if (last) parts.push('• آخر رد: «' + String(last.text || '').replace(/\s+/g, ' ').slice(0, 90) + '»');
              parts.push('• مفيش رسايل من حد تاني متجمعة.');
              body = parts.join('\n');
            } catch (e) { body = 'مفيش نشاط جديد من آخر تقرير.'; }
          }
          await sendInChat(chat, String(body));
          audit(chat, t.slice(0, 60), 'command_report', 'v422 report first').catch(function () {});
          console.log('[v422] report answered first');
          return;
        }
      }
    } catch (e) { console.log('[v422] guard failed: ' + e.message); }
    return v422Base(p);
  };
  console.log('[v422] report-first + no-echo prompt armed');
} catch (e) { console.log('[v422] skip ' + e.message); }
