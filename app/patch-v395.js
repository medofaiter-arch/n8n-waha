// v395: test hook — a request body containing __stallg__ hangs 60s inside fetch, so the 45s budget must cut it
try {
  var v395f = globalThis.fetch;
  globalThis.fetch = function (u, o) {
    try {
      var body = (o && o.body) ? String(o.body) : '';
      if (body.indexOf('__stallg__') >= 0) {
        console.log('[v395] stalling fetch 60s');
        return new Promise(function (res) { setTimeout(function () { res(v395f(u, o)); }, 60000); });
      }
    } catch (e) {}
    return v395f(u, o);
  };
  console.log('[v395] fetch stall hook armed');
} catch (e) { console.log('[v395] skip ' + e.message); }
