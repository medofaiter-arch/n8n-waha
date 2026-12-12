// v396: retire the fetch stall hook — the marker never reaches the stalling wrapper
try {
  var v396f = globalThis.fetch;
  globalThis.fetch = function (u, o) {
    try {
      if (o && typeof o.body === 'string' && o.body.indexOf('__stallg__') >= 0) {
        o = Object.assign({}, o, { body: o.body.split('__stallg__').join('stallg') });
      }
    } catch (e) {}
    return v396f(u, o);
  };
  console.log('[v396] fetch stall hook retired');
} catch (e) { console.log('[v396] skip ' + e.message); }
