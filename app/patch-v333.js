// ===== v333: اختبار عزل الملخصات =====
console.log('[app] build: v333-sumtest');
async function v333SumTest(chatId, topic, n) {
  const A = {
    food: ['المكرونة بالصلصة', 'الطماطم والثوم', 'الطبخ في البيت', 'وصفة الكشري', 'الملوخية', 'سلطة الخيار', 'شوربة العدس', 'المكرونة بالبشاميل', 'الفراخ المشوية', 'الحلويات'],
    car: ['زيت المحرك', 'تيل الفرامل', 'صوت الموتور', 'الكاوتش', 'البطارية', 'الردياتير', 'الفتيس', 'الصيانة الدورية', 'البنزين', 'الميكانيكي'],
  };
  const list = A[topic] || A.food;
  const other = topic === 'car' ? 'الطبخ والمكرونة' : 'المحرك والفرامل';
  let ins = 0;
  for (let i = 0; i < Number(n || 20); i++) {
    const line = list[i % list.length];
    await pool.query('insert into messages (chat_id, role, content) values ($1,$2,$3),($1,$4,$5)', [chatId, 'user', 'بقولك على ' + line + ' رقم ' + (i + 1) + ' — إيه رأيك؟', 'assistant', 'تمام، ' + line + ' موضوع مهم، خلينا نكمل فيه.']);
    ins += 2;
  }
  const before = String(await v331SummaryFor(chatId));
  const rows = (await pool.query('select count(*)::int n from messages where chat_id=$1', [chatId])).rows[0].n;
  await pool.query('insert into chat_summaries (chat_id, summary, msg_count, updated_at) values ($1,$2,0,now()) on conflict (chat_id) do update set msg_count=0', [chatId, before || '-']);
  await v331Build(chatId);
  const after = String(await v331SummaryFor(chatId));
  return { chat: chatId, topic: topic, inserted: ins, total: rows, summary: after };
}
