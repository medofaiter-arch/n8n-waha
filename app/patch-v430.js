// v430: البحث العميق بيعدي على نفس مسار البحث العادي (سيربر) — منطق تنويع واحد مش اتنين
try {
  gatherDeep = async function (topic) {
    var y = new Date().getFullYear();
    var qs = [
      topic + ' ' + y,
      topic + ' تقرير أرقام إحصاء',
      topic + ' report statistics analysis',
      topic + ' ' + (y - 1),
      topic + ' أثر التضخم والأسعار',
      topic + ' official statistics Egypt',
      topic + ' ' + topic + ' دراسة'
    ];
    var all = [];
    for (var i = 0; i < qs.length; i++) {
      try {
        var r = await gatherSources(qs[i], 6);
        var srcs = (r && r.sources) || [];
        for (var k = 0; k < srcs.length; k++) all.push(Object.assign({}, srcs[k], { tier: 2 }));
      } catch (e) { console.log('[v430] deep wave failed: ' + e.message); }
      console.log('[v430] deep wave ' + (i + 1) + '/' + qs.length + ' raw=' + all.length);
    }
    var seen = {}, list = [];
    for (var a = 0; a < all.length; a++) {
      var u = String(all[a].url || '').split('#')[0];
      if (!u || seen[u]) continue;
      seen[u] = 1;
      list.push(Object.assign({}, all[a], { url: u }));
    }
    var per = {}, out = [];
    for (var b = 0; b < list.length; b++) {
      var h = hostOfUrl(list[b].url);
      var n = per[h] || 0;
      if (n >= 2) continue;
      per[h] = n + 1;
      out.push(list[b]);
    }
    console.log('[v430] deep sources=' + out.length + ' hosts=' + Object.keys(per).length);
    return out;
  };
  console.log('[v430] deep search unified with the normal path');
} catch (e) { console.log('[v430] skip ' + e.message); }
