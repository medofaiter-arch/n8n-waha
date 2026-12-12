// v405: a rewrite that echoes the prompt is discarded, the original text is kept
try {
  var v405R = rewriteEgyptian;
  rewriteEgyptian = async function (text, incoming, issues) {
    var r = await v405R(text, incoming, issues);
    var s = String(r == null ? '' : r);
    if (!s.trim()) return r;
    if (/(المشاكل:|سؤالك:|سؤاله:|^\s*الرد\s*:)/m.test(s.slice(0, 400))) {
      console.log('[v405] rewrite echoed the prompt -> discarded');
      audit('rewrite', s.slice(0, 120), 'rewrite_echo_dropped', 'v405 kept the original text').catch(function () {});
      return String(text == null ? '' : text);
    }
    return r;
  };
  console.log('[v405] rewrite echo guard armed');
} catch (e) { console.log('[v405] skip ' + e.message); }
