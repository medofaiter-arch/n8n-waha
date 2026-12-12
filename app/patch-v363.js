// ===== v363: رد واحد بس (شيل «ببحث وأرجعلك») + صف واحد لكل رسالة =====
console.log('[app] build: v363-oneack-onelog');
try {
  withStartLine = async function (chatId, fn) { return await fn(); };
  console.log('[v363] start line removed');
} catch (e) { console.log('[v363] startline failed: ' + String((e && e.message) || e)); }
try {
  const v363A = audit;
  audit = async function (chatId, text, kind, reason) {
    if (kind === 'incoming' || kind === 'inbound') return;
    return v363A(chatId, text, kind, reason);
  };
  console.log('[v363] duplicate log kinds dropped');
} catch (e) { console.log('[v363] audit wrap failed: ' + String((e && e.message) || e)); }
