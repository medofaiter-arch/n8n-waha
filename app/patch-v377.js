// v377: a normal question that happens to contain «بتشتغل» must not be taken as a service-status command
try {
  var v377Parse = parseCommand;
  parseCommand = function (text) {
    var r = v377Parse(text);
    if (!r || r.kind !== 'status') return r;
    var n = String(norm(text || '')).replace(/\s+/g, ' ').trim();
    if (/^(الحاله|حالتك|status|شغال|بتشتغل|انت شغال|إنت شغال|انت شغاله|الخدمه شغاله|الخدمة شغالة)$/.test(n)) return r;
    var servicey = /(الخدمه|الخدمة|ليث|انت|إنت|نفسك|شغالين)/.test(n);
    var explain = /(ازاي|إزاي|كيف|ليه|لماذا|اشرح|يعني ايه|يعني إيه|فايده|فايدة|بيشتغل|بتشتغل)/.test(n);
    if (explain || !servicey) {
      console.log('[v377] status vetoed: ' + String(text).slice(0, 50));
      return null;
    }
    return r;
  };
  console.log('[v377] status-command veto installed');
} catch (e) { console.log('[v377] skip ' + e.message); }
