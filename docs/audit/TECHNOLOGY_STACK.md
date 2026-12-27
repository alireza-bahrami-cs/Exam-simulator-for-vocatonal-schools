# گزارش پشته فناوری (Technology Stack)

> **منبع شواهد:** `/package.json`، `/tsconfig.json`، `/vite.config.ts`، `/index.html` و نسخه‌های نصب‌شده واقعی در `node_modules/`.

## ۱. محیط اجرا و مدیریت بسته

| مؤلفه | نسخه/مقدار واقعی | شواهد | وضعیت |
|---|---|---|---|
| Node.js | `v22.24.0` | خروجی `node -v` | `IMPLEMENTED` |
| Lockfile | `bun.lock` (`67,709` بایت)؛ فایل `package-lock.json` در ریشه وجود ندارد | فهرست فایل‌های ریشه | `IMPLEMENTED` |
| ماژول‌ها | ESM (`"type": "module"`) | `package.json:5` | `IMPLEMENTED` |
| TypeScript (اعلامی / نصب‌شده) | `^7.0.2` / `7.1.2` | `package.json:33` و `node_modules/typescript/package.json` | `PARTIAL` (نسخه بسیار جدید؛ `"strict"` خاموش است) |
| TSX Runtime | `^4.21.0` / `4.23.16` | `package.json:32` — در `devDependencies` است ولی در اسکریپت `start` استفاده می‌شود (`package.json:9`) | `PARTIAL` (ریسک استقرار تولید) |

## ۲. فرانت‌اند (Frontend)

| مؤلفه | نسخه اعلامی / نصب‌شده | نقش در سامانه | وضعیت |
|---|---|---|---|
| React / React DOM | `^19.0.1` / `19.3.1` | SPA تک‌صفحه‌ای با مدیریت state محلی در `App.tsx` (بدون React Router) | `IMPLEMENTED` |
| Tailwind CSS | `^4.3.3` / `4.3.5` + `@tailwindcss/vite` | استایل‌دهی با `@import "tailwindcss";` | `IMPLEMENTED` |
| Lucide React | `^0.546.0` | آیکون‌های UI (import انتخابی در `CourseIcon.tsx`) | `IMPLEMENTED` |
| فونت‌ها | `Vazirmatn` و `JetBrains Mono` از **Google Fonts CDN** | `index.html:19-24` (وابستگی به اینترنت خارجی در محیط داخل کشور ریسک دسترس‌پذیری/کندی دارد) | `PARTIAL` |
| کتابخانه Routing / State / Query | ندارد (`useState` و `useEffect` مستقیم در `src/App.tsx`) | بدون URL routing واقعی (تاریخچه مرورگر و لینک مستقیم به درس/آزمون پشتیبانی نمی‌شود) | `MISSING` |

## ۳. بک‌اند (Backend)

| مؤلفه | نسخه اعلامی / نصب‌شده | نقش و وضعیت |
|---|---|---|
| Express | `^4.21.2` / `4.22.3` | سرور HTTP تک‌فایلی (`server.ts` با `1,769` خط) که هم API و هم فایل‌های ایستا/Vite را سرو می‌کند |
| Dotenv | `^17.2.3` | بارگذاری متغیرهای محیطی (`server.ts:1`) |
| `@google/genai` | `^2.4.0` / `2.32.0` | **نصب‌شده اما کاملاً بلااستفاده** — هیچ importی در `src/`، `server/` یا `server.ts` وجود ندارد |
| احراز هویت | پیاده‌سازی سفارشی با `node:crypto` (`scryptSync`, `randomBytes`, `timingSafeEqual`) | `server/auth.ts` (کوکی `HttpOnly` + توکن `Bearer` درون حافظه) |
| اعتبارسنجی ورودی (Zod/Joi/...) | ندارد — اعتبارسنجی دستی شرطی (`if`/RegExp) | `server.ts` و `src/lib/evaluate.ts:139-187` |
| Middlewareهای امنیتی (`helmet`, `cors`, `express-rate-limit`) | **وجود ندارند** | `package.json` و `server.ts` |

## ۴. سیستم بیلد و توسعه

| مؤلفه | نسخه / پیکربندی | شواهد و نکته مهم |
|---|---|---|
| Vite | `^8.3.0` / `8.4.6` | `vite.config.ts` — پلاگین `copy-unbundled-src-assets` کل `src/assets` (`1.7 MB`) را بی‌قید در `dist/src/assets` کپی می‌کند (`vite.config.ts:15-29`) |
| `@vitejs/plugin-react` | `^6.1.1` | `vite.config.ts:2,10` |
| `esbuild` | `^0.25.0` | در `devDependencies` نصب است اما در اسکریپت‌های `package.json` برای بیلد بک‌اند استفاده نمی‌شود |
| اسکریپت‌های `package.json` | `dev`, `build`, `start`, `preview`, `clean`, `lint` | اسکریپت `test` وجود ندارد؛ `start` همچنان `node --import tsx server.ts` است (`package.json:6-13`) |
| هشدار Vite 8 | `__dirname` در `vite.config.ts:22:40` با `configLoader: 'native'` ناسازگار است | خروجی واقعی `npm run build` |
| پچ Dev Client | `/@vite/client` در `server.ts:1728-1745` خط `await wsTransport.connect(handlers);` را با `return;` جایگزین می‌کند | فقط در حالت غیرتولید (`!isProd`) اجرا می‌شود |

## ۵. پایگاه داده و ذخیره‌سازی

| مؤلفه | وضعیت واقعی |
|---|---|
| موتور DB | **فایل JSON مسطح** (`/data/pooyandegan-db.json`، حجم فعلی `164 KB`) با کش کامل در RAM (`memoryDb` در `server/store.ts:60`) |
| SQLite / PostgreSQL / ORM (Drizzle/Prisma) | `MISSING` — هیچ کتابخانه یا اسکریپت migration SQL وجود ندارد |
| ذخیره‌سازی فایل | پوشه `/data/uploads/` (سرو امن از طریق `/api/uploads/:fileName` در `server.ts:80-97`) |
| `localStorage` | فقط برای نگهداری شناسه پایه انتخاب‌شده (`pooyandegan_grade_id` در `src/App.tsx:35-52`). توکن نشست در حافظه و کوکی `HttpOnly` است (`src/lib/api.ts:27-28`) |

## ۶. متغیرهای محیطی (بدون افشای مقادیر)

بر اساس بررسی صرفاً نام کلیدها در `process.env.*`:
- `PORT` (`server.ts:63`، پیش‌فرض `3000`)
- `ADMIN_PASSCODE` (`server/auth.ts:180`, `server.ts:431`)
- `NODE_ENV` (`server.ts:1714`)
- `DISABLE_HMR` (`vite.config.ts:45,47`)
- `GEMINI_API_KEY` و `APP_URL` در `.env.example` تعریف شده‌اند اما در کد فعلی **هیچ استفاده‌ای ندارند**.

## ۷. ارزیابی وابستگی‌ها

- اجرای `bun audit`: **۰ آسیب‌پذیری شناخته‌شده** در ۲۵۸ بسته بررسی‌شده (`178ms`).
- **ابهام (`UNKNOWN`):** نبود `package-lock.json` و نبود پلتفرم CI باعث می‌شود وضعیت بازتولید دقیق نصب با `npm ci` در محیط‌های هاستینگ اشتراکی که `bun` ندارند نامشخص باشد.
