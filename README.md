# MindSpace

ملاحظات ملوّنة وبسيطة للاستخدام اليومي في العمل والمنزل. اكتب ملاحظة أو قائمة مهام، لوّنها، صنّفها، وضع تذكيرًا عليها. الواجهة بالعربية افتراضيًا، والإنجليزية متاحة من الإعدادات.

Simple, colorful notes for everyday use at work and at home. The interface is in Arabic (right to left) by default; English is one click away in Settings.

**Open it:** <https://tasnimzaid.github.io/mindspace/>

## الميزات

| | |
|---|---|
| ملاحظات وقوائم مهام | اكتب نصًا عاديًا أو حوّل الملاحظة إلى قائمة مهام بخانات تأشير. اضغط Enter لعنصر جديد. |
| ألوان | تسعة ألوان هادئة لتمييز الملاحظات بنظرة واحدة. |
| تثبيت | ثبّت الملاحظات المهمة لتبقى في أعلى الصفحة. |
| تصنيفات | «العمل» و«المنزل» جاهزان، وأضف ما تشاء من «تعديل التصنيفات». |
| تذكيرات | لاحقًا اليوم، غدًا، الأسبوع القادم أو أي وقت تختاره. يظهر التذكير داخل الصفحة وكإشعار من المتصفح. |
| صور | أضف صورة إلى أي ملاحظة (تُصغَّر تلقائيًا لتوفير المساحة). |
| بحث | يبحث في العناوين والنصوص والقوائم والتصنيفات، ويتجاهل الفروق مثل ة/ه وأ/ا والتشكيل. |
| تصفية وعرض | اعرض القوائم فقط أو التذكيرات أو الصور، بشكل شبكة أو قائمة. |
| أرشيف وسلة محذوفات | الأرشفة تُخفي الملاحظة دون حذفها، والمحذوفات تُمسح نهائيًا بعد 30 يومًا. |
| وضع داكن | حسب الجهاز أو فاتح أو داكن. |
| هاتف وحاسوب | تصميم يناسب الشاشات الصغيرة والكبيرة. |

## Features

Notes and checklists, nine colors, pinning, labels (Work and Home to start), reminders with browser notifications, images, search that understands Arabic spelling variants, filters, grid and list views, archive, trash (emptied after 30 days), light and dark themes, and a layout that works on phones.

## الخصوصية · Privacy

لا يوجد خادم ولا حساب. تُحفظ ملاحظاتك في متصفحك على هذا الجهاز فقط. استخدم **الإعدادات ← تصدير نسخة احتياطية** لحفظ نسخة، و**استيراد** لنقلها إلى جهاز آخر.

There is no server and no account. Notes stay in this browser on this device. Use **Settings → Export backup** to keep a copy and **Import backup** to move it to another device.

## اختصارات لوحة المفاتيح · Keyboard

| Keys | Action |
|---|---|
| `N` | ملاحظة جديدة · New note |
| `/` | البحث · Search |
| `Esc` | إغلاق الملاحظة · Close the note |
| `Ctrl Enter` | حفظ وإغلاق · Save and close |

## Run it locally

It is a static site with no build step. Serve the folder with any static server, for example:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from disk won't work, because browsers block JavaScript modules on `file://`.

## Built with

Plain HTML, CSS and JavaScript modules. Notes are kept in `localStorage` and images in IndexedDB. Fonts: IBM Plex Sans Arabic and Inter.

Notes written in the first version of MindSpace are carried over automatically the first time this version opens.

Made with the help of Claude.

## License

[MIT](LICENSE). You're free to use, change and share this code, as long as the license notice stays with it.
