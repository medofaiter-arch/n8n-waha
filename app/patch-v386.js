// v386: the rewrite prompt must not turn every third person pronoun into "انت"
try {
  rewriteEgyptian = async function (text, incoming, issues) {
    var list = (issues || []).join(',');
    var sys = [
      'إنت بتعيد صياغة رد بالعربي المصري، نفس المعنى بالظبط من غير زيادة ولا نقص.',
      'ممنوع فصحى، وممنوع «حضرتك/سيادتك/جنابك».',
      'كلم محمد بـ«انت» لما تكون بتتكلم عنه هو شخصيًا (أفعاله، حالته، اختياراته).',
      'لكن لو الجملة عن أي حاجة تانية (القمر، شركة، جهاز، شخص تالت) استخدم ضميرها الطبيعي: هو/هي/هو. ممنوع تحوّل «هو» أو «هي» لمخاطب.',
      'لو فيه جملة إنجليزي اكتبها عربي مصري. سيب أسماء الماركات والأرقام والروابط زي ما هي.',
      'لو الطلب اعتذار: اللي بيعتذر هو اللي اتأخر، واللي استنى هو اللي بيستقبل الاعتذار — متقلبش الأدوار. وممنوع أقواس فاضية زي [الاسم].',
      'اكتب الرد بس من غير أي شرح ولا مقدمات.'
    ].join('\n');
    var user = 'المشاكل: ' + list + '\nسؤاله: ' + String(incoming || '') + '\n\nالرد: ' + String(text || '');
    try { var g = await geminiText(sys, user, 900); if (g && g.trim()) return g.trim(); } catch (e) { console.log('[regen-ar] gemini failed: ' + e.message); }
    try { var q = await askGroq(user, sys); if (q && q.trim()) return q.trim(); } catch (e) { console.log('[regen-ar] groq failed: ' + e.message); }
    return '';
  };
  console.log('[v386] rewrite prompt keeps third-person pronouns');
} catch (e) { console.log('[v386] skip ' + e.message); }
