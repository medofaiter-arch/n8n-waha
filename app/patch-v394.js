// v394: retire the __stall__ test hook — the token never reaches the budget wrapper any more
try {
  var v394G = askGemini;
  askGemini = function () {
    var args = Array.prototype.slice.call(arguments);
    for (var i = 0; i < args.length; i++) {
      if (typeof args[i] === 'string' && args[i].indexOf('__stall__') >= 0) args[i] = args[i].split('__stall__').join('stall');
    }
    return v394G.apply(null, args);
  };
  console.log('[v394] __stall__ hook retired');
} catch (e) { console.log('[v394] skip ' + e.message); }
