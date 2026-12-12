// v417: «تقرير» بيرد تقرير حقيقي — ولو مفيش رسايل متجمعة بيبني ملخص من سجل آخر ٢٤ ساعة
try {
  var v417Base = handleMessage;
  handleMessage = async function (p) {
    try {
      var chat = String((p && (p.from || p.chatId)) || '');
      var t = norm(String((p && (p.body || p.text)) || '')).replace(/[^\u0600-\u06FFa-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(تقرير|التقرير|تقرير النشاط|تقرير نشاطي)$/.test(t)) {
        var isOwn = false;
        try { isOwn = !!(OWN_IDS && OWN_IDS.has(chat)); } catch (e) {}
        if (isOwn) {
          var body = '';
          try { body = await returnReport(false); } catch (e) { console.log('[v417] report failed: ' + e.message); }
          if (!body || !String(body).trim()) {
            try {
              var q = "select kind, count(*)::int as n from audit_log where created_at > now() - interval '24 hours' group by kind order by n desc";
              var rows = (await pool.query(q)).rows;
              var get = function (k) { for (var i = 0; i < rows.length; i++) { if (rows[i].kind === k) return rows[i].n; } return 0; };
              var last = (await pool.query("select chat_id, text, created_at from audit_log where kind='sent' order by id desc limit 1")).rows[0];
              var parts = ['📊 *تقرير آخر ٢٤ ساعة*'];
              parts.push('• رسايل داخلة: ' + get('in'));
              parts.push('• ردود اتبعتت: ' + get('sent'));
              parts.push('• أسئلة بحث: ' + get('route_decided'));
              var sk = get('skipped_newsletter') + get('skipped_status');
              if (sk) parts.push('• قنوات وستاتوس اتجاهلت: ' + sk);
              var er = get('search_error') + get('reply_timeout') + get('no_results');
              if (er) parts.push('• محاولات فشلت: ' + er);
              if (last) parts.push('• آخر رد: «' + String(last.text || '').replace(/\s+/g, ' ').slice(0, 90) + '»');
              parts.push('• مفيش رسايل من حد تاني متجمعة.');
              body = parts.join('\n');
            } catch (e) { console.log('[v417] fallback report failed: ' + e.message); body = 'مفيش نشاط جديد من آخر تقرير.'; }
          }
          await sendInChat(chat, String(body));
          audit(chat, t.slice(0, 60), 'command_report', 'v417 report command').catch(function () {});
          console.log('[v417] report command answered');
          return;
        }
      }
    } catch (e) { console.log('[v417] report guard failed: ' + e.message); }
    return v417Base(p);
  };
  console.log('[v417] report command armed');
} catch (e) { console.log('[v417] skip ' + e.message); }
