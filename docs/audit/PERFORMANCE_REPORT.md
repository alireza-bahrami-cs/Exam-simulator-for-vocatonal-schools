# گزارش کارایی و آمادگی میزبانی (Performance & Hosting Report)

> **منبع اندازه‌گیری‌ها:** اجرای واقعی `npm run build` (`vite build`)، بررسی اندازه پوشه‌ها با `du -sh` و تحلیل مسیرهای داغ در کد سرور و کلاینت.

## ۱. اندازه‌گیری واقعی بسته فرانت‌اند (Vite 8.4.6 Build)

زمان بیلد کامل: **`495ms`** (`1682 modules transformed`).

| فایل خروجی (`dist/`) | حجم خام | حجم Gzip | توضیح |
|---|---|---|---|
| `assets/index-Dy_UMWzw.js` | **`512.78 kB`** | `150.14 kB` | **بالاتر از آستانه هشدار 500 kB** (هشدار واقعی Vite) |
| `assets/pooyandegan_logo_mark_*.jpg` | `254.72 kB` | — | یک لوگوی کوچک با فرمت JPEG حجیم؛ با WebP/SVG می‌تواند زیر `15–25 kB` باشد |
| `assets/AdminView-B-ioIUVv.js` | `68.01 kB` | `11.73 kB` | Lazy-loaded (نقطه قوت) |
| `assets/index-Bpy_T43u.css` | `39.19 kB` | `7.88 kB` | بهینه |
| `assets/ExamRunner-BAwAIR5f.js` | `24.52 kB` | `5.62 kB` | Lazy-loaded (نقطه قوت) |
| `assets/SubjectDetailView-*.js` | `14.97 kB` | `3.51 kB` | Lazy-loaded |
| `assets/AnalyticsView-*.js` | `14.34 kB` | `3.04 kB` | Lazy-loaded |
| `assets/ExamResultView-*.js` | `10.84 kB` | `2.84 kB` | Lazy-loaded |
| `assets/MyExamsView-*.js` | `8.18 kB` | `2.13 kB` | Lazy-loaded |
| `assets/LessonReader-*.js` | `7.59 kB` | `2.24 kB` | Lazy-loaded |
| `assets/MistakesView-*.js` | `6.06 kB` | `1.97 kB` | Lazy-loaded |
| **مجموع پوشه `dist/`** | **`4.6 MB`** | — | **حدود ۳.۵ مگابایت از آن فایل اضافی/بلااستفاده است!** |

*(توجه: سهم دقیق هر کتابخانه درون `index-Dy_UMWzw.js` بدون bundle analyzer در وضعیت `UNKNOWN` است.)*

## ۲. اتلاف حجم دارایی‌ها (Asset Bloat)

| مسیر | حجم | وضعیت واقعی |
|---|---|---|
| `dist/assets/aistudio/` (کپی از `public/assets/aistudio/`) | **`1.8 MB`** | فایل‌های قدیمی سورس و دو JPEG خام — کاملاً بلااستفاده و ریسک امنیتی |
| `dist/src/assets/images/` (کپی بی‌قید توسط `vite.config.ts:15-29`) | **`1.7 MB`** | ۳ تصویر (`calm_path` 543K، `calm_study` 542K، `pooyandegan_hero_edu` 385K) هیچ importی ندارند؛ تصویر چهارم (`pooyandegan_logo_mark` 249K) هم یک‌بار دیگر با هش در `dist/assets/` هست (تکرار مضاعف!) |
| `public/assets/posters/` | `209 KB` | ۲ پوستر WebP (مناسب) |
| `public/assets/subjects/` | `26 KB` | ۲۱ کاور SVG سبک (بسیار بهینه) |

با حذف فایل‌های بلااستفاده و تبدیل لوگو به WebP/SVG، کل حجم `dist/` از `4.6 MB` به **کمتر از `~1.0 MB`** قابل کاهش است.

## ۳. گلوگاه‌های CPU، RAM و I/O مسدودکننده

1. **بازنویسی همگام کل JSON در هر درخواست تغییر (`server/store.ts:167-172`):**
   - استفاده از `JSON.stringify(db, null, 2)` + `fs.writeFileSync` + `fs.renameSync`.
   - **تشدیدشده توسط فرانت‌اند:** در `ExamRunner.tsx:91-104, 406` پاسخ کوتاه و جای خالی **بدون debounce** در هر ضربه کلید `PUT /api/exams/:attemptId/answer` می‌فرستند! یک کلاس ۳۰ نفره که هم‌زمان تایپ می‌کنند ده‌ها بازنویسی کامل دیسک در ثانیه تولید می‌کند.
2. **عملیات `crypto.scryptSync` همگام (`server/auth.ts:15, 24`):**
   - در ورود/ثبت‌نام هم‌زمان چند هنرجو، حلقه رویداد Node.js مسدود می‌شود (باید به `crypto.scrypt` ناهمگام تبدیل شود).
3. **رشد نامحدود RAM (`memoryDb` در `server/store.ts:60`):**
   - کل کاربران (شامل `guest-*`)، نشست‌ها، آزمون‌ها (همراه با کپی متن سؤالات در `details[]`) و `wrongAnswers` همگی دائماً در RAM نگهداری می‌شوند.
4. **پیمایش‌های `O(n*m)` در هر رندر داشبورد:**
   - `buildSubjectSummary` (`server.ts:146-236`) و `findQuestionLocation` (`server/store.ts:218-228`) به‌ازای هر درس/سؤال آرایه‌ها را خطی جستجو می‌کنند؛ با رشد داده‌ها به چندین هزار رکورد، CPU مصرفی افزایش می‌یابد.
5. **بارگذاری فونت از Google Fonts (`index.html:19-24`):**
   - برای هنرجویان با اینترنت محدود یا فیلترینگ احتمالی، درخواست مسدود/کند به `fonts.googleapis.com` می‌تواند اولین نمایش متن را به تأخیر بیندازد (Self-hosting فایل `woff2` بسیار پایدارتر است).
6. **کش و فشرده‌سازی در Express (`server.ts:1749-1758`):**
   - هیچ middleware فشرده‌سازی (`compression` / Brotli) یا `Cache-Control` طولانی برای فایل‌های هش‌شده `dist/assets/` تنظیم نشده است (فقط روی `/assets` یک هدر ۱ روزه در `server.ts:73-77` وجود دارد).
7. **راه‌اندازی در محیط تولید (`package.json:9`):**
   - دستور `"start": "node --import tsx server.ts"` از مترجم TypeScript در زمان اجرا استفاده می‌کند که هم مصرف RAM و زمان startup بیشتری دارد و هم به `devDependencies` وابسته است.

## ۴. ارزیابی استقرار: هاست اشتراکی (Shared Hosting) در برابر VPS

| معیار | هاست اشتراکی Node.js | VPS (مثلاً ۱–۲ vCPU، ۱–۲ GB RAM) |
|---|---|---|
| **مناسبت برای نسخه فعلی** | **ضعیف / پرریسک** — نبود `package-lock.json`، وابستگی `start` به `tsx`، بازنویسی مداوم JSON روی دیسک اشتراکی، ریسک تایم‌اوت/kill شدن پردازه | **مناسب (با اصلاحات فاز ۱)** — کنترل کامل روی نسخه Node، دیسک اختصاصی، Nginx برای gzip/TLS/caching و پشتیبانی آینده از SQLite/PostgreSQL |
| **مصرف دقیق RAM/CPU در زمان بار واقعی** | `UNKNOWN` (بنچمارک بار اجرا نشده است) | `UNKNOWN` (توصیه به تست بار با `k6`/`autocannon` پس از رفع Rate Limiting) |
| **استقرار چندسرور / کانتینری** | ناممکن با وضعیت فعلی | ناممکن تا پیش از مهاجرت از JSON محلی به PostgreSQL یا DB مرکزی |

**توصیه نهایی میزبانی:** برای زیرسرویس هنرستان، **یک VPS سبک لینوکسی همراه با Nginx (TLS + gzip/brotli + static cache + rate limiting)** و پس از انتقال بک‌اند به بیلد `esbuild`/`tsc` و SQLite/PostgreSQL بهترین و کم‌هزینه‌ترین انتخاب است.
