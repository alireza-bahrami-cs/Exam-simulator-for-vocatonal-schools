# گزارش معماری نرم‌افزار (Software Architecture Report)

## ۱. نمای کلان معماری

سامانه یک برنامه **Full-Stack یکپارچه (Monolith)** در ریشه مخزن است که در یک پردازه Node.js همزمان دو مسئولیت دارد:
1. سرو کردن REST API تحت `/api/*` و فایل‌های آپلودی تحت `/api/uploads/*` (`server.ts`)
2. سرو کردن فرانت‌اند React SPA (در حالت dev با Vite middleware در `server.ts:1715-1747` و در حالت prod از `dist/` در `server.ts:1748-1759`).

```text
Browser (React 19 SPA - state-based navigation)
   │  fetch('/api/*') + X-Requested-With + Cookie / Bearer (memory)
   ▼
Express Server (server.ts — 1,769 lines)
   ├── middleware: trust proxy, json(4mb), verifyCsrfForCookies, attachAuth
   ├── server/auth.ts (scryptSync + in-memory sessions persisted to JSON)
   ├── server/smart.ts (pure analytics, streaks, adaptive selection)
   ├── server/seed.ts (21 Grade 10 & 11 subjects seed, imports src/data/seedCourses.ts)
   ├── src/lib/evaluate.ts (shared grading & text normalization)
   └── server/store.ts (memoryDb + full sync JSON write to data/pooyandegan-db.json)
```

## ۲. ساختار واقعی پوشه‌ها و شمارش خطوط (۱۳,۹۰۲ خط TS/TSX)

- **بک‌اند:** `server.ts` (`1,769` خط)، `server/seed.ts` (`1,120`)، `server/smart.ts` (`340`)، `server/store.ts` (`228`)، `server/engine.test.ts` (`194`)، `server/auth.ts` (`185`).
- **فرانت‌اند فعال:** `src/components/AdminView.tsx` (`1,765` خط)، `src/components/ExamRunner.tsx` (`631`)، `src/App.tsx` (`530`)، `src/types/arena.ts` (`448`)، `src/components/DashboardView.tsx` (`442`)، `src/lib/api.ts` (`405`)، `src/components/AppShell.tsx` (`349`)، `src/components/SubjectDetailView.tsx` (`320`)، `src/components/AnalyticsView.tsx` (`277`)، `src/components/LessonReader.tsx` (`227`)، `src/components/AuthModal.tsx` (`215`)، `src/components/ExamResultView.tsx` (`212`)، `src/components/SubjectsView.tsx` (`185`)، `src/components/MyExamsView.tsx` (`144`)، `src/components/MistakesView.tsx` (`139`)، `src/components/GradeWelcome.tsx` (`136`)، `src/lib/format.ts` (`77`)، `src/components/CourseIcon.tsx` (`66`)، `src/components/SubjectImage.tsx` (`61`)، `src/components/FormattedText.tsx` (`46`).
- **کدهای قدیمی / نیمه‌مرده (Legacy):** `src/data/seedCourses.ts` (`2,163` خط — صرفاً توسط `server/seed.ts` و `src/lib/storage.ts` استفاده می‌شود)، `src/lib/progress.ts` (`455` خط)، `src/types/curriculum.ts` (`235` خط)، `src/lib/storage.ts` (`72` خط)، `src/lib/progress.test.ts` (`193` خط).

## ۳. تحلیل لایه‌بندی و جداسازی مسئولیت‌ها

### نقاط قوت
- **جداسازی مناسب منطق خالص (Pure Domain Logic):** توابع ارزیابی پاسخ (`src/lib/evaluate.ts`) و تحلیل هوشمند/آمار (`server/smart.ts`) مستقل از Express هستند و مستقیماً تست شده‌اند.
- **قرارداد یکپارچه API کلاینت:** تمام درخواست‌های سمت کاربر از `src/lib/api.ts` با `credentials: 'include'` و هدر `X-Requested-With` عبور می‌کنند (`src/lib/api.ts:42-58`).
- **Code Splitting:** صفحات ثانویه از طریق `React.lazy` و `Suspense` در `src/App.tsx:22-33` بارگذاری تنبل دارند.

### ضعف‌های معماری
1. **تمرکز افراطی در فایل‌های Monolith (`HIGH`):**
   - `server.ts` (`1,769` خط) شامل همه مسیرهای احراز هویت، برنامه درسی، موتور آزمون، پنل ادمین، آپلود تصویر، آمار و راه‌اندازی Vite است.
   - `src/components/AdminView.tsx` (`1,765` خط) همه فرم‌ها و گزارش‌های مدیریت را در یک کامپوننت واحد نگه می‌دارد.
2. **نبود Routing واقعی در فرانت‌اند (`MEDIUM`):**
   - مسیرها با state داخلی `route` در `src/App.tsx:64` کنترل می‌شوند؛ دکمه بازگشت مرورگر، refresh صفحه (روی درس/نتیجه/آزمون) و به اشتراک‌گذاری URL عمل نمی‌کنند.
3. **اتصال دوگانه میان کد فعال و مدل قدیمی (`MEDIUM`):**
   - `src/lib/evaluate.ts:1` هنوز تایپ‌های خود را از فایل قدیمی `src/types/curriculum.ts` وارد می‌کند نه `src/types/arena.ts`.
   - `server/seed.ts:12` محتوای اولیه را از `src/data/seedCourses.ts` (با حجم `2,163` خط) می‌گیرد؛ مرز بین `src/` و `server/` شفاف نیست.
4. **مقیاس‌پذیری افقی صفر (`CRITICAL`):**
   - به دلیل نگهداری `memoryDb` درون حافظه پردازه و نوشتن فایل محلی JSON، اجرای بیش از یک worker (مثلاً PM2 cluster یا چند کانتینر) منجر به ناسازگاری حافظه و از دست رفتن داده‌ها می‌شود.
5. **نبود مدیریت خطای سراسری Express (`LOW`–`MEDIUM`):**
   - در `server.ts` هیچ error-handling middleware چهارپارامتری `(err, req, res, next)` برای گرفتن خطاهای `JSON` نامعتبر، خطاهای غیرمنتظره یا `RangeError` وجود ندارد.

## ۴. نقشه مسیرهای API واقعی (`server.ts`)

- **زیرساخت/فایل:** `GET /api/uploads/:fileName` (`server.ts:80`)
- **احراز هویت و پروفایل:** `GET /api/auth/me` (`351`), `POST /api/auth/guest` (`359`), `POST /api/auth/register` (`372`), `POST /api/auth/login` (`425`), `POST /api/auth/admin/claim` (`489`), `POST /api/auth/logout` (`532`), `PATCH /api/profile/grade` (`539`)
- **برنامه درسی عمومی:** `GET /api/categories` (`560`), `GET /api/grades` (`567`), `GET /api/subjects` (`587`), `GET /api/subjects/:id` (`612`), `GET /api/subjects/:id/units/:unitId/lesson` (`638`)
- **موتور آزمون:** `GET /api/exams/active` (`654`), `POST /api/exams/start` (`664`), `GET /api/exams/:attemptId` (`825`), `PUT /api/exams/:attemptId/answer` (`835`), `POST /api/exams/:attemptId/check` (`867`), `POST /api/exams/:attemptId/submit` (`936`)
- **سوابق و تحلیل هنرجو:** `GET /api/my-exams` (`1073`), `GET /api/mistakes` (`1093`), `DELETE /api/mistakes/:questionId` (`1111`), `GET /api/analytics` (`1120`)
- **مدیریت (محافظت‌شده با `requireAdmin`):** `overview` (`1138`), `reports` (`1157`), `grades` (`1223,1246`), `categories` (`1263,1289,1307`), `subjects` (`1321,1377,1411`), `subjects/:id/image` (`1423,1476`), `units` & `reorder` (`1493,1525,1550,1568`), `questions` (`1580,1619`), `exams` (`1630,1662,1680`), `backup` (`1687`), `reset-seed` (`1707`)
- **ویرایش سؤال موجود:** **ناموجود (`MISSING`)** — فقط `POST` و `DELETE` برای سؤال تعریف شده است (`PUT`/`PATCH` برای ویرایش سؤال وجود ندارد).
- **بازیابی از بکاپ (Restore):** **ناموجود (`MISSING`)**.
