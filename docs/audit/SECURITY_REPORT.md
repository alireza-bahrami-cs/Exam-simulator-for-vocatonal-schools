# گزارش ممیزی امنیت (Security Audit Report)

> **رویکرد:** ممیزی استاتیک و فقط-خواندنی کد و پیکربندی (بدون آزمون نفوذ مخرب و بدون خواندن/افشای مقادیر واقعی ENV، رمزها یا داده‌های کاربران).

## ۱. خلاصه کنترل‌های مثبت موجود

- **هش رمز عبور:** استفاده از `crypto.scryptSync` با salt تصادفی ۱۶ بایتی و مقایسه `timingSafeEqual` روی بافرهای هم‌طول (`server/auth.ts:13-29`).
- **کوکی و نگهداری نشست:** کوکی `HttpOnly` با `SameSite=None; Secure; Partitioned` روی HTTPS (`server/auth.ts:86-100`) و نگهداری توکن `Bearer` فقط در حافظه JS (`src/lib/api.ts:27-28`) نه `localStorage`.
- **حفاظت در برابر XSS:** هیچ استفاده‌ای از `dangerouslySetInnerHTML`، `innerHTML`، `outerHTML`، `eval` یا `new Function` در کل کدبیس وجود ندارد؛ `FormattedText.tsx` فقط توکن‌های React امن رندر می‌کند.
- **حفاظت آپلود تصویر و Path Traversal:** بررسی regex نام فایل، `path.resolve` + چک مرزی `startsWith(UPLOADS_DIR + path.sep)`، محدودیت ۲ مگابایت، بررسی magic bytes (JPEG/PNG/WebP) و ارسال هدر `X-Content-Type-Options: nosniff` (`server.ts:73-97, 311-334, 1423-1446`).
- **جلوگیری از لو رفتن پاسخ صحیح در شبیه‌ساز:** حذف فیلدهای حساس در `toPublicQuestion` و رد `/check` با `403` (`server.ts:115-144, 876-878`).
- **ممیزی وابستگی‌ها:** `bun audit` روی ۲۵۸ پکیج هیچ آسیب‌پذیری شناخته‌شده‌ای گزارش نکرد (`0 vulnerabilities`).

## ۲. یافته‌های امنیتی اولویت‌بندی‌شده

| شناسه | شدت | عنوان | مسیر و خط | وضعیت |
|---|---|---|---|---|
| SEC-01 | `HIGH` | افشای عمومی فایل‌های سورس قدیمی بک‌اند و دارایی‌های خام در `public/assets/aistudio/` | `public/assets/aistudio/` (کپی‌شده در `dist/assets/aistudio/`) | تأییدشده |
| SEC-02 | `HIGH` | نبود کامل Rate Limiting روی ورود، ثبت‌نام، مهمان و claim ادمین | `server.ts:359-530` | تأییدشده |
| SEC-03 | `HIGH` | خطای `RangeError` در `timingSafeEqual` با رمز UTF-8 فارسی (DoS روی ورود ادمین) | `server/auth.ts` خیر؛ **`server.ts:432-434`** | تأییدشده |
| SEC-04 | `HIGH` | نبود اجرای محدودیت زمان آزمون سمت سرور و نبود اعتبارسنجی ساختار/حجم `answer` | `server.ts:835-865, 936-1070` | تأییدشده |
| SEC-05 | `HIGH` | ریسک تصاحب اولین ادمین در صورت خالی بودن `ADMIN_PASSCODE` | `server.ts:489-530` | تأییدشده (طراحی fallback) |
| SEC-06 | `MEDIUM` | ذخیره توکن نشست به‌صورت متن ساده در فایل JSON | `server/auth.ts:31-49`, `server/store.ts:50` | تأییدشده |
| SEC-07 | `MEDIUM` | دور زدن بررسی CSRF فقط با هر مقدار truthy در `X-Requested-With` | `server/auth.ts:127-129` | تأییدشده |
| SEC-08 | `MEDIUM` | نبود هدرهای امنیتی استاندارد HTTP (مانند `Content-Security-Policy`, `Referrer-Policy`, `HSTS`) | `server.ts:66-77` | تأییدشده |
| SEC-09 | `MEDIUM` | سقف بدنه `express.json({ limit: '4mb' })` به‌صورت سراسری روی همه مسیرها | `server.ts:68` | تأییدشده |
| SEC-10 | `MEDIUM` | فایل‌های آپلودی یتیم در دیسک و عدم پاک‌سازی پس از تغییر/خطای `mutateDb` | `server.ts:1445-1472` | تأییدشده |
| SEC-11 | `LOW` | نبود اعتبارسنجی `gradeId` در `POST /api/auth/register` و امکان ثبت `id` تکراری در `grades`/`categories` | `server.ts:376, 1231, 1275` | تأییدشده |
| SEC-12 | `LOW` | اجرای `crypto.scryptSync` همگام که تحت حملات هم‌زمان Event Loop را قفل می‌کند | `server/auth.ts:15, 24` | تأییدشده |

## ۳. شرح سناریوهای واقعی برای ریسک‌های اصلی

### SEC-01 (`HIGH`): افشای فایل‌های قدیمی در `public/assets/aistudio/`
- **سناریو:** پوشه `public/assets/aistudio/` شامل ۱۷ فایل (`1.8 MB`) از جمله `auth_1a7180a0.ts`، `db_bbcf9f40.ts`، `package-lock_24bd9803.json`، `seed-data-10_*.ts`، `seed-data-11_*.ts` و دو تصویر خام بزرگ است. Vite تمام محتوای `public/` را بدون فیلتر در `dist/` کپی می‌کند (`dist/assets/aistudio/`). هر کاربر ناشناس می‌تواند کدهای قدیمی بک‌اند و نسخه وابستگی‌ها را دانلود و بررسی کند.

### SEC-02 (`HIGH`): نبود Rate Limiting و انباشت مهمان/نشست (Brute-Force & DoS)
- **سناریو:** مهاجم می‌تواند با یک حلقه ساده، هزاران بار به `POST /api/auth/login` رمز ارسال کند یا با فراخوانی مکرر `POST /api/auth/guest` / `PATCH /api/profile/grade`، هزاران رکورد `guest-*` در `db.users` و توکن در `db.sessions` بسازد. به دلیل بازنویسی همگام کل فایل JSON روی دیسک، ظرف چند ثانیه حافظه و I/O سرور از کار می‌افتد.

### SEC-03 (`HIGH`): کرش درخواست با `crypto.timingSafeEqual`
- **سناریو:** در `server.ts:432-434` شرط `expected.length === password.length` طول رشته‌های UTF-16 را مقایسه می‌کند. اگر `ADMIN_PASSCODE` مثلاً ۸ کاراکتر انگلیسی (۸ بایت) باشد و مهاجم یک رمز ۸ کاراکتری فارسی (۱۶ بایت در UTF-8) بفرستد، `crypto.timingSafeEqual` خطای `RangeError` پرتاب می‌کند و چون error middleware سراسری وجود ندارد، پاسخ 500 و خطای لاگ‌شده ایجاد می‌شود.

### SEC-04 (`HIGH`): دستکاری زمان آزمون و Payload بزرگ
- **سناریو:** هنرجو می‌تواند بعد از اتمام تایمر شبیه‌ساز، همچنان پاسخ‌های جدید را به `/api/exams/:attemptId/submit` بفرستد یا یک رشته/آرایه چندمگابایتی به‌عنوان `answer` در `PUT /api/exams/:attemptId/answer` ذخیره کند و حجم فایل دیتابیس را منفجر کند.

### SEC-05 (`HIGH`): تصاحب اولین ادمین بدون `ADMIN_PASSCODE`
- **سناریو:** اگر در محیط استقرار واقعی فراموش شود متغیر `ADMIN_PASSCODE` تنظیم شود و حساب مدیر هم ساخته نشده باشد، اولین شخصی که آدرس عمومی را باز کند می‌تواند از طریق `POST /api/auth/admin/claim` کنترل کامل پنل مدیریت (سؤال‌ها، گزارش دانش‌آموزان و بازنشانی seed) را در دست بگیرد.

## ۴. موارد نامشخص (`UNKNOWN`)

- پیکربندی فایروال، Reverse Proxy (Nginx/Caddy/Cloudflare)، گواهی TLS و محدودیت نرخ در سطح شبکه استقرار واقعی در این مخزن قابل مشاهده نیستند (`UNKNOWN`).
- اینکه آیا در محیط واقعی تولید `ADMIN_PASSCODE` تنظیم شده یا خیر بررسی نشده است (مقادیر واقعی ENV عمداً خوانده نشدند — `UNKNOWN`).
