// v402: the 45s budget is a race from the start of the reply path, not a check at the end
function v402Sources() {
  var doms = [];
  try {
    var pools = [String(typeof V385_SRC === 'undefined' ? '' : V385_SRC)];
    try { if (typeof v392Hosts !== 'undefined' && v392Hosts.length) pools.push(v392Hosts.map(function (h) { return 'https://' + h; }).join(' ')); } catch (e) {}
    for (var pi = 0; pi < pools.length && doms.length < 4; pi++) {
      var m = pools[pi].match(/https?:\/\/([^\/\s)"'<>]+)/g) || [];
      for (var i = 0; i < m.length && doms.length < 4; i++) {
        var d = m[i].replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
        if (/youtube|youtu\.be|facebook|instagram|tiktok|twitter|x\.com|pinterest|google\./.test(d)) continue;
        if (doms.indexOf(d) < 0) doms.push(d);
      }
    }
  } catch (e) {}
  return doms;
}
function v402Fallback() {
  var t = 'لسه بدور… مش هخمّن. جرّب تسألني تاني بعد شوية.';
  try { var d = v402Sources(); if (d.length) t += '\n\nالمصادر اللي دوّرت فيها: ' + d.join(' · '); } catch (e) {}
  return t;
}
function v402Race(label, fn, chatId) {
  var done = false;
  var work = Promise.resolve().then(fn).then(function (r) { done = true; return r; }, function (e) { done = true; throw e; });
  var timer = new Promise(function (res) {
    setTimeout(function () {
      if (done) return;
      console.log('[v402] 45s budget fired on ' + label);
      audit(chatId || 'budget', label, 'reply_timeout', '45s race fallback').catch(function () {});
      res(v402Fallback());
    }, 45000);
  });
  return Promise.race([work, timer]);
}
try {
  var v402C = composeDraft;
  composeDraft = function (incoming, force, chatId, opts) { return v402Race('composeDraft', function () { return v402C(incoming, force, chatId, opts); }, chatId); };
  console.log('[v402] composeDraft raced against 45s');
} catch (e) { console.log('[v402] compose skip ' + e.message); }
try {
  var v402S = onChatSearchAnswer;
  onChatSearchAnswer = function (chatId, q) { return v402Race('onChatSearchAnswer', function () { return v402S(chatId, q); }, chatId); };
  console.log('[v402] onChatSearchAnswer raced against 45s');
} catch (e) { console.log('[v402] search skip ' + e.message); }
try {
  var v402R = onChatReply;
  onChatReply = function (chatId, q, x) { return v402Race('onChatReply', function () { return v402R(chatId, q, x); }, chatId); };
  console.log('[v402] onChatReply raced against 45s');
} catch (e) { console.log('[v402] reply skip ' + e.message); }
