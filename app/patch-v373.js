// v373: force the sources block on search replies even when the model writes "في المصادر:" inline
try {
  withSourcesLine = function (text, lines) {
    var body = String(text == null ? '' : text).trim();
    var src = String(lines == null ? '' : lines).trim();
    if (!src) return body;
    var hasBlock = false;
    try { hasBlock = /(^|\n)\s*المصادر\s*:/.test(body) && /https?:\/\//.test(body); } catch (e) {}
    if (hasBlock) return body;
    console.log('[v373] sources appended by code, lines=' + src.split('\n').length);
    return body + '\n\nالمصادر:\n' + src;
  };
  console.log('[v373] sources block forced by code');
} catch (e) { console.log('[v373] skip ' + e.message); }
