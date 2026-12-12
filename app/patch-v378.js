// v378: command matching is whole-message only (anchored, max 4 words) with an explicit verb+object.
// The old keywordIntent matched a word anywhere in the sentence, so «إزاي لقاحات mRNA بتشتغل؟» became a status command.
try {
  keywordIntent = function (nt) {
    var s = String(nt == null ? '' : nt).replace(/\s+/g, ' ').trim();
    if (!s) return null;
    var words = s.split(' ').filter(Boolean).length;
    if (words > 4) return null;
    var hit = null;
    if (/^(اقفل|قفل|بطّل|بطل|وقف) (ال)?(مجموعات|مجموعه|مجموعة|جروب|جروپ|الجروبات)$/.test(s)) hit = 'group_off';
    else if (/^(شغّل|شغل|فعّل|فعل|فتح) (ال)?(مجموعات|مجموعه|مجموعة|جروب|جروپ|الجروبات)$/.test(s)) hit = 'group_on';
    else if (/^(قولي|اعرض|ايه|إيه|كام|عندك) (ال)?(مجموعات|جروبات)( عندك)?$/.test(s)) hit = 'group_list';
    else if (/^(انت شغال|إنت شغال|انت شغاله|إنت شغاله|الخدمه شغاله|الخدمة شغالة|الحاله|حالتك|status|ايه حالتك|إيه حالتك)$/.test(s)) hit = 'status';
    else if (/^(شغل|شغّل|فعّل|فعل|ابدأ) (ال)?(خدمه|خدمة|رد|ردود|تلقائي|تلقائى)$/.test(s)) hit = 'start';
    else if (/^(اقفل|قفل|وقف|بطّل|بطل) (ال)?(خدمه|خدمة|رد|ردود|تلقائي|تلقائى)$/.test(s)) hit = 'stop';
    if (hit) { try { audit('cmd', s.slice(0, 80), 'cmd_kw', hit).catch(function () {}); } catch (e) {} }
    return hit;
  };
  console.log('[v378] command matching is whole-message only');
} catch (e) { console.log('[v378] skip ' + e.message); }
