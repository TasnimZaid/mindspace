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
| الوصفات | قسم خاص للوصفات: المكوّنات كقائمة تأشير، وطريقة التحضير، ورابط فيديو. |
| روابط يوتيوب | أضف رابط فيديو لأي ملاحظة أو الصقه مباشرة. تظهر صورة الفيديو على البطاقة ويُشغَّل داخل الملاحظة، ويُملأ العنوان من اسم الفيديو إن كان فارغًا. |
| حسب الأيام | اختر يومًا أو أكثر من أيام الأسبوع للملاحظة إن احتاجت ذلك، وشاهد أسبوعك مرتبًا بدءًا من اليوم. |
| صور | أضف صورة إلى أي ملاحظة (تُصغَّر تلقائيًا لتوفير المساحة). |
| بحث | يبحث في العناوين والنصوص والقوائم والتصنيفات، ويتجاهل الفروق مثل ة/ه وأ/ا والتشكيل. |
| تصفية وعرض | اعرض القوائم فقط أو التذكيرات أو الصور، بشكل شبكة أو قائمة. |
| أرشيف وسلة محذوفات | الأرشفة تُخفي الملاحظة دون حذفها، والمحذوفات تُمسح نهائيًا بعد 30 يومًا. |
| وضع داكن | حسب الجهاز أو فاتح أو داكن. |
| هاتف وحاسوب | تصميم يناسب الشاشات الصغيرة والكبيرة. |

## Features

Notes and checklists, nine colors, pinning, labels (Work and Home to start), reminders with browser notifications, images, a Recipes section (ingredients, method and a video), YouTube links that play inside a note, optional days of the week with a By day view, search that understands Arabic spelling variants, filters, grid and list views, archive, trash (emptied after 30 days), light and dark themes, and a layout that works on phones.

## التثبيت على الهاتف · Install on your phone

- **أندرويد (Chrome):** افتح الموقع، ثم **الإعدادات ← تثبيت التطبيق**، أو قائمة المتصفح ⋮ ← «تثبيت التطبيق».
- **iPhone / iPad (Safari):** افتح الموقع، اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».
- **الحاسوب (Chrome / Edge):** زر التثبيت في شريط العنوان.

يفتح التطبيق المثبّت بملء الشاشة وبأيقونته الخاصة، ويعمل دون إنترنت بعد أول فتح.

**Android (Chrome):** open the site, then **Settings → Install the app**, or the browser menu ⋮ → “Install app”. **iPhone / iPad (Safari):** tap Share, then “Add to Home Screen”. **Desktop (Chrome / Edge):** the install button in the address bar. The installed app opens full screen with its own icon and works offline after the first visit. On iPhone the installed app keeps its own copy of your notes, separate from Safari: use a backup to move them over.

## الخصوصية · Privacy

لا يوجد خادم ولا حساب. تُحفظ ملاحظاتك في متصفحك على هذا الجهاز فقط. استخدم **الإعدادات ← تصدير نسخة احتياطية** لحفظ نسخة، و**استيراد** لنقلها إلى جهاز آخر.

There is no server and no account. Notes stay in this browser on this device. When you add a YouTube link, the page loads that video's thumbnail and title from YouTube; the video itself loads only when you press play (from youtube-nocookie.com). Use **Settings → Export backup** to keep a copy and **Import backup** to move it to another device.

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
