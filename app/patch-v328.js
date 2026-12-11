// ===== v328: في الجروبات يرد بس لما يتنادى =====
console.log('[app] build: v328-groupmention');
const v328Build = 'v328-groupmention';
const V328_CALL = /(^|\s)(يا\s*)?ليث(\s|$|،|,|\.|!|؟|\?)/;
const v328Base = handleMessage;
handleMessage = async function (p) {
  try {
    const c = String((p && (p.from || p.chatId)) || '');
    const isGroup = /@g\.us$/i.test(c) || !!(p && (p.isGroup || p.is_group));
    if (isGroup) {
      const raw = String((p && (p.body || p.text)) || '');
      const t = norm(raw);
      const mentioned = V328_CALL.test(t) || /@\s*ليث/.test(t);
      if (!mentioned) {
        console.log('[v328] group_no_mention chat=' + c);
        try { await audit(c, raw, 'group_no_mention', 'v328 group message without a call'); } catch (e) {}
        return;
      }
      console.log('[v328] called in group, will answer');
    }
  } catch (e) { console.log('[v328] group gate failed: ' + String((e && e.message) || e)); }
  return v328Base(p);
};
console.log('[v328] group replies only on mention');
