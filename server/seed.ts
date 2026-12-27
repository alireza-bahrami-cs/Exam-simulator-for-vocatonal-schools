import type {
  Difficulty,
  ExamDefinition,
  GradeEntity,
  QuestionEntity,
  QuestionType,
  SubjectCategoryEntity,
  SubjectEntity,
  SubjectImageRecord,
  SubjectUnit,
} from '../src/types/arena';
import { SEED_COURSES } from '../src/data/seedCourses';

function makeQ(
  id: string,
  type: QuestionType,
  text: string,
  options: string[],
  correct: (number | string)[],
  explanation: string,
  difficulty: Difficulty = 'easy',
  points = 1,
  tags: string[] = [],
): QuestionEntity {
  return { id, type, text, options, correct, explanation, difficulty, points, tags };
}

function makeFiveModules(
  idPrefix: string,
  specs: {
    title: string;
    description: string;
    difficulty?: Difficulty;
    questions?: QuestionEntity[];
    lesson?: SubjectUnit['lesson'];
  }[],
): SubjectUnit[] {
  const fallbackTitles = ['پودمان اول', 'پودمان دوم', 'پودمان سوم', 'پودمان چهارم', 'پودمان پنجم'];
  return [0, 1, 2, 3, 4].map((idx) => {
    const s = specs[idx];
    return {
      id: `${idPrefix}-m${idx + 1}`,
      number: idx + 1,
      title: s?.title || fallbackTitles[idx],
      description: s?.description || 'آماده تکمیل درس‌نامه و بانک سؤال این پودمان.',
      difficulty: s?.difficulty || (idx < 2 ? 'easy' : idx < 4 ? 'medium' : 'hard'),
      isPublished: true,
      questions: s?.questions || [],
      lesson: s?.lesson,
    };
  });
}

function makeChapters(
  idPrefix: string,
  specs: {
    title: string;
    description: string;
    difficulty?: Difficulty;
    questions?: QuestionEntity[];
    lesson?: SubjectUnit['lesson'];
  }[],
): SubjectUnit[] {
  return specs.map((s, idx) => ({
    id: `${idPrefix}-ch${idx + 1}`,
    number: idx + 1,
    title: s.title,
    description: s.description,
    difficulty: s.difficulty || 'easy',
    isPublished: true,
    questions: s.questions || [],
    lesson: s.lesson,
  }));
}

export function createSeedGrades(): GradeEntity[] {
  return [
    {
      id: '10',
      title: 'پایه دهم',
      description: 'دروس تخصصی کامپیوتر، پایه، غیرفنی و عمومی پایه دهم هنرستان پویندگان',
      posterUrl: '/assets/posters/grade-10-poster.webp',
      sortOrder: 1,
      isPublished: true,
    },
    {
      id: '11',
      title: 'پایه یازدهم',
      description: 'دروس تخصصی کامپیوتر، پایه، غیرفنی و عمومی پایه یازدهم هنرستان پویندگان',
      posterUrl: '/assets/posters/grade-11-poster.webp',
      sortOrder: 2,
      isPublished: true,
    },
  ];
}

export function createSeedCategories(): SubjectCategoryEntity[] {
  return [
    {
      id: 'specialized',
      title: 'دروس تخصصی کامپیوتر',
      defaultStructureType: 'module',
      sortOrder: 1,
      isPublished: true,
    },
    {
      id: 'basic',
      title: 'دروس پایه',
      defaultStructureType: 'module',
      sortOrder: 2,
      isPublished: true,
    },
    {
      id: 'non_technical',
      title: 'دروس غیرفنی',
      defaultStructureType: 'module',
      sortOrder: 3,
      isPublished: true,
    },
    {
      id: 'general',
      title: 'دروس عمومی',
      defaultStructureType: 'chapter',
      sortOrder: 4,
      isPublished: true,
    },
  ];
}

export function createSeedSubjects(): SubjectEntity[] {
  const byId = new Map(SEED_COURSES.map((c) => [c.id, c]));

  const hwLegacy = byId.get('g10-hardware');
  const fdLegacy = byId.get('g10-foundation');
  const math10Legacy = byId.get('g10-math')?.questions ?? [];
  const math10Lesson = byId.get('g10-math')?.lesson;
  const webLegacy = byId.get('g11-web');
  const entLegacy = byId.get('g11-entrepreneurship')?.questions ?? [];

  return [
    // ==================== پایه دهم — ۱۰ درس رسمی ====================
    // --- تخصصی کامپیوتر (پودمان‌محور) ---
    {
      id: 'g10-it-services',
      gradeId: '10',
      category: 'specialized',
      structureType: 'module',
      title: 'ارائه‌دهنده خدمات رایانه‌ای',
      description: 'مجموعه نرم‌افزارهای اداری، واژه‌پرداز، صفحه‌گسترده، ارائه مطلب، پایگاه داده ساده و خدمات رایانه‌ای.',
      accentColor: '#2878C8',
      icon: 'MonitorCog',
      imageUrl: '/assets/subjects/g10-it-services.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 1,
      units: makeFiveModules('g10-it-services', [
        {
          title: 'پودمان اول: واژه‌پرداز حرفه‌ای (Word)',
          description: 'صفحه‌آرایی، قالب‌بندی متن، فهرست مطالب و خروجی استاندارد PDF.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-its1-1', 'mcq', 'برای ایجاد فهرست مطالب خودکار در نرم‌افزار Word ابتدا از چه قابلیتی باید استفاده کرد؟', ['رنگ متن', 'استایل‌های تیتر (Heading Styles)', 'تغییر فونت', 'حاشیه صفحه'], [1], 'استفاده از استایل‌های Heading 1 و Heading 2 امکان تولید خودکار فهرست مطالب را فراهم می‌کند.', 'easy', 1, ['Word']),
            makeQ('g10-its1-2', 'mcq', 'کدام کلید میانبر برای ذخیره سریع سند در نرم‌افزارهای اداری کاربرد دارد؟', ['Ctrl + C', 'Ctrl + V', 'Ctrl + S', 'Ctrl + X'], [2], 'ترکیب Ctrl + S فایل جاری را ذخیره می‌کند.', 'easy', 1, ['میانبر']),
            makeQ('g10-its1-3', 'true_false', 'استفاده از Section Break در Word اجازه می‌دهد شماره‌گذاری صفحات بخش‌های مختلف متفاوت باشد.', ['صحیح', 'غلط'], [0], 'شکست بخش (Section Break) تنظیمات سرصفحه، پاصفحه و جهت صفحه را برای هر بخش مستقل می‌کند.', 'medium', 1, ['صفحه‌آرایی']),
          ],
        },
        {
          title: 'پودمان دوم: صفحه‌گسترده و محاسبات (Excel)',
          description: 'فرمول‌نویسی، توابع شرطی، رسم نمودار و تحلیل داده‌های جدولی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-its2-1', 'mcq', 'در اکسل هر فرمول با کدام کاراکتر شروع می‌شود؟', ['#', '=', '$', '@'], [1], 'تمام فرمول‌ها و توابع در اکسل باید با علامت مساوی (=) آغاز شوند.', 'easy', 1, ['Excel']),
            makeQ('g10-its2-2', 'mcq', 'تابع `AVERAGE(A1:A5)` چه مقداری را محاسبه می‌کند؟', ['مجموع اعداد', 'بیشترین عدد', 'میانگین اعداد', 'تعداد خانه‌ها'], [2], 'تابع AVERAGE میانگین حسابی محدوده داده‌های انتخاب‌شده را برمی‌گرداند.', 'easy', 1, ['توابع']),
            makeQ('g10-its2-3', 'fill_blank', 'برای قفل کردن آدرس سلول در اکسل از علامت ..... استفاده می‌کنیم.', [], ['$', 'دلار'], 'نماد $ مانند $A$1 آدرس سلول را هنگام کپی فرمول ثابت نگه می‌دارد.', 'medium', 1, ['آدرس‌دهی']),
          ],
        },
        {
          title: 'پودمان سوم: ارائه مطلب (PowerPoint)',
          description: 'طراحی اسلایدهای خوانا، انیمیشن هدفمند و ارائه حرفه‌ای.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-its3-1', 'mcq', 'کدام اصل طراحی در ارائه مطلب حرفه‌ای اهمیت بیشتری دارد؟', ['پر کردن اسلاید با پاراگراف‌های طولانی', 'استفاده از نکات کوتاه و کنتراست مناسب', 'به‌کارگیری ۱۰ رنگ مختلف در یک صفحه', 'افزودن انیمیشن پیچیده به هر کلمه'], [1], 'اسلایدهای ساده، خوانا و دارای فضای سفید کافی توجه مخاطب را بهتر حفظ می‌کنند.', 'easy', 1, ['PowerPoint']),
            makeQ('g10-its3-2', 'true_false', 'استفاده از Slide Master باعث هماهنگی فونت و طرح پس‌زمینه در تمام اسلایدها می‌شود.', ['صحیح', 'غلط'], [0], 'تغییرات اعمال‌شده در Slide Master به‌صورت یکپارچه روی کل ارائه اثر می‌گذارد.', 'easy', 1, ['طراحی اسلاید']),
          ],
        },
        {
          title: 'پودمان چهارم: پایگاه داده ساده و فرم‌ها (Access)',
          description: 'ساخت جدول، کلید اصلی، پرس‌وجو و طراحی گزارش.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-its4-1', 'mcq', 'وظیفه اصلی کلید اصلی (Primary Key) در یک جدول چیست؟', ['تغییر رنگ جدول', 'شناسایی یکتای هر رکورد', 'حذف فیلدها', 'مرتب‌سازی حروف'], [1], 'کلید اصلی تضمین می‌کند هر سطر جدول یک مقدار منحصربه‌فرد و غیرتکراری داشته باشد.', 'easy', 1, ['پایگاه داده']),
            makeQ('g10-its4-2', 'true_false', 'مقدار کلید اصلی در یک جدول می‌تواند خالی (Null) باشد.', ['صحیح', 'غلط'], [1], 'کلید اصلی هم باید یکتا باشد و هم نمی‌تواند بدون مقدار (Null) رها شود.', 'easy', 1, ['کلید اصلی']),
          ],
        },
        {
          title: 'پودمان پنجم: مدیریت زمان و خدمات آنلاین اداری',
          description: 'کار با ایمیل رسمی، فضای ابری، تقویم و ابزارهای همکاری تیمی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-its5-1', 'mcq', 'برای ارسال یک ایمیل گروهی بدون اینکه گیرندگان نشانی ایمیل یکدیگر را ببینند از کدام بخش استفاده می‌کنیم؟', ['To', 'CC', 'BCC', 'Subject'], [2], 'بخش BCC (رونوشت مخفی) نشانی سایر گیرندگان را پنهان نگه می‌دارد.', 'easy', 1, ['ایمیل']),
            makeQ('g10-its5-2', 'true_false', 'تعیین سطح دسترسی View Only هنگام اشتراک‌گذاری فایل ابری، امکان ویرایش را از بیننده می‌گیرد.', ['صحیح', 'غلط'], [0], 'با مجوز مشاهده (View Only) کاربران تنها فایل را می‌خوانند و نمی‌توانند محتوای اصلی را تغییر دهند.', 'easy', 1, ['ابزار ابری']),
          ],
        },
      ]),
    },
    {
      id: 'g10-maintenance',
      gradeId: '10',
      category: 'specialized',
      structureType: 'module',
      title: 'نگهداری سیستم‌های رایانه‌ای',
      description: 'مونتاژ سخت‌افزار، نصب سیستم‌عامل، عیب‌یابی، درایورها و نگهداری پیشگیرانه در کارگاه.',
      accentColor: '#20A477',
      icon: 'Wrench',
      imageUrl: '/assets/subjects/g10-maintenance.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 2,
      units: hwLegacy
        ? hwLegacy.modules.map((m, idx) => ({
            id: `g10-maint-m${idx + 1}`,
            number: m.number,
            title: m.title,
            description: m.description,
            difficulty: idx < 2 ? 'easy' : idx < 4 ? 'medium' : 'hard',
            isPublished: true,
            questions: m.questions.map((q) => ({ ...q, id: `maint-${q.id}`, tags: q.tags ?? [] })),
            lesson: m.lesson,
          }))
        : makeFiveModules('g10-maint', []),
    },
    {
      id: 'g10-foundation',
      gradeId: '10',
      category: 'specialized',
      structureType: 'module',
      title: 'دانش فنی پایه',
      description: 'سیستم‌های اعداد، منطق دیجیتال، الگوریتم، شبکه‌های مقدماتی و مبانی سخت‌افزار و هوش مصنوعی.',
      accentColor: '#172B4D',
      icon: 'Cpu',
      imageUrl: '/assets/subjects/g10-foundation.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 3,
      units: fdLegacy
        ? fdLegacy.modules.map((m, idx) => ({
            id: `g10-fd-m${idx + 1}`,
            number: m.number,
            title: m.title,
            description: m.description,
            difficulty: idx < 2 ? 'easy' : idx < 4 ? 'medium' : 'hard',
            isPublished: true,
            questions: m.questions.map((q) => ({ ...q, id: `fd-${q.id}`, tags: q.tags ?? [] })),
            lesson: m.lesson,
          }))
        : makeFiveModules('g10-fd', []),
    },

    // --- پایه (پودمان‌محور) ---
    {
      id: 'g10-math-1',
      gradeId: '10',
      category: 'basic',
      structureType: 'module',
      title: 'ریاضی ۱',
      description: 'مجموعه‌ها، توان و رادیکال، تابع، معادلات و مثلثات کاربردی پایه دهم.',
      accentColor: '#3B82C4',
      icon: 'Sigma',
      imageUrl: '/assets/subjects/g10-math-1.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 4,
      units: makeFiveModules('g10-math-1', [
        {
          title: 'پودمان اول: مجموعه‌ها و اعداد حقیقی',
          description: 'شناخت اعداد طبیعی، صحیح، گویا و اعمال روی بازه‌ها و مجموعه‌ها.',
          difficulty: 'easy',
          questions: [
            ...math10Legacy.slice(0, 3).map((q) => ({ ...q, id: `m1-${q.id}`, tags: q.tags ?? [] })),
            makeQ('g10-m1-q4', 'mcq', 'اشتراک دو مجموعه `{1, 2, 3, 4}` و `{3, 4, 5, 6}` کدام است؟', ['{1, 2}', '{3, 4}', '{5, 6}', '{1, 2, 3, 4, 5, 6}'], [1], 'اشتراک شامل اعضای مشترک هر دو مجموعه است که برابر ۳ و ۴ هستند.', 'easy', 1, ['مجموعه‌ها']),
            makeQ('g10-m1-q5', 'fill_blank', 'عددی که نه گویا است و نه صحیح، عدد ..... نامیده می‌شود.', [], ['گنگ', 'اصم', 'irrational'], 'اعدادی مانند جذر ۲ و عدد پی که نمایش اعشاری غیرتکراری و نامتناهی دارند، گنگ هستند.', 'medium', 1, ['اعداد حقیقی']),
          ],
          lesson: math10Lesson,
        },
        {
          title: 'پودمان دوم: توان و رادیکال',
          description: 'قوانین توان‌های صحیح و گویا و ساده‌سازی عبارات رادیکالی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-m2-q1', 'mcq', 'حاصل `(2^3) * (2^4)` برابر کدام گزینه است؟', ['2^7', '2^12', '4^7', '4^12'], [0], 'در ضرب توان‌های با پایه برابر، توان‌ها را جمع می‌کنیم: ۳ + ۴ = ۷.', 'easy', 1, ['توان']),
            makeQ('g10-m2-q2', 'mcq', 'ساده‌شده عبارت `√50` کدام است؟', ['2√5', '5√2', '10√5', '25√2'], [1], '50 برابر 25×2 است و جذر ۲۵ برابر ۵ است؛ پس جواب 5√2 می‌شود.', 'medium', 1, ['رادیکال']),
            makeQ('g10-m2-q3', 'true_false', 'حاصل هر عدد غیرصفر به توان صفر برابر ۱ است.', ['صحیح', 'غلط'], [0], 'طبق تعریف قوانین توان، اگر a ≠ 0 باشد، a^0 = 1.', 'easy', 1, ['توان']),
            makeQ('g10-m2-q4', 'short_answer', 'مقدار عددی `√(9 + 16)` چند است؟', [], ['5', 'پنج'], 'ابتدا داخل رادیکال جمع می‌شود (۲۵) و سپس جذر ۲۵ برابر ۵ به دست می‌آید.', 'easy', 1, ['رادیکال']),
          ],
        },
        {
          title: 'پودمان سوم: توابع و معادله خط',
          description: 'مفهوم تابع، دامنه، برد و رسم خط راست با شیب و عرض از مبدأ.',
          difficulty: 'medium',
          questions: [
            ...math10Legacy.slice(3).map((q) => ({ ...q, id: `m3-${q.id}`, tags: q.tags ?? [] })),
            makeQ('g10-m3-q4', 'mcq', 'شیب خط با معادله `y = -3x + 7` کدام است؟', ['7', '-3', '3', '-7'], [1], 'در معادله استاندارد y = mx + b، ضریب x یعنی m برابر شیب خط است.', 'easy', 1, ['خط راست']),
          ],
        },
        {
          title: 'پودمان چهارم: نسبت‌های مثلثاتی',
          description: 'سینوس، کسینوس و تانژانت در مثلث قائم‌الزاویه و مسائل فنی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-m4-q1', 'mcq', 'در مثلث قائم‌الزاویه، نسبت ضلع مقابل به وتر چه نام دارد؟', ['کسینوس', 'تانژانت', 'سینوس', 'کتانژانت'], [2], 'سینوس یک زاویه حاده برابر نسبت ضلع مقابل به وتر است.', 'easy', 1, ['مثلثات']),
            makeQ('g10-m4-q2', 'true_false', 'مقدار `cos(60°)` برابر با `sin(30°)` است.', ['صحیح', 'غلط'], [0], 'هر دو مقدار برابر ۱/۲ یا ۰٫۵ هستند.', 'medium', 1, ['مثلثات']),
          ],
        },
        {
          title: 'پودمان پنجم: آمار و احتمال مقدماتی',
          description: 'محاسبه میانگین، میانه، نما و آشنایی با فضای نمونه.',
          difficulty: 'hard',
          questions: [
            makeQ('g10-m5-q1', 'mcq', 'میانگین داده‌های `12, 16, 18, 20, 14` کدام است؟', ['15', '16', '17', '18'], [1], 'مجموع داده‌ها ۸۰ است و تقسیم بر تعداد (۵) برابر ۱۶ می‌شود.', 'easy', 1, ['آمار']),
            makeQ('g10-m5-q2', 'mcq', 'در پرتاب یک تاس سالم، احتمال آمدن عدد زوج چقدر است؟', ['1/6', '1/3', '1/2', '2/3'], [2], 'سه حالت مطلوب (۲، ۴، ۶) از ۶ حالت کل برابر ۱/۲ است.', 'medium', 1, ['احتمال']),
          ],
        },
      ]),
    },
    {
      id: 'g10-physics',
      gradeId: '10',
      category: 'basic',
      structureType: 'module',
      title: 'فیزیک',
      description: 'اندازه‌گیری، کار و انرژی، ویژگی‌های مواد، دما و گرما و قانون اهم.',
      accentColor: '#2878C8',
      icon: 'Atom',
      imageUrl: '/assets/subjects/g10-physics.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 5,
      units: makeFiveModules('g10-physics', [
        {
          title: 'پودمان اول: فیزیک و اندازه‌گیری',
          description: 'کمیت‌های اصلی و فرعی، یکاهای SI و نمادگذاری علمی.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-ph1-1', 'mcq', 'یکای استاندارد زمان در دستگاه بین‌المللی یکاها (SI) کدام است؟', ['دقیقه', 'ثانیه', 'ساعت', 'میلی‌ثانیه'], [1], 'یکای اصلی زمان در SI ثانیه (s) است.', 'easy', 1, ['اندازه‌گیری']),
            makeQ('g10-ph1-2', 'mcq', 'کدام کمیت جزو کمیت‌های اصلی SI محسوب می‌شود؟', ['سرعت', 'نیرو', 'جرم', 'چگالی'], [2], 'جرم، طول و زمان کمیت‌های اصلی هستند؛ سرعت، نیرو و چگالی فرعی‌اند.', 'easy', 1, ['SI']),
            makeQ('g10-ph1-3', 'true_false', 'نمادگذاری علمی عدد ۵۰۰۰ برابر `5 × 10^3` است.', ['صحیح', 'غلط'], [0], 'عدد اول باید بین ۱ تا ۱۰ باشد و در توان مناسبی از ۱۰ ضرب شود.', 'easy', 1, ['نماد علمی']),
          ],
        },
        {
          title: 'پودمان دوم: کار، انرژی و توان',
          description: 'مفهوم کار، انرژی جنبشی و پتانسیل و محاسبه توان مصرفی دستگاه‌ها.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-ph2-1', 'mcq', 'یکای استاندارد انرژی و کار در SI چیست؟', ['وات', 'نیوتون', 'ژول', 'پاسکال'], [2], 'کار و انرژی بر حسب ژول (J) و توان بر حسب وات (W) اندازه‌گیری می‌شوند.', 'easy', 1, ['انرژی']),
            makeQ('g10-ph2-2', 'mcq', 'یک منبع تغذیه کامپیوتر با توان ۳۰۰ وات در مدت ۱۰ ثانیه چند ژول انرژی مصرف می‌کند؟', ['30', '300', '3000', '30000'], [2], 'انرژی برابر است با توان ضربدر زمان: 300 × 10 = 3000 ژول.', 'medium', 1, ['توان']),
          ],
        },
        {
          title: 'پودمان سوم: ویژگی‌های فیزیکی مواد',
          description: 'فشار، چگالی و کاربرد آن در سامانه‌های خنک‌کننده.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-ph3-1', 'mcq', 'رابطه محاسبه چگالی کدام است؟', ['جرم × حجم', 'جرم ÷ حجم', 'حجم ÷ جرم', 'نیرو ÷ مساحت'], [1], 'چگالی برابر نسبت جرم جسم به حجم آن است.', 'easy', 1, ['چگالی']),
          ],
        },
        {
          title: 'پودمان چهارم: دما و گرما',
          description: 'مقیاس‌های دما، انتقال گرما و مدیریت حرارتی پردازنده.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-ph4-1', 'mcq', 'انتقال گرما از سطح پردازنده به هیت‌سینک فلزی عمدتاً به کدام روش انجام می‌شود؟', ['رسانش', 'تابش', 'همرفت آزاد', 'تبخیر'], [0], 'در جامدات و بین سطوح در تماس مستقیم، انتقال گرما از طریق رسانش صورت می‌گیرد.', 'medium', 1, ['گرما']),
          ],
        },
        {
          title: 'پودمان پنجم: الکتریسیته و قانون اهم',
          description: 'ولتاژ، جریان، مقاومت و توان در مدارهای الکتریکی ساده.',
          difficulty: 'hard',
          questions: [
            makeQ('g10-ph5-1', 'mcq', 'اگر دو سر مقاومتی ۶ اهمی به ولتاژ ۱۲ ولت متصل شود، جریان چند آمپر است؟', ['0.5', '2', '6', '72'], [1], 'طبق قانون اهم I = V / R = 12 / 6 = 2 آمپر.', 'medium', 1, ['قانون اهم']),
            makeQ('g10-ph5-2', 'fill_blank', 'در قانون اهم، حاصل‌ضرب جریان در مقاومت برابر ..... است.', [], ['ولتاژ', 'اختلاف پتانسیل', 'V'], 'رابطه قانون اهم به شکل V = I × R بیان می‌شود.', 'easy', 1, ['قانون اهم']),
          ],
        },
      ]),
    },

    // --- غیرفنی (پودمان‌محور) ---
    {
      id: 'g10-workplace',
      gradeId: '10',
      category: 'non_technical',
      structureType: 'module',
      title: 'الزامات محیط کار',
      description: 'ایمنی، بهداشت حرفه‌ای، ارگونومی کار با رایانه و اخلاق حرفه‌ای.',
      accentColor: '#C88424',
      icon: 'Briefcase',
      imageUrl: '/assets/subjects/g10-workplace.svg',
      defaultDurationMinutes: 10,
      passScore: 60,
      isPublished: true,
      sortOrder: 6,
      units: makeFiveModules('g10-workplace', [
        {
          title: 'پودمان اول: ایمنی و بهداشت کارگاه',
          description: 'پیشگیری از حوادث برق‌گرفتگی، آتش‌سوزی و شناخت تابلوهای ایمنی.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-wp1-1', 'mcq', 'در کارگاه کامپیوتر هنگام وقوع آتش‌سوزی ناشی از تجهیزات برقی، استفاده از کدام خاموش‌کننده مجاز است؟', ['آب', 'گاز CO2', 'کف مرطوب', 'هیچ‌کدام'], [1], 'آب رسانا است و خطر برق‌گرفتگی دارد؛ برای آتش‌سوزی‌های برقی از کپسول CO2 یا پودر خشک استفاده می‌شود.', 'easy', 1, ['ایمنی']),
            makeQ('g10-wp1-2', 'true_false', 'رنگ قرمز در تابلوهای ایمنی معمولاً نشانه خطر، ممنوعیت یا تجهیزات اطفای حریق است.', ['صحیح', 'غلط'], [0], 'رنگ قرمز طبق استاندارد برای هشدار خطر و ممنوعیت به کار می‌رود.', 'easy', 1, ['تابلوها']),
          ],
        },
        {
          title: 'پودمان دوم: ارگونومی و سلامت کار با رایانه',
          description: 'نحوه صحیح نشستن، فاصله چشم تا نمایشگر و پیشگیری از خستگی عضلانی.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-wp2-1', 'mcq', 'فاصله مناسب چشم تا نمایشگر در کار طولانی با رایانه تقریباً چقدر است؟', ['۲۰ سانتی‌متر', '۵۰ تا ۷۰ سانتی‌متر', '۱۵۰ سانتی‌متر', '۱۰ سانتی‌متر'], [1], 'فاصله ۵۰ تا ۷۰ سانتی‌متر (حدود یک طول دست) فشار بر چشم و گردن را کاهش می‌دهد.', 'easy', 1, ['ارگونومی']),
            makeQ('g10-wp2-2', 'true_false', 'قانون ۲۰-۲۰-۲۰ توصیه می‌کند هر ۲۰ دقیقه، ۲۰ ثانیه به نقطه‌ای در فاصله دور نگاه کنید.', ['صحیح', 'غلط'], [0], 'این تمرین از خستگی چشم هنگام کار با نمایشگر جلوگیری می‌کند.', 'easy', 1, ['سلامت چشم']),
          ],
        },
        {
          title: 'پودمان سوم: قوانین کار و حقوق حرفه‌ای',
          description: 'آشنایی با قراردادها، وظایف کارفرما و کارگر و فرهنگ سازمانی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-wp3-1', 'mcq', 'مهم‌ترین اصل در حفاظت از اطلاعات محرمانه مشتریان چیست؟', ['انتشار آزادانه', 'رعایت رازداری و امنیت داده', 'حذف نسخه‌های پشتیبان', 'استفاده از رمز مشترک'], [1], 'رازداری حرفه‌ای و حفاظت از داده‌ها از اصول کلیدی اخلاق کاری است.', 'easy', 1, ['اخلاق حرفه‌ای']),
          ],
        },
        {
          title: 'پودمان چهارم: کار تیمی و ارتباط مؤثر',
          description: 'مدیریت زمان، تقسیم وظایف و حل تعارض در پروژه‌های گروهی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-wp4-1', 'mcq', 'در یک تیم فنی، کدام مورد به موفقیت پروژه کمک بیشتری می‌کند؟', ['ابهام در شرح وظایف', 'ارتباط شفاف و تقسیم وظایف مشخص', 'پنهان کردن خطاها', 'کار بدون برنامه'], [1], 'شفافیت در ارتباط و تعیین مسئولیت هر عضو از دوباره‌کاری جلوگیری می‌کند.', 'easy', 1, ['کار تیمی']),
          ],
        },
        {
          title: 'پودمان پنجم: محیط زیست و پسماند الکترونیک',
          description: 'مدیریت سبز قطعات فرسوده و کاهش مصرف انرژی.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-wp5-1', 'true_false', 'باتری‌های فرسوده و قطعات الکترونیکی باید به مراکز تخصصی بازیافت تحویل داده شوند.', ['صحیح', 'غلط'], [0], 'پسماندهای الکترونیک حاوی مواد سنگین مضر برای محیط زیست هستند.', 'easy', 1, ['محیط زیست']),
          ],
        },
      ]),
    },

    // --- عمومی (فصل‌محور) ---
    {
      id: 'g10-dini-1',
      gradeId: '10',
      category: 'general',
      structureType: 'chapter',
      title: 'دینی ۱',
      description: 'هدف زندگی، شناخت خود، هدایت الهی و مبانی اعتقادی و اخلاقی پایه دهم.',
      accentColor: '#20A477',
      icon: 'BookOpen',
      imageUrl: '/assets/subjects/g10-dini-1.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 7,
      units: makeChapters('g10-dini-1', [
        {
          title: 'فصل اول: هدف زندگی و شناخت انسان',
          description: 'جایگاه اختیار، تفکر و انتخاب مسیر درست در زندگی.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-dn1-1', 'mcq', 'کدام ویژگی، انسان را برای انتخاب هدف آگاهانه از سایر موجودات متمایز می‌کند؟', ['قدرت بدنی', 'عقل و اختیار', 'سرعت حرکت', 'غریزه محض'], [1], 'عقل و قدرت اختیار به انسان امکان انتخاب آگاهانه مسیر زندگی را می‌دهد.', 'easy', 1, ['شناخت انسان']),
            makeQ('g10-dn1-2', 'true_false', 'داشتن هدف مشخص در زندگی به تصمیم‌گیری بهتر و آرامش بیشتر کمک می‌کند.', ['صحیح', 'غلط'], [0], 'هدف‌مندی مسیر انتخاب‌ها و برنامه‌ریزی فردی را روشن می‌سازد.', 'easy', 1, ['هدف زندگی']),
          ],
        },
        {
          title: 'فصل دوم: هدایت الهی و معنویت',
          description: 'آشنایی با نیاز انسان به راهنمای مطمئن و نقش قرآن و پیامبران.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-dn2-1', 'mcq', 'مهم‌ترین ابزار شناخت راه‌های سعادت و جلوگیری از گمراهی از نظر دین چیست؟', ['تقلید کورکورانه', 'وحی در کنار تعقل', 'شتاب‌زدگی', 'پیروی از هیجان'], [1], 'همراهی عقل و وحی مسیر متعادل و مطمئن برای رشد معنوی انسان فراهم می‌کند.', 'easy', 1, ['هدایت']),
          ],
        },
      ]),
    },
    {
      id: 'g10-farsi-1',
      gradeId: '10',
      category: 'general',
      structureType: 'chapter',
      title: 'فارسی و نگارش ۱',
      description: 'درک مطلب ادبی، آرایه‌های زبانی، املا و اصول نگارش بند و گزارش پایه دهم.',
      accentColor: '#3B82C4',
      icon: 'FileText',
      imageUrl: '/assets/subjects/g10-farsi-1.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 8,
      units: makeChapters('g10-farsi-1', [
        {
          title: 'فصل اول: ساختار جمله و آرایه‌های ادبی',
          description: 'شناخت اجزای جمله، تشبیه، کنایه و نقش‌های دستوری.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-fa1-1', 'mcq', 'در جمله «دانش همچون چراغی راه را روشن می‌کند» کدام آرایه ادبی به کار رفته است؟', ['تضاد', 'تشبیه', 'مبالغه', 'ایهام'], [1], 'دانش به چراغ مانند شده است که نمونه روشن تشبیه است.', 'easy', 1, ['آرایه‌ها']),
            makeQ('g10-fa1-2', 'mcq', 'در عبارت «علی کتاب را با دقت خواند»، واژه «کتاب» چه نقشی دارد؟', ['نهاد', 'فعل', 'مفعول', 'مسند'], [2], 'کتاب پذیرنده عمل خواندن است و با «را» به‌عنوان مفعول مشخص شده است.', 'easy', 1, ['دستور']),
          ],
        },
        {
          title: 'فصل دوم: اصول نگارش بند و متن رسمی',
          description: 'جمله موضوع، جملات پشتیبان، علائم نگارشی و ویرایش متن.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-fa2-1', 'true_false', 'یک بند استاندارد معمولاً بر یک موضوع اصلی متمرکز است.', ['صحیح', 'غلط'], [0], 'وحدت موضوع خواندن و درک پیام هر بند را آسان‌تر می‌کند.', 'easy', 1, ['نگارش']),
          ],
        },
      ]),
    },
    {
      id: 'g10-media-literacy',
      gradeId: '10',
      category: 'general',
      structureType: 'chapter',
      title: 'تفکر و سواد رسانه‌ای',
      description: 'تحلیل پیام‌های رسانه‌ای، تشخیص اخبار جعلی و مصرف آگاهانه فضای مجازی.',
      accentColor: '#65A9E8',
      icon: 'Radio',
      imageUrl: '/assets/subjects/g10-media-literacy.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 9,
      units: makeChapters('g10-media-literacy', [
        {
          title: 'فصل اول: شناخت پیام رسانه‌ای',
          description: 'مخاطب، هدف پیام، زاویه دید و سوگیری در رسانه‌ها.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-ml1-1', 'mcq', 'نخستین گام هنگام مواجهه با یک خبر مهم و جنجالی در شبکه‌های اجتماعی چیست؟', ['بازنشر فوری آن', 'بررسی اعتبار منبع و تاریخ انتشار', 'نوشتن نظر هیجانی', 'ارسال به همه گروه‌ها'], [1], 'راستی‌آزمایی منبع و تطبیق با منابع معتبر از انتشار اخبار جعلی جلوگیری می‌کند.', 'easy', 1, ['راستی‌آزمایی']),
            makeQ('g10-ml1-2', 'true_false', 'تمام تصاویری که در فضای مجازی منتشر می‌شوند لزوماً واقعی و بدون دست‌کاری نیستند.', ['صحیح', 'غلط'], [0], 'تصاویر ممکن است ویرایش شده باشند یا خارج از بافت اصلی خود منتشر شوند.', 'easy', 1, ['تحلیل رسانه']),
          ],
        },
        {
          title: 'فصل دوم: رژیم مصرف رسانه و حریم خصوصی',
          description: 'مدیریت زمان حضور در شبکه‌های اجتماعی و حفاظت از داده‌های شخصی.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-ml2-1', 'mcq', 'کدام رفتار باعث کاهش خطر سوءاستفاده از هویت دیجیتال می‌شود؟', ['انتشار رمز عبور', 'اشتراک‌گذاری موقعیت لحظه‌ای با همه', 'تنظیم حریم خصوصی حساب و احراز هویت دو مرحله‌ای', 'نصب برنامه‌های ناشناس'], [2], 'مدیریت تنظیمات حریم خصوصی و فعال‌سازی تایید دومرحله‌ای امنیت حساب را بالا می‌برد.', 'easy', 1, ['حریم خصوصی']),
          ],
        },
      ]),
    },
    {
      id: 'g10-english-1',
      gradeId: '10',
      category: 'general',
      structureType: 'chapter',
      title: 'زبان ۱',
      description: 'واژگان پایه، گرامر زمان‌های اصلی، درک مطلب و اصطلاحات کاربردی زبان انگلیسی دهم.',
      accentColor: '#1E4068',
      icon: 'Languages',
      imageUrl: '/assets/subjects/g10-english-1.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 10,
      units: makeChapters('g10-english-1', [
        {
          title: 'فصل اول: Saving Nature & Future Tense',
          description: 'واژگان طبیعت و ساختار زمان آینده ساده با will و be going to.',
          difficulty: 'easy',
          questions: [
            makeQ('g10-en1-1', 'mcq', 'Choose the correct form: "Students _____ visit the lab tomorrow."', ['is going to', 'will', 'visited', 'visiting'], [1], 'برای بیان زمان آینده ساده از will + فعل ساده استفاده می‌شود.', 'easy', 1, ['Grammar']),
            makeQ('g10-en1-2', 'mcq', 'What is the opposite of "dangerous"?', ['safe', 'fast', 'heavy', 'short'], [0], 'کلمه safe به معنای امن و متضاد dangerous (خطرناک) است.', 'easy', 1, ['Vocabulary']),
          ],
        },
        {
          title: 'فصل دوم: Wonders of Creation & Adjectives',
          description: 'صفت‌های مقایسه‌ای و عالی و جملات توصیفی پایه.',
          difficulty: 'medium',
          questions: [
            makeQ('g10-en2-1', 'mcq', 'Choose the correct comparative form: "This laptop is _____ than the old one."', ['fast', 'faster', 'fastest', 'more fast'], [1], 'برای مقایسه دو چیز با صفت تک‌هجایی، پسوند -er اضافه می‌کنیم.', 'easy', 1, ['Adjectives']),
          ],
        },
      ]),
    },

    // ==================== پایه یازدهم — ۱۱ درس رسمی ====================
    // --- تخصصی کامپیوتر (پودمان‌محور) ---
    {
      id: 'g11-web-design',
      gradeId: '11',
      category: 'specialized',
      structureType: 'module',
      title: 'طراحی سایت',
      description: 'HTML، CSS، طراحی واکنش‌گرا، جاوااسکریپت مقدماتی و انتشار وب‌سایت.',
      accentColor: '#2878C8',
      icon: 'Globe',
      imageUrl: '/assets/subjects/g11-web-design.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 1,
      units: webLegacy
        ? webLegacy.modules.map((m, idx) => ({
            id: `g11-webd-m${idx + 1}`,
            number: m.number,
            title: m.title,
            description: m.description,
            difficulty: idx < 2 ? 'easy' : idx < 4 ? 'medium' : 'hard',
            isPublished: true,
            questions: m.questions.map((q) => ({ ...q, id: `webd-${q.id}`, tags: q.tags ?? [] })),
            lesson: m.lesson,
          }))
        : makeFiveModules('g11-webd', []),
    },
    {
      id: 'g11-content-creation',
      gradeId: '11',
      category: 'specialized',
      structureType: 'module',
      title: 'تولید محتوا',
      description: 'ویرایش تصویر (Photoshop)، گرافیک برداری، تدوین ویدئو، صداگذاری و تولید محتوای دیجیتال.',
      accentColor: '#172B4D',
      icon: 'Palette',
      imageUrl: '/assets/subjects/g11-content-creation.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 2,
      units: makeFiveModules('g11-cc', [
        {
          title: 'پودمان اول: مبانی تصویر و رنگ در فتوشاپ',
          description: 'تفاوت تصاویر پیکسلی و برداری، مدل‌های رنگی RGB و CMYK و لایه‌ها.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-cc1-1', 'mcq', 'کدام مدل رنگی برای نمایش تصاویر در نمایشگر و وب استاندارد است؟', ['CMYK', 'RGB', 'Grayscale', 'Pantone'], [1], 'مدل رنگی RGB بر پایه نورهای قرمز، سبز و آبی برای صفحه‌نمایش‌ها طراحی شده است.', 'easy', 1, ['مدل رنگی']),
            makeQ('g11-cc1-2', 'mcq', 'کدام فرمت تصویری از پس‌زمینه شفاف (Transparency) پشتیبانی می‌کند؟', ['JPG', 'BMP', 'PNG', 'TXT'], [2], 'فرمت PNG از کانال شفافیت (Alpha) پشتیبانی کرده و افت کیفیت ندارد.', 'easy', 1, ['فرمت تصویر']),
          ],
        },
        {
          title: 'پودمان دوم: کار با لایه‌ها و ابزارهای انتخاب',
          description: 'ماسک لایه، انتخاب دقیق سوژه و ویرایش غیرمخرب.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-cc2-1', 'true_false', 'استفاده از Layer Mask در فتوشاپ امکان ویرایش غیرمخرب تصویر را فراهم می‌کند.', ['صحیح', 'غلط'], [0], 'ماسک لایه بدون حذف دائم پیکسل‌ها بخش‌هایی از لایه را پنهان یا آشکار می‌سازد.', 'easy', 1, ['لایه‌ها']),
          ],
        },
        {
          title: 'پودمان سوم: طراحی گرافیک برداری (Vector)',
          description: 'منحنی‌های Bezier، طراحی لوگو، آیکون و مزیت مقیاس‌پذیری بدون افت کیفیت.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-cc3-1', 'mcq', 'مهم‌ترین مزیت تصاویر برداری (مانند SVG) نسبت به تصاویر پیکسلی چیست؟', ['حجم همیشه چند گیگابایتی', 'بزرگ‌نمایی بدون افت کیفیت', 'نیاز به رنگ فقط سیاه‌وسفید', 'عدم پشتیبانی در وب'], [1], 'تصاویر برداری با روابط ریاضی رسم می‌شوند و در هر اندازه‌ای کاملاً شفاف می‌مانند.', 'easy', 1, ['Vector']),
          ],
        },
        {
          title: 'پودمان چهارم: تدوین ویدئو و صدا',
          description: 'برش ویدئو در تایم‌لاین، تنظیم سطح صدا، زیرنویس و خروجی MP4.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-cc4-1', 'mcq', 'نرخ فریم (Frame Rate) رایج در ویدئوهای آموزشی روان کدام است؟', ['۵ فریم بر ثانیه', '۳۰ فریم بر ثانیه', '۲ فریم بر ثانیه', '۱ فریم بر ثانیه'], [1], 'نرخ ۳۰ فریم بر ثانیه حرکت طبیعی و روان با حجم فایل متعادل ایجاد می‌کند.', 'easy', 1, ['ویدئو']),
          ],
        },
        {
          title: 'پودمان پنجم: سناریونویسی و انتشار محتوا',
          description: 'ساختار پیام، کپی‌رایت و بهینه‌سازی خروجی برای وب و شبکه‌های اجتماعی.',
          difficulty: 'hard',
          questions: [
            makeQ('g11-cc5-1', 'true_false', 'رعایت حقوق نشر (کپی‌رایت) و ذکر منبع تصاویر و موسیقی‌های استفاده‌شده الزامی است.', ['صحیح', 'غلط'], [0], 'احترام به حقوق پدیدآورندگان بخش مهمی از اخلاق حرفه‌ای تولید محتواست.', 'easy', 1, ['کپی‌رایت']),
          ],
        },
      ]),
    },

    // --- پایه (پودمان‌محور) ---
    {
      id: 'g11-chemistry',
      gradeId: '11',
      category: 'basic',
      structureType: 'module',
      title: 'شیمی',
      description: 'ساختار اتم، پیوندهای شیمیایی، نیمه‌رساناها، خوردگی، باتری‌ها و پلیمرها.',
      accentColor: '#20A477',
      icon: 'FlaskConical',
      imageUrl: '/assets/subjects/g11-chemistry.svg',
      defaultDurationMinutes: 10,
      passScore: 60,
      isPublished: true,
      sortOrder: 3,
      units: makeFiveModules('g11-chemistry', [
        {
          title: 'پودمان اول: ساختار اتم و نیمه‌رساناها',
          description: 'ذرات زیراتمی، عدد اتمی و نقش سیلیسیم در تراشه‌ها.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-ch1-1', 'mcq', 'کدام عنصر مهم‌ترین نیمه‌رسانا در ساخت پردازنده‌ها است؟', ['آهن', 'سیلیسیم (Si)', 'سرب', 'سدیم'], [1], 'سیلیسیم به دلیل ویژگی‌های نیمه‌رسانایی ماده اصلی ساخت تراشه‌ها است.', 'easy', 1, ['نیمه‌رسانا']),
            makeQ('g11-ch1-2', 'true_false', 'پروتون دارای بار الکتریکی مثبت است.', ['صحیح', 'غلط'], [0], 'پروتون مثبت، الکترون منفی و نوترون خنثی است.', 'easy', 1, ['اتم']),
          ],
        },
        {
          title: 'پودمان دوم: پیوندهای شیمیایی و رسانایی',
          description: 'تفاوت پیوند یونی، کووالانسی و فلزی.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-ch2-1', 'mcq', 'چرا مس در ساخت سیم‌ها و بردهای الکترونیکی کاربرد دارد؟', ['عایق کامل است', 'رسانایی الکتریکی بالایی دارد', 'مایع است', 'واکنش‌پذیر است'], [1], 'مس رسانای عالی جریان برق و گرما است.', 'easy', 1, ['فلزات']),
          ],
        },
        {
          title: 'پودمان سوم: واکنش‌های شیمیایی و خوردگی',
          description: 'اکسایش فلزات و حفاظت از اتصالات.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-ch3-1', 'mcq', 'رطوبت زیاد باعث تسریع کدام پدیده روی اتصالات فلزی می‌شود؟', ['اکسایش و خوردگی', 'رسانایی کامل', 'سرد شدن', 'جامد شدن'], [0], 'رطوبت و اکسیژن باعث اکسایش و افت کیفیت اتصالات می‌شوند.', 'easy', 1, ['خوردگی']),
          ],
        },
        {
          title: 'پودمان چهارم: انرژی شیمیایی و باتری‌ها',
          description: 'باتری‌های لیتیوم-یون و نگهداری ایمن.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-ch4-1', 'fill_blank', 'باتری‌های رایج لپ‌تاپ و گوشی هوشمند از نوع .....-یون هستند.', [], ['لیتیوم', 'lithium', 'Li'], 'باتری‌های لیتیوم-یون چگالی انرژی بالا و وزن کمی دارند.', 'easy', 1, ['باتری']),
          ],
        },
        {
          title: 'پودمان پنجم: پلیمرها و مواد مدرن',
          description: 'پلاستیک‌های عایق، فیبر نوری و مواد دوستدار محیط زیست.',
          difficulty: 'hard',
          questions: [
            makeQ('g11-ch5-1', 'true_false', 'روکش کابل‌های شبکه معمولاً از پلیمرهای عایق ساخته می‌شود.', ['صحیح', 'غلط'], [0], 'پلیمرهایی مانند PVC مانع اتصال کوتاه می‌شوند.', 'easy', 1, ['پلیمر']),
          ],
        },
      ]),
    },
    {
      id: 'g11-math-2',
      gradeId: '11',
      category: 'basic',
      structureType: 'module',
      title: 'ریاضی ۲',
      description: 'معادله درجه دوم، لگاریتم، دنباله‌ها، آمار تحلیلی و حد پایه.',
      accentColor: '#3B82C4',
      icon: 'Sigma',
      imageUrl: '/assets/subjects/g11-math-2.svg',
      defaultDurationMinutes: 12,
      passScore: 60,
      isPublished: true,
      sortOrder: 4,
      units: makeFiveModules('g11-math-2', [
        {
          title: 'پودمان اول: معادله درجه دوم و سهمی',
          description: 'روش دلتا، ریشه‌های معادله و ویژگی‌های نمودار سهمی.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-m2-1-1', 'mcq', 'اگر دلتای معادله درجه دوم برابر صفر باشد، معادله چند ریشه حقیقی دارد؟', ['هیچ‌کدام', 'یک ریشه مضاعف', 'دو ریشه متمایز', 'بی‌نهایت'], [1], 'وقتی Δ = 0 باشد، معادله یک ریشه حقیقی مضاعف دارد.', 'easy', 1, ['معادله درجه دوم']),
            makeQ('g11-m2-1-2', 'mcq', 'حاصل‌جمع ریشه‌های معادله `x^2 - 5x + 6 = 0` کدام است؟', ['-5', '5', '6', '-6'], [1], 'مجموع ریشه‌ها برابر -b/a = 5 است.', 'medium', 1, ['ویت']),
          ],
        },
        {
          title: 'پودمان دوم: لگاریتم و توابع نمایی',
          description: 'مفهوم لگاریتم در مبنای ۲ و ۱۰.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-m2-2-1', 'mcq', 'مقدار `log2(32)` کدام است؟', ['4', '5', '6', '16'], [1], 'زیرا 2^5 = 32.', 'easy', 1, ['لگاریتم']),
            makeQ('g11-m2-2-2', 'fill_blank', 'مقدار `log10(1000)` برابر ..... است.', [], ['3', 'سه'], 'زیرا 10^3 = 1000.', 'easy', 1, ['لگاریتم']),
          ],
        },
        {
          title: 'پودمان سوم: دنباله‌های حسابی و هندسی',
          description: 'جمله عمومی و مجموع جملات.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-m2-3-1', 'mcq', 'جمله چهارم دنباله حسابی `3, 7, 11, ...` کدام است؟', ['13', '14', '15', '17'], [2], 'قدر نسبت ۴ است؛ پس ۱۱ + ۴ = ۱۵.', 'easy', 1, ['دنباله']),
          ],
        },
        {
          title: 'پودمان چهارم: آمار تحلیلی و پراکندگی',
          description: 'دامنه تغییرات، واریانس و انحراف معیار.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-m2-4-1', 'true_false', 'انحراف معیار میزان پراکندگی داده‌ها حول میانگین را نشان می‌دهد.', ['صحیح', 'غلط'], [0], 'هرچه انحراف معیار کوچکتر باشد، داده‌ها به میانگین نزدیک‌ترند.', 'medium', 1, ['آمار']),
          ],
        },
        {
          title: 'پودمان پنجم: آشنایی با حد و نرخ تغییر',
          description: 'مفهوم شهودی حد تابع.',
          difficulty: 'hard',
          questions: [
            makeQ('g11-m2-5-1', 'mcq', 'حاصل حد `lim(x->3) (2x + 1)` کدام است؟', ['5', '6', '7', '8'], [2], 'با جایگذاری x = 3 حاصل برابر ۷ می‌شود.', 'easy', 1, ['حد']),
          ],
        },
      ]),
    },

    // --- غیرفنی (پودمان‌محور) ---
    {
      id: 'g11-entrepreneurship',
      gradeId: '11',
      category: 'non_technical',
      structureType: 'module',
      title: 'کارآفرینی',
      description: 'ایده‌پردازی، مدل کسب‌وکار (BMC)، مدیریت پروژه و بازاریابی دیجیتال.',
      accentColor: '#C88424',
      icon: 'Rocket',
      imageUrl: '/assets/subjects/g11-entrepreneurship.svg',
      defaultDurationMinutes: 10,
      passScore: 60,
      isPublished: true,
      sortOrder: 5,
      units: makeFiveModules('g11-entrepreneurship', [
        {
          title: 'پودمان اول: فرصت‌شناسی و ایده‌پردازی',
          description: 'تشخیص نیاز بازار و ارزیابی ایده‌های نوآورانه.',
          difficulty: 'easy',
          questions: entLegacy.slice(0, 3).map((q) => ({ ...q, tags: q.tags ?? [] })),
        },
        {
          title: 'پودمان دوم: بوم مدل کسب‌وکار و MVP',
          description: 'ارزش پیشنهادی، شناخت مشتری و کمینه محصول پذیرفتنی.',
          difficulty: 'medium',
          questions: entLegacy.slice(3).map((q) => ({ ...q, tags: q.tags ?? [] })),
        },
        {
          title: 'پودمان سوم: مدیریت پروژه و تیم',
          description: 'هدف‌گذاری SMART و برنامه‌ریزی.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-ent3-1', 'mcq', 'در روش SMART حرف M نشانه کدام ویژگی هدف است؟', ['مبهم', 'قابل اندازه‌گیری (Measurable)', 'گران‌قیمت', 'تخیلی'], [1], 'اهداف باید مشخص و قابل اندازه‌گیری باشند.', 'easy', 1, ['SMART']),
          ],
        },
        {
          title: 'پودمان چهارم: بازاریابی دیجیتال',
          description: 'شناخت مخاطب هدف و معرفی محصول.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-ent4-1', 'mcq', 'نخستین گام در بازاریابی یک محصول جدید چیست؟', ['تعیین مخاطب هدف و نیاز او', 'تبلیغات بدون برنامه', 'تغییر مداوم نام', 'حذف بازخورد'], [0], 'شناخت کاربر و نیاز واقعی او پایه بازاریابی موفق است.', 'easy', 1, ['بازاریابی']),
          ],
        },
        {
          title: 'پودمان پنجم: برنامه‌ریزی مالی ساده',
          description: 'هزینه ثابت و متغیر و نقطه سر‌به‌سر.',
          difficulty: 'hard',
          questions: [
            makeQ('g11-ent5-1', 'true_false', 'در نقطه سر‌به‌سر، مجموع درآمد برابر مجموع هزینه‌هاست.', ['صحیح', 'غلط'], [0], 'در این نقطه نه سود و نه زیان داریم.', 'easy', 1, ['مالی']),
          ],
        },
      ]),
    },
    {
      id: 'g11-modern-tech',
      gradeId: '11',
      category: 'non_technical',
      structureType: 'module',
      title: 'فناوری‌های نوین',
      description: 'رایانش ابری، اینترنت اشیا (IoT)، هوش مصنوعی کاربردی و امنیت سایبری نوین.',
      accentColor: '#2878C8',
      icon: 'Sparkles',
      imageUrl: '/assets/subjects/g11-modern-tech.svg',
      defaultDurationMinutes: 10,
      passScore: 60,
      isPublished: true,
      sortOrder: 6,
      units: makeFiveModules('g11-modern-tech', [
        {
          title: 'پودمان اول: رایانش ابری',
          description: 'مدل‌های خدماتی IaaS، PaaS و SaaS.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-mt1-1', 'mcq', 'کدام سرویس ابری نرم‌افزار آماده را در مرورگر ارائه می‌دهد؟', ['SaaS', 'IaaS', 'LAN', 'BIOS'], [0], 'SaaS مانند ابزارهای اداری آنلاین بدون نصب پیچیده استفاده می‌شود.', 'easy', 1, ['ابری']),
            makeQ('g11-mt1-2', 'true_false', 'مقیاس‌پذیری از مزایای کلیدی زیرساخت ابری است.', ['صحیح', 'غلط'], [0], 'در فضای ابری منابع متناسب با نیاز تغییر می‌کنند.', 'easy', 1, ['ابری']),
          ],
        },
        {
          title: 'پودمان دوم: اینترنت اشیا (IoT)',
          description: 'حسگرها و ارتباط هوشمند اشیا.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-mt2-1', 'mcq', 'وظیفه اصلی حسگر (Sensor) در خانه هوشمند چیست؟', ['دریافت داده از محیط', 'قطع اینترنت', 'ذخیره کاغذ', 'تعمیر کابل'], [0], 'حسگرها دما، نور یا حرکت را به داده دیجیتال تبدیل می‌کنند.', 'easy', 1, ['IoT']),
          ],
        },
        {
          title: 'پودمان سوم: هوش مصنوعی در صنایع',
          description: 'بینایی ماشین، پردازش زبان و اتوماسیون.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-mt3-1', 'mcq', 'تشخیص پلاک خودرو توسط دوربین هوشمند نمونه کدام حوزه است؟', ['بینایی ماشین', 'پارتیشن‌بندی', 'کابل‌کشی', 'BIOS'], [0], 'بینایی ماشین به رایانه امکان تحلیل تصویر و ویدئو را می‌دهد.', 'easy', 1, ['AI']),
          ],
        },
        {
          title: 'پودمان چهارم: امنیت سایبری نوین',
          description: 'حفاظت از داده‌های ابری و دستگاه‌های متصل.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-mt4-1', 'true_false', 'تغییر رمز پیش‌فرض دستگاه‌های IoT ضروری است.', ['صحیح', 'غلط'], [0], 'رمزهای پیش‌فرض به‌سادگی حدس زده می‌شوند.', 'easy', 1, ['امنیت']),
          ],
        },
        {
          title: 'پودمان پنجم: آینده مشاغل فناوری',
          description: 'مهارت‌های یادگیری مستمر و کار با ابزارهای نو.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-mt5-1', 'mcq', 'مهم‌ترین مهارت برای هماهنگی با تغییر فناوری‌های نوین چیست؟', ['خودآموزی و یادگیری مستمر', 'حفظ کردن بدون درک', 'دوری از ابزار جدید', 'کار بدون بازخورد'], [0], 'توانایی یادگیری مداوم مهم‌ترین مزیت در حوزه کامپیوتر است.', 'easy', 1, ['مهارت‌ها']),
          ],
        },
      ]),
    },

    // --- عمومی (فصل‌محور) ---
    {
      id: 'g11-farsi-2',
      gradeId: '11',
      category: 'general',
      structureType: 'chapter',
      title: 'فارسی و نگارش ۲',
      description: 'تحلیل متون کهن و معاصر، دستور زبان پیشرفته و نگارش تحلیلی پایه یازدهم.',
      accentColor: '#3B82C4',
      icon: 'FileText',
      imageUrl: '/assets/subjects/g11-farsi-2.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 7,
      units: makeChapters('g11-farsi-2', [
        {
          title: 'فصل اول: گنجینه ادب و درک مطلب',
          description: 'بررسی معنایی و مفهومی متون فارسی یازدهم.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-fa2-1', 'mcq', 'در متون ادبی، «تلمیح» به چه معناست؟', ['اشاره به داستان، آیه یا واقعه مشهور', 'آوردن کلمات هم‌آوا', 'تکرار یک حرف', 'مبالغه در صفت'], [0], 'تلمیح اشاره کوتاه شاعر یا نویسنده به یک داستان یا آیه شناخته‌شده است.', 'easy', 1, ['آرایه‌ها']),
          ],
        },
        {
          title: 'فصل دوم: نگارش گزارشی و استدلالی',
          description: 'سازمان‌دهی مقدمه، بدنه و نتیجه‌گیری.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-fa2-2', 'true_false', 'ارائه دلیل و شاهد معتبر در نگارش استدلالی متن را اقناعی‌تر می‌کند.', ['صحیح', 'غلط'], [0], 'پشتیبانی ادعا با مثال و دلیل ساختار نوشتار را تقویت می‌کند.', 'easy', 1, ['نگارش']),
          ],
        },
      ]),
    },
    {
      id: 'g11-environment',
      gradeId: '11',
      category: 'general',
      structureType: 'chapter',
      title: 'انسان و محیط زیست',
      description: 'آب، خاک، هوا، تنوع زیستی، انرژی‌های تجدیدپذیر و توسعه پایدار.',
      accentColor: '#20A477',
      icon: 'Leaf',
      imageUrl: '/assets/subjects/g11-environment.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 8,
      units: makeChapters('g11-environment', [
        {
          title: 'فصل اول: آب، هوا و منابع طبیعی',
          description: 'مدیریت مصرف آب، آلودگی هوا و راهکارهای کاهش آن.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-env1-1', 'mcq', 'کدام گزینه جزو انرژی‌های تجدیدپذیر و پاک به شمار می‌رود؟', ['زغال‌سنگ', 'انرژی خورشیدی و بادی', 'نفت خام', 'گاز طبیعی'], [1], 'انرژی‌های خورشیدی و بادی تمام‌نشدنی هستند و آلایندگی کمتری ایجاد می‌کنند.', 'easy', 1, ['انرژی پاک']),
            makeQ('g11-env1-2', 'true_false', 'پسماندهای الکترونیک را نباید همراه زباله‌های خانگی دفع کرد.', ['صحیح', 'غلط'], [0], 'این پسماندها ممکن است خاک و آب‌های زیرزمینی را آلوده کنند.', 'easy', 1, ['پسماند']),
          ],
        },
        {
          title: 'فصل دوم: توسعه پایدار و تنوع زیستی',
          description: 'حفظ زیست‌بوم‌ها برای نسل‌های آینده.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-env2-1', 'mcq', 'هدف اصلی توسعه پایدار چیست؟', ['مصرف بی‌رویه منابع', 'تأمین نیاز امروز بدون آسیب به منابع نسل‌های آینده', 'توقف کامل صنعت', 'حذف فضاهای سبز'], [1], 'توسعه پایدار میان رشد اقتصادی، عدالت اجتماعی و حفاظت از محیط زیست تعادل برقرار می‌کند.', 'easy', 1, ['توسعه پایدار']),
          ],
        },
      ]),
    },
    {
      id: 'g11-history',
      gradeId: '11',
      category: 'general',
      structureType: 'chapter',
      title: 'تاریخ',
      description: 'مرور تحولات تاریخ معاصر ایران و جهان با رویکرد تحلیلی و یادگیری ماندگار.',
      accentColor: '#C88424',
      icon: 'Landmark',
      imageUrl: '/assets/subjects/g11-history.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 9,
      units: makeChapters('g11-history', [
        {
          title: 'فصل اول: ایران در عصر قاجار و مشروطه',
          description: 'آشنایی با ریشه‌ها و پیامدهای نهضت مشروطیت.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-hi1-1', 'mcq', 'نهضت مشروطه در ایران عمدتاً با چه هدفی شکل گرفت؟', ['حذف کامل آموزش', 'قانون‌گرایی و ایجاد عدالت‌خانه و مجلس', 'افزایش مالیات', 'تعطیلی روزنامه‌ها'], [1], 'محدود کردن قدرت مطلقه و حاکمیت قانون مهم‌ترین خواسته مشروطه‌خواهان بود.', 'easy', 1, ['مشروطه']),
          ],
        },
        {
          title: 'فصل دوم: تحولات معاصر ایران',
          description: 'رویدادهای کلیدی سیاسی، اجتماعی و فرهنگی سده اخیر.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-hi2-1', 'true_false', 'ملی شدن صنعت نفت نقطه عطفی در استقلال اقتصادی ایران معاصر بود.', ['صحیح', 'غلط'], [0], 'نهضت ملی شدن نفت در سال ۱۳۲۹ به تصویب رسید و جایگاه مهمی در تاریخ معاصر دارد.', 'easy', 1, ['نفت']),
          ],
        },
      ]),
    },
    {
      id: 'g11-dini-2',
      gradeId: '11',
      category: 'general',
      structureType: 'chapter',
      title: 'دینی ۲',
      description: 'امامت، مرجعیت، مسئولیت اجتماعی و سبک زندگی دینی پایه یازدهم.',
      accentColor: '#20A477',
      icon: 'Scale',
      imageUrl: '/assets/subjects/g11-dini-2.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 10,
      units: makeChapters('g11-dini-2', [
        {
          title: 'فصل اول: تداوم هدایت و ولایت',
          description: 'جایگاه هدایت الهی در حفظ پویایی جامعه.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-dn2-1-1', 'mcq', 'کدام اصل بر حفظ عدالت، صداقت و مسئولیت‌پذیری در جامعه تأکید دارد؟', ['بی‌تفاوتی اجتماعی', 'مسئولیت اجتماعی و امر به خیر', 'انزوای فردی', 'رقابت ناسالم'], [1], 'تعهد اجتماعی و کمک به رشد اخلاقی جامعه از محورهای اصلی درس دینی ۲ است.', 'easy', 1, ['اجتماعی']),
          ],
        },
        {
          title: 'فصل دوم: اخلاق فردی و اجتماعی',
          description: 'مهارت‌های ارتباطی سالم و کنترل خشم.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-dn2-2-1', 'true_false', 'خوش‌اخلاقی و انصاف در روابط اجتماعی اعتماد عمومی را افزایش می‌دهد.', ['صحیح', 'غلط'], [0], 'پایبندی به انصاف و صداقت اساس سلامت اجتماعی است.', 'easy', 1, ['اخلاق']),
          ],
        },
      ]),
    },
    {
      id: 'g11-english-2',
      gradeId: '11',
      category: 'general',
      structureType: 'chapter',
      title: 'زبان ۲',
      description: 'واژگان میانی، گرامر جملات، زمان حال کامل و مهارت خواندن پایه یازدهم.',
      accentColor: '#1E4068',
      icon: 'Languages',
      imageUrl: '/assets/subjects/g11-english-2.svg',
      defaultDurationMinutes: 8,
      passScore: 60,
      isPublished: true,
      sortOrder: 11,
      units: makeChapters('g11-english-2', [
        {
          title: 'فصل اول: Understanding People & Present Perfect',
          description: 'کاربرد have/has + p.p و واژگان ارتباطی.',
          difficulty: 'easy',
          questions: [
            makeQ('g11-en11-1', 'mcq', 'Choose the correct form: "She _____ finished her project yet?" -> "Has she _____ her project?"', ['finish', 'finishing', 'finished', 'finishes'], [2], 'در زمان حال کامل (Present Perfect) بعد از has از شکل سوم فعل استفاده می‌کنیم.', 'easy', 1, ['Grammar']),
          ],
        },
        {
          title: 'فصل دوم: Healthy Lifestyle & Gerunds',
          description: 'کاربرد اسم مصدر (-ing) و نکات سلامت و یادگیری.',
          difficulty: 'medium',
          questions: [
            makeQ('g11-en11-2', 'mcq', 'Choose the correct option: "_____ every day helps you stay healthy."', ['Walk', 'Walking', 'Walked', 'Walks'], [1], 'در جایگاه فاعل جمله از Gerund (فعل + ing) استفاده می‌شود.', 'easy', 1, ['Gerund']),
          ],
        },
      ]),
    },
  ];
}

export function createSeedSubjectImages(subjects: SubjectEntity[]): SubjectImageRecord[] {
  const now = new Date().toISOString();
  return subjects
    .filter((s) => Boolean(s.imageUrl))
    .map((s) => ({
      id: `img-${s.id}`,
      subjectId: s.id,
      url: s.imageUrl!,
      fileName: `${s.id}.svg`,
      mimeType: 'image/svg+xml',
      sizeBytes: 1800,
      isCustomUpload: false,
      uploadedAt: now,
      uploadedBy: null,
    }));
}

export function createSeedExams(subjects: SubjectEntity[]): ExamDefinition[] {
  const exams: ExamDefinition[] = [];
  const now = new Date().toISOString();
  for (const subject of subjects) {
    const totalQ = subject.units.reduce((sum, u) => sum + u.questions.length, 0);
    if (totalQ > 0) {
      exams.push({
        id: `exam-comp-${subject.id}`,
        gradeId: subject.gradeId,
        subjectId: subject.id,
        unitId: null,
        title: `آزمون جامع ${subject.title}`,
        mode: 'simulator',
        scope: 'comprehensive',
        durationMinutes: subject.defaultDurationMinutes,
        questionCount: Math.min(totalQ, 15),
        difficulty: 'mixed',
        isPublished: true,
        createdAt: now,
      });
    }
  }
  return exams;
}
