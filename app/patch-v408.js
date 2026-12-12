// v408: «هو» بتبقى «انت» بس في جملة فيها اسم محمد — أي جملة عن حد تالت تفضل بضميرها
try {
  var v408Clean = personaClean;
  var v408M = function (p) {
    return p
      .replace(/(^|[\s،.])هو(?=[\s،.])/g, '$1\u0001هو\u0001')
      .replace(/(^|[\s،.])إنه(?=[\s،.])/g, '$1\u0001إنه\u0001')
      .replace(/(^|[\s،.])انه(?=[\s،.])/g, '$1\u0001انه\u0001')
      .replace(/(^|[\s،.،])(عنه|منه|حياته|شغله|فراغه|عنده|دنيته|حاله|بيحبهم|أموره|اموره)(?=[\s،.!؟:؛]|$)/g, '$1\u0001$2\u0001');
  };
  personaClean = function (out, incoming, ownerChat) {
    var s = String(out == null ? '' : out);
    if (!ownerChat) return v408Clean(out, incoming, ownerChat);
    var masked = s.split(/(?<=[.!؟\n])/).map(function (p) {
      return /محمد/.test(p) ? p : v408M(p);
    }).join('');
    var r = v408Clean(masked, incoming, ownerChat);
    var res = String(r == null ? '' : r).replace(/\u0001/g, '');
    if (res !== String(out == null ? '' : out)) console.log('[v408] pronoun kept for a third party');
    return res;
  };
  console.log('[v408] third-party pronouns protected');
} catch (e) { console.log('[v408] skip ' + e.message); }
