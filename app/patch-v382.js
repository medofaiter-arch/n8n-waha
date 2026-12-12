// v382: a third-person verb after «انت» is a pronoun slip («انت بيعكس» -> «هو بيعكس»)
var V382_KEEP = /^(بين|بينك|بينه|بيت|بيتك|بيته|بيع|بيض|بيان|بيتزا|بيانو)/;
function v382FixPronouns(s) {
  var t = String(s == null ? '' : s);
  try {
    return t.replace(/(^|[\s،.؟!:\n])(انت|إنت|انتي|إنتي)\s+([\u0621-\u064A]+)/g, function (m, pre, pr, w) {
      if (V382_KEEP.test(w)) return m;
      if (/^بي[\u0621-\u064A]{2,}$/.test(w)) { console.log('[v382] pronoun fixed: ' + pr + ' ' + w); return pre + 'هو ' + w; }
      return m;
    });
  } catch (e) { return t; }
}
try {
  var v382P = presendPass;
  presendPass = async function (chatId, incoming, text, regen, opts) {
    var r = await v382P(chatId, incoming, text, regen, opts);
    return v382FixPronouns(r);
  };
  console.log('[v382] pronoun fix armed');
} catch (e) { console.log('[v382] skip ' + e.message); }
