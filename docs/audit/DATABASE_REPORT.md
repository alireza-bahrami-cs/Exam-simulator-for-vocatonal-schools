# گزارش معماری پایگاه داده (Database Architecture Report)

> **تذکر حریم خصوصی:** محتوای واقعی فایل `/data/pooyandegan-db.json` در این ممیزی خوانده نشده است و هیچ داده کاربری افشا نمی‌شود. فقط حجم فایل (`164 KB`) و کد مدیریت آن (`server/store.ts`) بررسی شده‌اند.

## ۱. فناوری واقعی ذخیره‌سازی

| ویژگی | مقدار واقعی | شواهد |
|---|---|---|
| نوع پایگاه داده | فایل JSON مسطح (`Flat-File JSON Store`) | `server/store.ts:56-58` |
| مسیر فایل | `/data/pooyandegan-db.json` | `server/store.ts:58` |
| حجم فعلی | `164 KB` | خروجی `ls -lh data/` |
| نسخه اسکیما | `DB_SCHEMA_VERSION = 3` | `server/store.ts:55` |
| ORM / Query Builder / SQLite | `MISSING` | `package.json` و `server/store.ts` |
| ذخیره‌سازی فایل‌های آپلودی | `/data/uploads/` (مستقل از JSON) | `server/store.ts:57` |

## ۲. ساختار منطقی کالکشن‌ها (`ArenaDatabase` در `server/store.ts:42-53`)

| کالکشن | نوع نگهداری | کلید/روابط | ضعف‌های ساختاری |
|---|---|---|---|
| `grades` | آرایه | `id` | بدون یکتایی تضمین‌شده در `POST /api/admin/grades` (`server.ts:1231` اگر `id` تکراری ارسال شود، بدون چک ذخیره می‌شود) |
| `subjectCategories` | آرایه | `id` | در حذف، وابستگی درس‌ها چک می‌شود (`server.ts:1309-1313`) اما در ایجاد `id` تکراری چک نمی‌شود |
| `subjects` | آرایه (با `units[]` و `questions[]` تودرتو) | `gradeId`, `category` | طراحی **تودرتوی عمیق**؛ ویرایش یک سؤال باعث بازنویسی کل دیتابیس می‌شود؛ با حذف یک درس یا واحد، رکوردهای `attempts` و `wrongAnswers` و مراجع سؤال ممکن است یتیم (orphaned) شوند |
| `subjectImages` | آرایه | `subjectId` | با `subj.imageUrl` هم‌زمان تکرار شده (Denormalization بدون تراکنش مشترک با فایل سیستم) |
| `exams` | آرایه | `gradeId`, `subjectId`, `unitId` | هنگام حذف یک `unit`، فیلد `unitId` در `exams` پاک یا به‌روزرسانی نمی‌شود (`server.ts:1568-1577`) |
| `users` | آرایه | `id`, `username` | **رشد نامحدود کاربران مهمان** (`guest-*`)؛ هیچ سیاست پاک‌سازی دوره‌ای (TTL/GC) برای مهمان‌های بدون آزمون وجود ندارد (`server.ts:265-291`) |
| `sessions` | آبجکت `Record<token, SessionRecord>` | کلید = توکن خام | **توکن نشست به‌صورت متن ساده (غیر هش‌شده)** در فایل JSON ذخیره می‌شود؛ همچنین پاک‌سازی توکن‌های منقضی فقط هنگام ساخت نشست جدید اجرا می‌شود (`server/auth.ts:36-41`) |
| `attempts` | آرایه | `userId`, `subjectId`, `unitId`, `questionIds[]` | نگهداری آرایه `details[]` (با کپی کامل متن سؤال، گزینه‌ها و پاسخ تشریحی) باعث رشد سریع حجم JSON و کُند شدن هر `mutateDb` می‌شود |
| `wrongAnswers` | آرایه | `userId`, `questionId` | کپی کامل `question` و `explanation` داخل هر رکورد اشتباه ذخیره می‌شود (`server.ts:1028-1031`) |

## ۳. تحلیل پایداری، یکپارچگی و هم‌زمانی

### الف) ریسک از دست رفتن کامل داده (`CRITICAL`)
در `server/store.ts:189-191`:
```ts
} catch {
  // fall through to clean seed if file is corrupt
}
memoryDb = createInitialDb();
persistDb(memoryDb);
```
اگر فایل `pooyandegan-db.json` به هر دلیل (قطع برق حین انتقال، ویرایش دستی خراب، خطای دیسک) دچار خطای `JSON.parse` شود، سامانه **بدون هیچ لاگ خطا یا نگهداری فایل خراب**، کل کاربران و سوابق آزمون را با داده seed خالی **جایگزین (Overwrite)** می‌کند!

### ب) مکانیسم نوشتن (`persistDb` در `server/store.ts:167-172`)
- **نقطه مثبت:** استفاده از الگوی `write temp file -> renameSync` تا حد زیادی از نصفه‌نوشته شدن فایل در تک‌پردازه جلوگیری می‌کند.
- **نقاط ضعف:**
  - `fs.writeFileSync` و `JSON.stringify(db, null, 2)` کاملاً **همگام (Blocking)** و با pretty-print (افزایش حدود ۳۰٪–۴۰٪ حجم دیسک و زمان I/O) اجرا می‌شوند.
  - نام فایل موقت فقط از `process.pid` و `Date.now()` ساخته می‌شود (بدون `randomBytes`؛ در صورت استثنا قبل از `renameSync` فایل `.tmp` یتیم باقی می‌ماند).
  - بدون `fsync` روی فایل و دایرکتوری.
  - بدون قفل بین‌پردازه‌ای (cross-process lock).

### پ) مهاجرت نسخه اسکیما (`migrateDbToV3` در `server/store.ts:83-156`)
- نکته مثبت: کاربران، رمزها و سوابق آزمون در مهاجرت v1/v2 به v3 حفظ و فیلدهای XP حذف می‌شوند.
- **ریسک (`MEDIUM`):** اگر `existingVersion < 3` باشد، ساختار برنامه درسی و سوالات قبلی بدون پشتیبان‌گیری خودکار (backup file) کاملاً با `createSeedSubjects()` جایگزین می‌شوند (`server/store.ts:138-155`).

### ت) پشتیبان‌گیری و بازیابی
- مسیر `GET /api/admin/backup` (`server.ts:1687-1705`) **فقط** برنامه درسی (`grades`, `subjectCategories`, `subjects`, `subjectImages`, `exams`) را خروجی می‌گیرد و **هیچ بکاپی از `users`، `attempts`، `wrongAnswers` و فایل‌های `/data/uploads/` نمی‌گیرد.**
- هیچ اندپوینت `restore` یا بکاپ زمان‌بندی‌شده‌ای وجود ندارد (`MISSING`).

## ۴. جمع‌بندی مقیاس‌پذیری داده

با توجه به کپی شدن متن کامل سؤالات در `attempts.details` و بازنویسی کامل فایل JSON روی هر پاسخ تایپ‌شده:
- تا حدود چند ده کاربر هم‌زمان با بانک سؤال کوچک قابل تحمل است.
- در مقیاس هنرستان با چند صد هنرجو و هزاران آزمون ثبت‌شده، حجم فایل به ده‌ها مگابایت می‌رسد و **هر `PUT /answer` حلقه رویداد Node.js را چندین ثانیه مسدود خواهد کرد** (مهاجرت به **SQLite با WAL** برای استقرار تک‌سرور یا **PostgreSQL** برای مقیاس‌پذیری چندسرور ضروری است).
