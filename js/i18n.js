// Interface text in Arabic (default) and English, with plural rules and date formatting.

const DICT = {
  ar: {
    appName: 'MindSpace',
    skip: 'انتقل إلى الملاحظات',
    menu: 'القائمة',
    allNotes: 'كل الملاحظات',
    reminders: 'التذكيرات',
    labels: 'التصنيفات',
    editLabels: 'تعديل التصنيفات',
    archive: 'الأرشيف',
    trash: 'سلة المحذوفات',
    labelWork: 'العمل',
    labelHome: 'المنزل',
    savedLocally: 'ملاحظاتك محفوظة في هذا المتصفح فقط.',
    search: 'ابحث في الملاحظات والتصنيفات',
    remindersToday: { zero: 'لا تذكيرات اليوم', one: 'تذكير واحد اليوم', two: 'تذكيران اليوم', few: '{n} تذكيرات اليوم', many: '{n} تذكيرًا اليوم', other: '{n} تذكير اليوم' },
    settings: 'الإعدادات',
    newNote: 'ملاحظة جديدة',
    notesCount: { zero: 'لا توجد ملاحظات', one: 'ملاحظة واحدة', two: 'ملاحظتان', few: '{n} ملاحظات', many: '{n} ملاحظة', other: '{n} ملاحظة' },
    filter: 'تصفية',
    filterAll: 'كل الملاحظات',
    filterLists: 'قوائم المهام',
    filterReminders: 'فيها تذكير',
    filterImages: 'فيها صورة',
    gridView: 'عرض شبكي',
    listView: 'عرض قائمة',
    pinned: 'المثبّتة',
    others: 'الأخرى',
    upcoming: 'القادمة',
    past: 'السابقة',
    emptyAll: 'لا شيء هنا بعد. اضغط «ملاحظة جديدة» لكتابة أول ملاحظة.',
    emptyLabel: 'لا توجد ملاحظات بهذا التصنيف بعد.',
    emptyReminders: 'تظهر هنا الملاحظات التي فيها تذكير.',
    emptyArchive: 'تبقى الملاحظات المؤرشفة هنا بعيدًا عن الطريق.',
    emptyTrash: 'السلة فارغة.',
    emptySearch: 'لا توجد ملاحظات تطابق «{q}».',
    emptyFilter: 'لا توجد ملاحظات تطابق هذه التصفية.',
    trashHint: 'تُحذف الملاحظات من السلة نهائيًا بعد 30 يومًا.',
    emptyTrashBtn: 'إفراغ السلة',
    emptyTrashConfirm: 'حذف كل الملاحظات في السلة نهائيًا؟',
    cantUndo: 'لا يمكن التراجع عن ذلك.',
    remind: 'ذكّرني',
    color: 'لون الملاحظة',
    addImage: 'إضافة صورة',
    removeImage: 'إزالة الصورة',
    archiveNote: 'أرشفة',
    unarchiveNote: 'إلغاء الأرشفة',
    deleteNote: 'حذف',
    restoreNote: 'استعادة',
    deleteForever: 'حذف نهائي',
    pin: 'تثبيت',
    unpin: 'إلغاء التثبيت',
    labelsBtn: 'التصنيفات',
    checklist: 'قائمة مهام',
    titlePh: 'العنوان',
    bodyPh: 'اكتب ملاحظة…',
    itemPh: 'عنصر',
    addItem: 'إضافة عنصر',
    removeItem: 'حذف العنصر',
    checkedCount: { one: 'عنصر واحد مكتمل', two: 'عنصران مكتملان', few: '{n} عناصر مكتملة', many: '{n} عنصرًا مكتملًا', other: '{n} عنصر مكتمل' },
    moreItems: '+{n} أخرى',
    done: 'تم',
    close: 'إغلاق',
    edited: 'آخر تعديل: {when}',
    laterToday: 'لاحقًا اليوم',
    tomorrow: 'غدًا',
    nextWeek: 'الأسبوع القادم',
    pickDateTime: 'اختر التاريخ والوقت',
    save: 'حفظ',
    removeReminder: 'إزالة التذكير',
    todayAt: 'اليوم، {time}',
    tomorrowAt: 'غدًا، {time}',
    yesterdayAt: 'أمس، {time}',
    dateAt: '{date}، {time}',
    justNow: 'الآن',
    colors: { default: 'بدون لون', blue: 'سماوي', sand: 'رملي', green: 'أخضر', pink: 'وردي', lilac: 'بنفسجي', coral: 'مرجاني', mint: 'نعناعي', gray: 'رمادي' },
    noteArchived: 'أُرشفت الملاحظة',
    noteUnarchived: 'أُعيدت الملاحظة من الأرشيف',
    noteTrashed: 'نُقلت الملاحظة إلى السلة',
    noteRestored: 'استُعيدت الملاحظة',
    noteDeleted: 'حُذفت الملاحظة نهائيًا',
    trashEmptied: 'أُفرغت السلة',
    undo: 'تراجع',
    open: 'فتح',
    emptyDiscarded: 'لم تُحفظ الملاحظة لأنها فارغة',
    reminderSet: 'سيصلك تذكير {when}',
    reminderFired: 'تذكير: {title}',
    untitled: 'ملاحظة بلا عنوان',
    emptyNote: 'ملاحظة فارغة',
    trashedReadonly: 'استعد الملاحظة لتتمكن من تعديلها.',
    imageFailed: 'تعذّرت إضافة الصورة. جرّب ملف JPG أو PNG.',
    storageFull: 'مساحة التخزين ممتلئة. صدّر نسخة احتياطية ثم احذف بعض الملاحظات أو الصور.',
    newLabelPh: 'تصنيف جديد',
    add: 'إضافة',
    deleteLabel: 'حذف التصنيف',
    renameLabel: 'اسم التصنيف',
    deleteLabelConfirm: 'حذف التصنيف «{name}»؟',
    deleteLabelDesc: 'تبقى الملاحظات كما هي، ويُزال التصنيف عنها فقط.',
    labelExists: 'يوجد تصنيف بالاسم «{name}» مسبقًا.',
    noLabels: 'لا توجد تصنيفات بعد.',
    labelSearchPh: 'ابحث عن تصنيف أو أنشئ واحدًا',
    createLabel: 'إنشاء «{name}»',
    language: 'اللغة',
    appearance: 'المظهر',
    themeSystem: 'حسب الجهاز',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    backup: 'النسخ الاحتياطي',
    backupDesc: 'تُحفظ ملاحظاتك في هذا المتصفح فقط. صدّر نسخة احتياطية للاحتفاظ بنسخة منها أو لنقلها إلى جهاز آخر.',
    exportBackup: 'تصدير نسخة احتياطية',
    importBackup: 'استيراد نسخة احتياطية',
    importConfirm: 'استبدال الملاحظات في هذا المتصفح بالنسخة الاحتياطية؟',
    importDesc: 'ستحل ملاحظات الملف محل كل الملاحظات الموجودة هنا الآن.',
    replace: 'استبدال',
    importDone: 'تم استيراد النسخة الاحتياطية',
    importFailed: 'هذا الملف ليس نسخة احتياطية من MindSpace.',
    exportDone: 'حُفظت النسخة الاحتياطية في مجلد التنزيلات',
    startOver: 'البدء من جديد',
    deleteAll: 'حذف كل الملاحظات',
    deleteAllConfirm: 'حذف كل الملاحظات والتصنيفات والصور في هذا المتصفح؟',
    deleteAllDesc: 'لا يمكن التراجع عن ذلك. صدّر نسخة احتياطية أولًا إن أردت الاحتفاظ بها.',
    deleteAllBtn: 'حذف كل شيء',
    allDeleted: 'حُذفت كل الملاحظات',
    cancel: 'إلغاء',
    shortcuts: 'اختصارات لوحة المفاتيح',
    scNew: 'ملاحظة جديدة',
    scSearch: 'البحث',
    scClose: 'إغلاق الملاحظة',
    noteOptions: 'خيارات الملاحظة',
    recipes: 'الوصفات',
    recipe: 'وصفة',
    newRecipe: 'وصفة جديدة',
    recipesCount: { zero: 'لا توجد وصفات', one: 'وصفة واحدة', two: 'وصفتان', few: '{n} وصفات', many: '{n} وصفة', other: '{n} وصفة' },
    emptyRecipes: 'احفظ وصفاتك هنا: المكوّنات وطريقة التحضير ورابط فيديو من يوتيوب. اضغط «وصفة جديدة» للبدء.',
    recipeTitlePh: 'اسم الوصفة',
    ingredients: 'المكوّنات',
    ingredientPh: 'مكوّن',
    addIngredient: 'إضافة مكوّن',
    method: 'طريقة التحضير',
    methodPh: 'اكتب خطوات التحضير…',
    video: 'فيديو يوتيوب',
    addVideo: 'رابط يوتيوب',
    videoPh: 'الصق رابط الفيديو هنا',
    videoInvalid: 'هذا ليس رابط فيديو من يوتيوب.',
    videoAdded: 'أُضيف الفيديو إلى الملاحظة',
    removeVideo: 'إزالة الفيديو',
    playVideo: 'تشغيل الفيديو',
    openYouTube: 'فتح في يوتيوب',
    filterVideos: 'فيها فيديو',
    byDay: 'حسب الأيام',
    days: 'الأيام',
    daysTitle: 'أيام الأسبوع',
    everyDay: 'كل يوم',
    removeDays: 'إزالة الأيام',
    todayDay: 'اليوم · {day}',
    tomorrowDay: 'غدًا · {day}',
    emptyDays: 'اختر يومًا أو أكثر لأي ملاحظة من زر التقويم، فتظهر هنا مرتبة حسب أيام الأسبوع.',
    nothingToday: 'لا شيء لليوم.',
    listSep: '، ',
    appSection: 'التطبيق',
    installDesc: 'ثبّت MindSpace على جهازك ليفتح من الشاشة الرئيسية كتطبيق، ويعمل حتى دون إنترنت.',
    installBtn: 'تثبيت التطبيق',
    installIos: 'على iPhone أو iPad: افتح الموقع في Safari، واضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».',
    iosStorageNote: 'يحفظ التطبيق على iPhone ملاحظاته منفصلة عن Safari، فانقلها إليه بالنسخة الاحتياطية.',
    installOther: 'افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
    installedNote: 'أنت تستخدم MindSpace كتطبيق مثبّت على هذا الجهاز.',
    appInstalled: 'ثُبّت MindSpace على جهازك',
  },
  en: {
    appName: 'MindSpace',
    skip: 'Skip to notes',
    menu: 'Menu',
    allNotes: 'All notes',
    reminders: 'Reminders',
    labels: 'Labels',
    editLabels: 'Edit labels',
    archive: 'Archive',
    trash: 'Trash',
    labelWork: 'Work',
    labelHome: 'Home',
    savedLocally: 'Your notes are saved in this browser only.',
    search: 'Search notes and labels',
    remindersToday: { zero: 'No reminders today', one: '1 reminder today', other: '{n} reminders today' },
    settings: 'Settings',
    newNote: 'New note',
    notesCount: { zero: 'No notes', one: '1 note', other: '{n} notes' },
    filter: 'Filter',
    filterAll: 'All notes',
    filterLists: 'Checklists',
    filterReminders: 'With a reminder',
    filterImages: 'With an image',
    gridView: 'Grid view',
    listView: 'List view',
    pinned: 'Pinned',
    others: 'Others',
    upcoming: 'Upcoming',
    past: 'Past',
    emptyAll: 'Nothing here yet. Press “New note” to write your first note.',
    emptyLabel: 'No notes with this label yet.',
    emptyReminders: 'Notes with a reminder show up here.',
    emptyArchive: 'Archived notes stay here, out of the way.',
    emptyTrash: 'Trash is empty.',
    emptySearch: 'No notes match “{q}”.',
    emptyFilter: 'No notes match this filter.',
    trashHint: 'Notes in the trash are deleted forever after 30 days.',
    emptyTrashBtn: 'Empty trash',
    emptyTrashConfirm: 'Delete all notes in the trash forever?',
    cantUndo: 'This can’t be undone.',
    remind: 'Remind me',
    color: 'Note color',
    addImage: 'Add image',
    removeImage: 'Remove image',
    archiveNote: 'Archive',
    unarchiveNote: 'Unarchive',
    deleteNote: 'Delete',
    restoreNote: 'Restore',
    deleteForever: 'Delete forever',
    pin: 'Pin',
    unpin: 'Unpin',
    labelsBtn: 'Labels',
    checklist: 'Checklist',
    titlePh: 'Title',
    bodyPh: 'Write a note…',
    itemPh: 'List item',
    addItem: 'Add item',
    removeItem: 'Remove item',
    checkedCount: { one: '1 checked item', other: '{n} checked items' },
    moreItems: '+{n} more',
    done: 'Done',
    close: 'Close',
    edited: 'Edited {when}',
    laterToday: 'Later today',
    tomorrow: 'Tomorrow',
    nextWeek: 'Next week',
    pickDateTime: 'Pick date and time',
    save: 'Save',
    removeReminder: 'Remove reminder',
    todayAt: 'Today, {time}',
    tomorrowAt: 'Tomorrow, {time}',
    yesterdayAt: 'Yesterday, {time}',
    dateAt: '{date}, {time}',
    justNow: 'just now',
    colors: { default: 'No color', blue: 'Sky', sand: 'Sand', green: 'Leaf', pink: 'Rose', lilac: 'Lilac', coral: 'Coral', mint: 'Mint', gray: 'Stone' },
    noteArchived: 'Note archived',
    noteUnarchived: 'Note moved out of the archive',
    noteTrashed: 'Note moved to the trash',
    noteRestored: 'Note restored',
    noteDeleted: 'Note deleted forever',
    trashEmptied: 'Trash emptied',
    undo: 'Undo',
    open: 'Open',
    emptyDiscarded: 'Empty note not saved',
    reminderSet: 'You’ll be reminded {when}',
    reminderFired: 'Reminder: {title}',
    untitled: 'Untitled note',
    emptyNote: 'Empty note',
    trashedReadonly: 'Restore this note to edit it.',
    imageFailed: 'Couldn’t add that image. Try a JPG or PNG file.',
    storageFull: 'Storage is full. Export a backup, then delete some notes or images.',
    newLabelPh: 'New label',
    add: 'Add',
    deleteLabel: 'Delete label',
    renameLabel: 'Label name',
    deleteLabelConfirm: 'Delete the label “{name}”?',
    deleteLabelDesc: 'Notes keep their content. Only the label is removed from them.',
    labelExists: 'There’s already a label called “{name}”.',
    noLabels: 'No labels yet.',
    labelSearchPh: 'Find or create a label',
    createLabel: 'Create “{name}”',
    language: 'Language',
    appearance: 'Appearance',
    themeSystem: 'Match device',
    themeLight: 'Light',
    themeDark: 'Dark',
    backup: 'Backup',
    backupDesc: 'Your notes are saved in this browser only. Export a backup to keep a copy or to move your notes to another device.',
    exportBackup: 'Export backup',
    importBackup: 'Import backup',
    importConfirm: 'Replace the notes in this browser with the backup?',
    importDesc: 'The notes in the file will take the place of every note here now.',
    replace: 'Replace',
    importDone: 'Backup imported',
    importFailed: 'That file isn’t a MindSpace backup.',
    exportDone: 'Backup saved to your downloads',
    startOver: 'Start over',
    deleteAll: 'Delete all notes',
    deleteAllConfirm: 'Delete all notes, labels and images in this browser?',
    deleteAllDesc: 'This can’t be undone. Export a backup first if you want to keep them.',
    deleteAllBtn: 'Delete everything',
    allDeleted: 'All notes deleted',
    cancel: 'Cancel',
    shortcuts: 'Keyboard shortcuts',
    scNew: 'New note',
    scSearch: 'Search',
    scClose: 'Close a note',
    noteOptions: 'Note options',
    recipes: 'Recipes',
    recipe: 'Recipe',
    newRecipe: 'New recipe',
    recipesCount: { zero: 'No recipes', one: '1 recipe', other: '{n} recipes' },
    emptyRecipes: 'Keep your recipes here: ingredients, method and a YouTube video. Press “New recipe” to start.',
    recipeTitlePh: 'Recipe name',
    ingredients: 'Ingredients',
    ingredientPh: 'Ingredient',
    addIngredient: 'Add ingredient',
    method: 'Method',
    methodPh: 'Write the steps…',
    video: 'YouTube video',
    addVideo: 'YouTube link',
    videoPh: 'Paste the video link here',
    videoInvalid: 'That isn’t a YouTube video link.',
    videoAdded: 'Video added to the note',
    removeVideo: 'Remove video',
    playVideo: 'Play video',
    openYouTube: 'Open on YouTube',
    filterVideos: 'With a video',
    byDay: 'By day',
    days: 'Days',
    daysTitle: 'Days of the week',
    everyDay: 'Every day',
    removeDays: 'Remove days',
    todayDay: 'Today · {day}',
    tomorrowDay: 'Tomorrow · {day}',
    emptyDays: 'Pick one or more days for a note with the calendar button and it shows up here, sorted by day of the week.',
    nothingToday: 'Nothing for today.',
    listSep: ', ',
    appSection: 'App',
    installDesc: 'Install MindSpace to open it from your home screen like an app, even without internet.',
    installBtn: 'Install the app',
    installIos: 'On iPhone or iPad: open the site in Safari, tap Share, then “Add to Home Screen”.',
    iosStorageNote: 'On iPhone the installed app keeps its notes separate from Safari, so move them over with a backup.',
    installOther: 'Open the browser menu (⋮) and choose “Install app” or “Add to Home screen”.',
    installedNote: 'You’re using MindSpace as an installed app on this device.',
    appInstalled: 'MindSpace is installed',
  },
};

export const LANGS = [
  { id: 'ar', label: 'العربية' },
  { id: 'en', label: 'English' },
];

let lang = 'ar';
const rules = {};
const cache = {};

export const getLang = () => lang;
export const isRtl = () => lang === 'ar';
// Arabic text with Western digits reads well for times and dates in Jordan and the Gulf.
export const locale = () => (lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB');

export function setLang(l) {
  lang = l === 'en' ? 'en' : 'ar';
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const k of Object.keys(cache)) delete cache[k];
}

const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
const num = (n) => fmt('num', () => new Intl.NumberFormat(locale())).format(n);

export function t(key, vars = {}) {
  let s = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (typeof s === 'object') s = s.other ?? key;
  return fill(s, vars);
}

/** Plural-aware text: forms keyed by Intl.PluralRules categories, plus an optional zero form. */
export function tn(key, n, vars = {}) {
  const forms = DICT[lang][key] ?? DICT.en[key];
  if (typeof forms === 'string') return fill(forms, { n: num(n), ...vars });
  rules[lang] ??= new Intl.PluralRules(lang);
  const cat = n === 0 && forms.zero ? 'zero' : rules[lang].select(n);
  return fill(forms[cat] ?? forms.other, { n: num(n), ...vars });
}

export const colorName = (id) => (DICT[lang].colors ?? DICT.en.colors)[id] ?? id;

/* ---------- dates ---------- */
function fmt(name, make) {
  return (cache[name] ??= make());
}
const timeFmt = () => fmt('time', () => new Intl.DateTimeFormat(locale(), { hour: 'numeric', minute: '2-digit' }));
const DAY = 86400000;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function clockParts(d = new Date()) {
  return {
    time: timeFmt().format(d),
    date: fmt('clockDate', () => new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' })).format(d),
  };
}

/** "Today, 9:00", "Tomorrow, 18:00", "Thu 24 Dec, 9:00". */
export function fmtWhen(ts) {
  const d = new Date(ts);
  const now = new Date();
  const days = Math.round((startOfDay(d) - startOfDay(now)) / DAY);
  const time = timeFmt().format(d);
  if (days === 0) return t('todayAt', { time });
  if (days === 1) return t('tomorrowAt', { time });
  if (days === -1) return t('yesterdayAt', { time });
  const opts = { day: 'numeric', month: 'short' };
  if (Math.abs(days) < 7) opts.weekday = 'short';
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  const date = fmt(`date-${JSON.stringify(opts)}`, () => new Intl.DateTimeFormat(locale(), opts)).format(d);
  return t('dateAt', { date, time });
}

/** "just now", "5 minutes ago", or a date. */
export function fmtAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 45000) return t('justNow');
  const rtf = fmt('rtf', () => new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }));
  if (diff < 3600000) return rtf.format(-Math.round(diff / 60000), 'minute');
  if (diff < 86400000) return rtf.format(-Math.round(diff / 3600000), 'hour');
  return fmtWhen(ts);
}

/* ---------- days of the week (0 = Sunday, as in Date.getDay) ---------- */
/** Arabic weeks here start on Saturday; English ones on Monday. */
export const weekOrder = () => (lang === 'ar' ? [6, 0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 0]);
export function dayName(d, style = 'long') {
  // 4 January 2026 was a Sunday.
  return fmt(`wd-${style}`, () => new Intl.DateTimeFormat(locale(), { weekday: style })).format(new Date(2026, 0, 4 + d));
}
/** "Every day", or the days in week order: "Sun, Tue" / "الأحد، الثلاثاء". */
export function fmtDays(days) {
  const set = new Set(days || []);
  if (set.size === 7) return t('everyDay');
  return weekOrder().filter((d) => set.has(d)).map((d) => dayName(d, lang === 'ar' ? 'long' : 'short')).join(t('listSep'));
}

/** Loose matching for search: case, Arabic diacritics and letter variants don't matter. */
export function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}
