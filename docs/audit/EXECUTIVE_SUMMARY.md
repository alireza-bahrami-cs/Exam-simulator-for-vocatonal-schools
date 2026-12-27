# خلاصه اجرایی ممیزی فنی و محصولی — شبیه‌ساز و کمکیار آزمون هنرستان پویندگان

> **ماهیت گزارش:** ممیزی کاملاً فقط-خواندنی (Read-Only) مبتنی بر کد و رفتار واقعی مخزن. هیچ‌گونه تغییر کد، پیکربندی یا داده پایگاه‌داده انجام نشده است.

## ۱. شفاف‌سازی مهم درباره ساختار واقعی مخزن

در درخواست اولیه به پوشه `poyandegan/`، پایگاه داده `SQLite` و مستندات `AGENTS.md`، `README.md` و `TECHNICAL_AUDIT.md` اشاره شده بود. بررسی واقعی مخزن نشان می‌دهد:

- **مسیر واقعی پروژه:** ریشه مخزن (`/`) است و `package.json` مستقیماً در `/package.json` قرار دارد (پوشه `poyandegan/` وجود ندارد).
- **پایگاه داده واقعی:** سیستم **از SQLite یا ORM استفاده نمی‌کند**؛ کل داده‌ها در فایل JSON مسطح `/data/pooyandegan-db.json` نگهداری می‌شوند (`server/store.ts:56-58`) و با `JSON.stringify` همگام (Synchronous) روی دیسک بازنویسی می‌شوند.
- **مستندات فنی:** هیچ‌یک از فایل‌های `AGENTS.md`، `README.md` و `TECHNICAL_AUDIT.md` در مخزن وجود ندارند (`MISSING`).

## ۲. وضعیت واقعی سامانه در یک نگاه

| حوزه | وضعیت واقعی | ارزیابی کلیدی |
|---|---|---|
| موتور آزمون (Auto-graded) | `IMPLEMENTED` / `PARTIAL` | ۶ نوع سؤال خودکار، جداسازی پاسخ صحیح در حالت شبیه‌ساز، ذخیره لحظه‌ای و ثبت Idempotent وجود دارد؛ اما **اعتبارسنجی زمان سمت سرور** و **بازیابی آزمون فعال در کلاینت** ناقص است. |
| تصحیح هوشمند تشریحی/انشایی | `MISSING` | هیچ نوع سؤال `descriptive/essay`، روبریک، صف تصحیح یا فراخوانی LLM وجود ندارد. پکیج `@google/genai` نصب است ولی هیچ import فعالی ندارد. |
| لایه داده و ذخیره‌سازی | `CRITICAL` (بدهی معماری) | فایل JSON مسطح، بازنویسی کامل و همگام در هر کلیک/تایپ، بدون قفل هم‌زمانی، بدون ایندکس، بدون تراکنش و بازگشت بی‌صدا به داده اولیه در صورت خرابی فایل. |
| امنیت | نیازمند اصلاح فوری (`HIGH`) | رمزگذاری `scrypt`، کوکی `HttpOnly`، اعتبارسنجی magic bytes برای آپلود تصویر و عدم استفاده از `dangerouslySetInnerHTML` مثبت‌اند؛ اما **عدم Rate Limiting**، **انتشار عمومی سورس‌های قدیمی در `public/assets/aistudio/`** و **خطای احتمالی `timingSafeEqual` روی ورودی UTF-8** ریسک واقعی دارند. |
| کارایی و آمادگی استقرار | `PARTIAL` | بیلد فرانت‌اند در `495ms` انجام می‌شود؛ اما بسته اصلی `512.78 kB` است و `dist/` حدود `4.6 MB` حجم دارد (شامل ~`3.5 MB` دارایی بلااستفاده/قدیمی). اجرای تولید (`start`) به `tsx` (یک `devDependency`) وابسته است. |
| تست و کنترل کیفیت | `PARTIAL` | ۱۶ تست واحد پاس شدند (`16/16 pass`) و `tsc --noEmit` بدون خطا تمام شد؛ اما `"strict": true` در `tsconfig.json` خاموش است و هیچ تست یکپارچه API یا E2E وجود ندارد. |

## ۳. ۵ ریسک برتر سامانه

1. **`CRITICAL` — پایگاه داده JSON مسطح با بازنویسی همگام کامل (`server/store.ts:167-172` و `189-191`):** در هر تغییر (حتی هر حرف تایپ‌شده در پاسخ کوتاه)، کل فایل JSON بازنویسی می‌شود؛ هم‌زمانی چند پردازه یا خطای `JSON.parse` می‌تواند به از دست رفتن کامل داده‌ها منجر شود.
2. **`HIGH` — افشای عمومی فایل‌های قدیمی بک‌اند در `public/assets/aistudio/` (۱.۸ مگابایت):** فایل‌هایی مثل `auth_1a7180a0.ts`، `db_bbcf9f40.ts`، `package-lock_24bd9803.json` و دو تصویر خام بزرگ مستقیماً در `public/` هستند و در `dist/assets/aistudio/` برای عموم قابل دانلود می‌شوند.
3. **`HIGH` — نبود کامل Rate Limiting و انباشت بی‌قید حساب‌های مهمان (`server.ts:265-291, 359-530`):** امکان حمله brute-force روی ورود/ادمین و رشد نامحدود `db.users` و `db.sessions` (ریسک DoS دیسک و حافظه) وجود دارد.
4. **`HIGH` — نبود اجرای محدودیت زمان در سمت سرور (`server.ts:936-1070`) و پاک شدن بی‌هشدار آزمون فعال (`server.ts:814`):** ارسال پاسخ بعد از اتمام تایمر شبیه‌ساز همچنان پذیرفته و نمره‌دهی می‌شود؛ همچنین کلاینت هیچ‌وقت `/api/exams/active` را صدا نمی‌زند تا آزمون نیمه‌تمام را بازیابی کند.
5. **`HIGH` — خطای احتمالی `RangeError` در `timingSafeEqual` با ورودی UTF-8 فارسی (`server.ts:432-434`) و نبود نسخه پشتیبان کامل از کاربران/آزمون‌ها (`server.ts:1687-1705`):** مقایسه `expected.length === password.length` طول رشته را به‌جای طول بایت بررسی می‌کند؛ همچنین `/api/admin/backup` شامل کاربران و سوابق آزمون نیست.

## ۴. مهم‌ترین نقاط قوت معماری فعلی

- **امنیت پایه‌ای در نمره‌دهی و نمایش پاسخ:** کلید سؤال و پاسخ تشریحی پیش از تحویل در حالت `simulator` به کلاینت فرستاده نمی‌شود (`server.ts:115-144`) و `/api/exams/:attemptId/check` با کد `403` مسدود می‌شود (`server.ts:876-878`).
- **ثبت Idempotent آزمون:** ارسال مجدد آزمون ثبت‌شده دوباره نمره یا رکورد اشتباه تکراری نمی‌سازد (`server.ts:943-947`).
- **نرمال‌سازی دقیق فارسی/عربی:** تابع `normalizeText` (`src/lib/evaluate.ts:4-20`) حروف `ی/ي`، `ک/ك`، نیم‌فاصله، اعراب و ارقام فارسی/عربی را یکسان‌سازی می‌کند و با تست واحد پوشش داده شده است.
- **حفاظت در برابر XSS و Path Traversal:** هیچ `dangerouslySetInnerHTML`/`innerHTML` در پروژه وجود ندارد (`FormattedText.tsx` کاملاً امن است) و آپلود تصویر با بررسی magic bytes و `path.resolve + startsWith(baseDir + path.sep)` ایمن شده است (`server.ts:80-97, 311-334`).
- **سلامت وابستگی‌ها:** اسکن `bun audit` روی ۲۵۸ پکیج هیچ آسیب‌پذیری شناخته‌شده‌ای گزارش نکرد (`0 vulnerabilities`).

## ۵. نتایج بررسی‌های فقط-خواندنی (Read-Only Checks)

| دستور | نتیجه واقعی |
|---|---|
| `npx --yes tsx --test src/lib/evaluate.test.ts src/lib/progress.test.ts server/engine.test.ts` | `16 pass, 0 fail` در `547.72ms` |
| `npm run lint` (`tsc --noEmit`) | خروج موفق بدون خطا (با این قید مهم که `"strict": true` فعال نیست) |
| `npm run build` (`vite build`) | خروج موفق در `495ms`؛ هشدار `__dirname` در `vite.config.ts:22:40` و هشدار اندازه chunk بالای `500 kB` (`index-Dy_UMWzw.js`: `512.78 kB`) |
| `bun audit` | `No vulnerabilities found (checked 258 packages) [178.00ms]` |

## ۶. فهرست گزارش‌های مجموعه ممیزی

1. `docs/audit/EXECUTIVE_SUMMARY.md` (این فایل)
2. `docs/audit/TECHNOLOGY_STACK.md`
3. `docs/audit/ARCHITECTURE_REPORT.md`
4. `docs/audit/DATABASE_REPORT.md`
5. `docs/audit/EXAM_ENGINE_REPORT.md`
6. `docs/audit/SECURITY_REPORT.md`
7. `docs/audit/PERFORMANCE_REPORT.md`
8. `docs/audit/CODE_QUALITY_REPORT.md`
9. `docs/audit/ROADMAP.md`
