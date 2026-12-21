// First-visit sample notes for work and home, in the interface language.

const SEEDS = {
  ar: [
    { title: 'مهام اليوم في العمل', color: 'blue', labels: ['work'], pinned: true,
      items: [['الرد على رسائل العملاء', false], ['تجهيز العرض لاجتماع الساعة 2', false], ['إرسال التقرير الأسبوعي', true], ['حجز قاعة الاجتماعات ليوم الخميس', false]] },
    { title: 'قائمة المشتريات', color: 'sand', labels: ['home'], pinned: true,
      items: [['حليب', false], ['بيض', false], ['خبز', true], ['بندورة', false], ['زيت زيتون', false], ['قهوة', false]] },
    { title: 'دفع فاتورة الكهرباء', color: 'coral', labels: ['home'], reminder: 'tomorrow9',
      text: 'آخر موعد يوم 28 من الشهر.\nرقم الحساب موجود على الفاتورة السابقة.' },
    { title: 'ملاحظات اجتماع الاثنين', color: 'lilac', labels: ['work'],
      text: 'تأجيل الإطلاق إلى الشهر القادم.\nسارة مسؤولة عن الصفحة الرئيسية الجديدة.\nالمتابعة مع فريق التصميم يوم الأربعاء.' },
    { title: 'أفكار لعطلة نهاية الأسبوع', color: 'green', labels: ['home'],
      text: 'نزهة في الحديقة إذا كان الجو جميلًا، وزيارة جدتي مساء الجمعة، وتجربة المخبز الجديد على الزاوية.' },
    { title: 'هدية عيد ميلاد أمي', color: 'pink', labels: ['home'],
      items: [['وشاح', false], ['كتاب طبخ', false], ['نبتة للشرفة', false]] },
    { title: 'واي فاي الضيوف', color: 'mint', labels: ['home'],
      text: 'اسم الشبكة: Home-Guest\nكلمة المرور مكتوبة على باب الثلاجة.' },
    { title: 'للقراءة لاحقًا', color: 'default', labels: ['work'],
      text: 'مقال عن كتابة رسائل بريد قصيرة وواضحة.\nدورة مجانية في جداول البيانات.' },
  ],
  en: [
    { title: 'Today at work', color: 'blue', labels: ['work'], pinned: true,
      items: [['Reply to client emails', false], ['Prepare slides for the 2 pm meeting', false], ['Send the weekly report', true], ['Book the meeting room for Thursday', false]] },
    { title: 'Shopping list', color: 'sand', labels: ['home'], pinned: true,
      items: [['Milk', false], ['Eggs', false], ['Bread', true], ['Tomatoes', false], ['Olive oil', false], ['Coffee', false]] },
    { title: 'Pay the electricity bill', color: 'coral', labels: ['home'], reminder: 'tomorrow9',
      text: 'Due on the 28th.\nThe account number is on the last bill.' },
    { title: 'Monday meeting notes', color: 'lilac', labels: ['work'],
      text: 'Launch moved to next month.\nSara owns the new homepage.\nFollow up with design on Wednesday.' },
    { title: 'Ideas for the weekend', color: 'green', labels: ['home'],
      text: 'Picnic in the park if the weather is nice, visit grandma on Friday evening, and try the new bakery on the corner.' },
    { title: 'Mum’s birthday gift', color: 'pink', labels: ['home'],
      items: [['Scarf', false], ['Cookbook', false], ['Plant for the balcony', false]] },
    { title: 'Guest Wi‑Fi', color: 'mint', labels: ['home'],
      text: 'Network: Home-Guest\nThe password is on the fridge door.' },
    { title: 'Read later', color: 'default', labels: ['work'],
      text: 'An article on writing short, clear emails.\nA free course on spreadsheets.' },
  ],
};

export function seedNotes(lang, uid) {
  const now = Date.now();
  const tomorrow9 = new Date();
  tomorrow9.setDate(tomorrow9.getDate() + 1);
  tomorrow9.setHours(9, 0, 0, 0);
  const list = SEEDS[lang] || SEEDS.ar;
  return list.map((s, i) => {
    const created = now - (i + 1) * 3 * 3600000;
    return {
      id: uid(),
      title: s.title,
      text: s.text || '',
      items: s.items ? s.items.map(([text, done]) => ({ id: uid(), text, done })) : null,
      color: s.color,
      labels: s.labels,
      pinned: !!s.pinned,
      archived: false,
      trashedAt: null,
      reminder: s.reminder === 'tomorrow9' ? tomorrow9.getTime() : null,
      reminderFired: false,
      imageId: null,
      createdAt: created,
      updatedAt: created,
    };
  });
}
