# گزارش تخصصی موتور شبیه‌سازی آزمون (Exam Simulation Engine Report)

> این گزارش با بالاترین اولویت بر اساس بررسی مستقیم `server.ts:653-1070`، `src/components/ExamRunner.tsx`، `src/lib/evaluate.ts`، `server/smart.ts` و `src/App.tsx` تهیه شده است.

## ۱. ماتریس وضعیت قابلیت‌های موتور آزمون

| قابلیت | وضعیت | شواهد کد | توضیحات واقعی |
|---|---|---|---|
| حالت‌های آزمون (تمرینی، شبیه‌ساز، تطبیقی، مرور اشتباهات) | `IMPLEMENTED` | `src/types/arena.ts:7`, `server.ts:666-765` | هر ۴ حالت پیاده‌سازی شده‌اند |
| ۶ نوع سؤال (تک‌گزینه، صحیح/غلط، چندگزینه، جای خالی، تطبیقی، پاسخ کوتاه) | `IMPLEMENTED` | `src/types/arena.ts:5`, `src/lib/evaluate.ts:52-97` | همه ۶ نوع در فرم UI و تابع نمره‌دهی پشتیبانی می‌شوند |
| پنهان‌سازی پاسخ صحیح و تشریحی در حالت شبیه‌ساز | `IMPLEMENTED` | `server.ts:115-144, 876-878` | `toPublicQuestion` فیلدهای `correct`/`explanation` را حذف می‌کند و `/check` در حالت `simulator` خطای `403` می‌دهد |
| برهم‌زدن گزینه‌های تطبیقی (`matchingChoices`) در سرور | `IMPLEMENTED` | `server.ts:767-772, 914-916` | ترتیب گزینه‌های ستون راست سمت سرور تصادفی و ذخیره می‌شود |
| برهم‌زدن ترتیب سؤالات و گزینه‌های MCQ | `PARTIAL` | `server.ts:729-734, 757` | در `comprehensive` سؤالات shuffle می‌شوند؛ اما در آزمون `unit` ترتیب ثابت است و گزینه‌های `mcq` هیچ‌گاه shuffle نمی‌شوند |
| تایمر شمارش معکوس در کلاینت | `PARTIAL` | `src/components/ExamRunner.tsx:41-45, 79-89` | بر اساس ساعت کلاینت (`Date.now()`) است نه همگام با ساعت سرور؛ به دلیل وابستگی `[remainingSeconds, handleSubmit]` در `useEffect` هر ثانیه `setInterval` پاک و دوباره ساخته می‌شود |
| **اعمال محدودیت زمان سمت سرور (Server-side Timer Enforcement)** | `MISSING` | `server.ts:936-1070` | `submit` فقط `durationSeconds` را محاسبه و ذخیره می‌کند؛ حتی اگر ساعت‌ها از `durationLimitSeconds` گذشته باشد، پاسخ‌های جدید کلاینت پذیرفته و نمره‌دهی می‌شوند |
| ذخیره خودکار حین آزمون (Autosave) | `PARTIAL` | `src/components/ExamRunner.tsx:91-104, 406` | بدون debounce اجرا می‌شود! برای `short_answer` و `fill_blank` با **هر ضربه کلید** یک درخواست `PUT` و یک بازنویسی کامل JSON دیسک انجام می‌شود؛ خطای شبکه هم بی‌صدا بلعیده می‌شود (`.catch(() => {})`) |
| بازیابی آزمون نیمه‌تمام پس از رفرش/قطع اینترنت | `PARTIAL` | `server.ts:654-662`, `src/lib/api.ts:183` | اندپوینت `GET /api/exams/active` در بک‌اند **وجود دارد** اما **هیچ‌جا در فرانت‌اند صدا زده نمی‌شود**! همچنین شروع آزمون جدید (`server.ts:814`) آزمون قبلی را بی‌هشدار پاک می‌کند |
| جلوگیری از ثبت تکراری (Idempotency) | `IMPLEMENTED` | `server.ts:943-947` | اگر `status === 'submitted'` باشد، همان نتیجه قبلی بازگردانده می‌شود |
| انتخاب سؤال تطبیقی بر اساس دشواری | `PARTIAL` | `server/smart.ts:31-67`, `server.ts:901-920` | فقط تا سقف ۶ سؤال و در سطح `unit` فعال است؛ همیشه اولیه‌ترین سؤال هم‌سطح (`candidates[0]`) انتخاب می‌شود نه تصادفی/بر اساس تاریخچه ضعیف کاربر |
| نرمال‌سازی فارسی/عربی برای تصحیح دقیق | `IMPLEMENTED` | `src/lib/evaluate.ts:4-20` | پوشش حروف عربی/فارسی، اعراب، نیم‌فاصله، ارقام و حالت `compact` |
| **نمره‌دهی جزئی (Partial Credit)** | `MISSING` | `src/lib/evaluate.ts:62-94` | سؤالات `multi` و `matching` کاملاً صفر یا صد هستند |
| **نمره منفی یا وزن‌دهی قابل تنظیم در هر آزمون** | `MISSING` | `src/lib/evaluate.ts`, `server.ts:962-1040` | فقط جمع ساده `points` پشتیبانی می‌شود |
| ثبت خودکار اشتباهات و پاک‌سازی با پاسخ صحیح بعدی | `IMPLEMENTED` | `server.ts:1003-1036` | در `simulator` حتی سؤالات بی‌پاسخ به `wrongAnswers` اضافه می‌شوند (`server.ts:1010`) |
| کنترل وضعیت تقلب (تغییر تب، کپی، fullscreen) | `MISSING` | `src/components/ExamRunner.tsx` | هیچ مکانیزم ضدتقلب یا گزارش ترک صفحه وجود ندارد |
| آزمون‌های تعریف‌شده توسط ادمین (`db.exams`) | `PARTIAL` | `server.ts:1630-1685` | ادمین می‌تواند تعریف آزمون بسازد و ویرایش کند، اما بررسی دقیق نحوه اجرای مستقیم آن در `/api/exams/start` نشان می‌دهد هیچ `examId`ای در `/api/exams/start` خوانده نمی‌شود (`server.ts:664-823`)! |
| **اعتبارسنجی ورودی پاسخ در `/answer` و `/submit`** | `PARTIAL` | `server.ts:838, 952` | مقدار `answer` مستقیماً بدون محدودیت طول رشته/اندازه آرایه یا تطابق نوع در `attempt.answers` ذخیره می‌شود |
| مدیریت سوالات تشریحی / انشایی | `MISSING` | `src/types/arena.ts:5`, `src/lib/evaluate.ts` | وجود ندارد |
| **ارزیابی/نمره‌دهی هوشمند مبتنی بر روبریک یا AI** | `MISSING` | کل مخزن | هیچ اتصال به `@google/genai` یا پایپلاین تصحیح معنایی وجود ندارد |

## ۲. باگ‌های منطقی واقعی کشف‌شده در موتور آزمون

1. **خطای تغییر زمان پس از اتمام آزمون:** در `ExamRunner.tsx:70` هنگام اتمام تایمر، `handleSubmit` با `answers` جاری اجرا می‌شود؛ اما هیچ قفل سرور روی `startedAt + durationLimitSeconds` (با grace period کوتاه مثلاً ۱۵–۳۰ ثانیه) وجود ندارد (`server.ts:960`).
2. **لینک نبودن `db.exams` با موتور اجرا:** رکوردهایی که ادمین در تب آزمون‌ها می‌سازد (`POST /api/admin/exams`) در `POST /api/exams/start` مصرف نمی‌شوند.
3. **حفظ نشدن سؤالات منفی/حذف‌شده:** اگر ادمین سؤالی را پس از شروع آزمون یک هنرجو حذف کند، در `sanitizeAttemptForClient` (`server.ts:132-136`) و `submit` (`server.ts:970-971`) آن سؤال بی‌صدا رد می‌شود و جمع `totalCount` / `maxScore` تغییر می‌کند.
4. **رفتار متفاوت در `MistakesView.tsx:113-126`:** در نمایش پاسخ صحیح برای `matching` یا `multi` فقط `join('، ')` چاپ می‌شود و تطبیق کلید-پاسخ از `formatAnswerForDisplay` (`src/lib/evaluate.ts:100`) استفاده نشده است.

## ۳. ارزیابی آمادگی برای «تصحیح هوشمند سؤالات تشریحی/انشایی»

**امتیاز آمادگی فعلی: بسیار پایین (نیازمند توسعه معماری جدید — حدود ۲ تا ۳ فاز).**

| نیاز برای تصحیح هوشمند تشریحی | وضعیت فعلی | اقدام لازم |
|---|---|---|
| نوع سؤال `descriptive` / `essay` با طول متن مناسب (`textarea`) | `MISSING` | افزودن به `QuestionType`، `validateQuestionShape` و `ExamRunner.tsx` |
| ذخیره روبریک (معیارها، کلیدواژه‌ها، پاسخ نمونه، بارم هر معیار) | `MISSING` | توسعه مدل `QuestionEntity` در SQL/اسکیمای جدید |
| وضعیت `pending_review` / `partially_graded` برای `ExamAttemptRecord` | `MISSING` | فعلاً فقط `in_progress` و `submitted` وجود دارد (`src/types/arena.ts`) |
| صف پردازش غیرهمگام و مدیریت Timeout/Retry برای API هوش مصنوعی | `MISSING` | نباید تماس LLM در پاسخ همگام `submit` با JSON DB مسدودکننده اجرا شود |
| لایه اتصال Gemini API (`@google/genai`) و کلید سمت سرور | `PARTIAL` (فقط پکیج نصب شده) | پیاده‌سازی سرویس اختصاصی سمت سرور با ساختار خروجی JSON معتبر (Structured Output)، سقف هزینه/Rate Limit و ممیزی امنیتی prompt injection |
| امکان بازبینی و Override نمره توسط دبیر/ادمین | `MISSING` | افزودن تب بازبینی پاسخ‌های تشریحی در پنل ادمین با تاریخچه تغییر نمره |
| جداسازی نمره قطعی (تستی) و نمره پیشنهادی (تشریحی) در کارنامه و آمار | `MISSING` | به‌روزرسانی `buildAnalyticsOverview` و `ExamResultView.tsx` |
