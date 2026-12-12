// v375: serialize DDL so parallel create-table calls cannot collide on pg_class
function v375InstallDDLGuard() {
  try {
    if (typeof pool === 'undefined' || !pool || pool.__v375ddl) return false;
    var orig = pool.query.bind(pool);
    var chain = Promise.resolve();
    var ddl = /^\s*(create\s+(table|index|unique\s+index|sequence|extension)|alter\s+table|create\s+type|drop\s+table)/i;
    pool.query = function (a, b, c) {
      var text = typeof a === 'string' ? a : (a && a.text) || '';
      if (!ddl.test(String(text))) return orig(a, b, c);
      var args = arguments;
      var run = function () { return orig.apply(null, args); };
      var p = chain.then(run, run);
      chain = p.then(function () {}, function () {});
      return p;
    };
    pool.__v375ddl = true;
    console.log('[v375] DDL serialized');
    return true;
  } catch (e) {
    console.log('[v375] install failed: ' + e.message);
    return false;
  }
}
if (!v375InstallDDLGuard()) setTimeout(function () { v375InstallDDLGuard(); }, 0);
