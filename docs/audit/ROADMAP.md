# نقشه راه اصلاح و توسعه (Prioritized Roadmap)

> **وضعیت:** پیشنهادی و صرفاً مستندسازی‌شده. هیچ‌یک از مراحل زیر بدون تأیید جداگانه اجرا نخواهند شد.

## فاز ۰ — اصلاحات فوری امنیت و پایداری (`CRITICAL` / `HIGH`) — ۱ تا ۳ روز

1. **[CRITICAL] حذف یا جابه‌جایی `public/assets/aistudio/`**
   - خروج تمام سورس‌های قدیمی و تصاویر خام از پوشه عمومی `public/` تا در `dist/assets/aistudio/` منتشر نشوند.
2. **[HIGH] رفع خطای `timingSafeEqual` و افزودن مدیریت خطای سراسری**
   - مقایسه `Buffer.byteLength` به‌جای `string.length` یا مقایسه هش‌های `SHA-256` دو رشته در `server.ts:432-434`.
   - افزودن error-handling middleware چهارپارامتری در Express.
3. **[HIGH] افزودن Rate Limiting و سیاست پاک‌سازی مهمان‌ها**
   - اعمال محدودیت نرخ روی `/api/auth/login`، `/api/auth/register`، `/api/auth/admin/claim` و `/api/auth/guest` (و تنظیم مشابه در Nginx).
   - پاک‌سازی دوره‌ای نشست‌های منقضی و مهمان‌های بدون آزمون.
4. **[HIGH] تکمیل اعتبارسنجی امنیتی سرور**
   - بررسی زمان انقضای آزمون در `/api/exams/:attemptId/submit` (با grace period مثلاً ۳۰ ثانیه).
   - اعتبارسنجی نوع و حداکثر طول `answer` در `/answer` و `/submit`.
   - هش کردن توکن‌های نشست قبل از ذخیره (SHA-256).
   - استفاده از `crypto.scrypt` ناهمگام به‌جای `scryptSync`.
   - سخت‌گیری بررسی `Origin` / `Host` در CSRF به‌جای پذیرش هر مقدار `X-Requested-With`.
   - الزام تنظیم `ADMIN_PASSCODE` در محیط تولید (`NODE_ENV=production`) و بستن `admin/claim`.
   - افزودن هدرهای امنیتی (`helmet` با تنظیمات مناسب iframe/CSP یا هدرهای دستی) و کاهش محدودیت سراسری `express.json` (فقط مسیر آپلود تصویر ۴ مگابایت بگیرد).
5. **[CRITICAL] محافظت از داده فعلی در برابر تخریب فایل JSON**
   - در `server/store.ts:189-191` در صورت خطای `JSON.parse` فایل خراب باید با پسوند `.corrupt.<timestamp>` پشتیبان گرفته شود و سرور با خطای صریح متوقف شود، نه اینکه با seed خالی overwrite کند!
   - افزودن **بکاپ کامل** شامل `users`, `attempts`, `wrongAnswers` و فایل‌های `uploads/` (همراه با اندپوینت Restore برای ادمین).

## فاز ۱ — کارایی، تجربه کاربری و حذف بدهی فنی (`HIGH` / `MEDIUM`) — ۴ تا ۷ روز

1. **رفع باگ‌های مستقیم موتور آزمون و UX**
   - اتصال واقعی `api.activeExam()` در `App.tsx` (بنر/پیشنهاد «ادامه آزمون نیمه‌تمام») تا وعده متن `ExamRunner.tsx:608` واقعی شود.
   - هشدار تأیید هنگام شروع آزمون جدید در صورت وجود آزمون فعال.
   - افزودن `debounce` (مثلاً ۵۰۰–۸۰۰ms) و نمایش وضعیت ذخیره/خطای شبکه در `ExamRunner.tsx:91-104`.
   - اصلاح `setInterval` تایمر و همگام‌سازی `serverTime` در پاسخ `start`/`active`.
   - استفاده از `formatAnswerForDisplay` در `MistakesView.tsx`.
   - افزودن ویرایش سؤال (`PUT /api/admin/subjects/:subjectId/units/:unitId/questions/:questionId`) و اتصال واقعی `db.exams` به `/api/exams/start`.
   - افزودن هشدار یا جلوگیری از حذف سؤال در حال استفاده، و اسنپ‌شات تاریخچه.
2. **بهینه‌سازی بیلد و دارایی‌ها**
   - حذف ۳ تصویر بلااستفاده `src/assets/images/` و بهینه‌سازی `pooyandegan_logo_mark` به WebP/SVG.
   - اصلاح `__dirname` در `vite.config.ts:22` با `import.meta.dirname`.
   - بیلد بک‌اند با `esbuild`/`tsc` و تغییر `"start"` در `package.json` به `node dist-server/server.js` (حذف وابستگی به `tsx` در تولید).
   - Self-host کردن فونت‌های `Vazirmatn` و `JetBrains Mono` (فرمت `woff2`) و افزودن `compression` + هدر کش بلندمدت برای فایل‌های هش‌شده.
   - حذف `@google/genai` اگر فعلاً از آن استفاده نمی‌شود (یا انتقال به فاز ۳).
   - پیکربندی `manualChunks` / `build.rolldownOptions` برای کاهش `index-*.js` به زیر `500 kB`.

## فاز ۲ — مهاجرت پایگاه داده و بازآرایی معماری (`CRITICAL` مقیاس‌پذیری) — ۱ تا ۲ هفته

1. **مهاجرت از JSON مسطح به SQLite (حالت WAL)** برای استقرار تک‌سرور VPS یا **PostgreSQL** (برای مقیاس‌پذیری چندسرور):
   - جدول‌های نرمال‌شده: `grades`, `categories`, `subjects`, `units`, `questions`, `lessons`, `subject_images`, `exams`, `users`, `sessions`, `attempts`, `attempt_answers`, `wrong_answers`, `audit_logs`.
   - نوشتن اسکریپت migration یک‌طرفه و برگشت‌پذیر با اعتبارسنجی کامل داده‌های موجود.
2. **شکستن Monolithها**
   - تقسیم `server.ts` به `routes/`, `services/`, `middleware/`, `validators/` (معرفی `zod`).
   - تقسیم `AdminView.tsx` به تب‌های ماژولار مستقل.
   - انتقال کدهای legacy (`src/lib/progress.ts`, `src/lib/storage.ts`, `src/types/curriculum.ts`) پس از مهاجرت تایپ `evaluate.ts` به `src/types/arena.ts`.
3. **ارتقای کیفیت و تست**
   - فعال‌سازی تدریجی `"strict": true` در `tsconfig.json`.
   - افزودن اسکریپت `npm test` در `package.json` + تست‌های یکپارچه API (احراز هویت، CSRF، شبیه‌ساز، انقضای زمان، RBAC، آپلود).
   - افزودن URL Routing (مانند React Router یا hash/history router سبک).
   - افزودن CI پایه (typecheck + test + build + audit).

## فاز ۳ — زیرساخت تصحیح هوشمند سؤالات تشریحی/انشایی (`MEDIUM` / Feature) — ۲ تا ۳ هفته

1. طراحی نوع سؤال `descriptive` همراه با `rubric` (معیارها، بارم‌بندی، پاسخ نمونه و کلیدواژه‌ها).
2. افزودن وضعیت‌های `pending_review` و `partially_graded` به `ExamAttemptRecord` و تفکیک نمره قطعی تستی از نمره پیشنهادی تشریحی.
3. پیاده‌سازی سرویس غیرهمگام (Queue/Job worker) با `@google/genai` (Structured JSON Output)، دفاع در برابر Prompt Injection، سقف هزینه/تعداد درخواست روزانه، و Timeout/Retry.
4. طراحی داشبورد بازبینی و Override دبیر در پنل ادمین با ثبت دلیل تغییر و تاریخچه (`audit_logs`).
5. ارزیابی آزمایشی دقت تصحیح روی نمونه واقعی پاسخ‌های هنرجویان پیش از فعال‌سازی عمومی.
