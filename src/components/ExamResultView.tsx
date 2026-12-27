import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { MODE_LABELS, type ExamAttemptRecord } from '../types/arena';
import { formatDurationPersian, formatScoreNumber, toFaDigits } from '../lib/format';
import { FormattedText } from './FormattedText';

interface ExamResultViewProps {
  attempt: ExamAttemptRecord;
  onBackToSubject: () => void;
  onRetake: () => void;
  onOpenMistakes: () => void;
}

export function ExamResultView({ attempt, onBackToSubject, onRetake, onOpenMistakes }: ExamResultViewProps) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, attempt.percent)) / 100) * circumference;
  const ringColor = attempt.percent >= 80 ? '#20A477' : attempt.percent >= 60 ? '#2878C8' : '#E9A23B';

  const message =
    attempt.percent >= 90
      ? 'فوق‌العاده! تسلط کاملی روی این مبحث نشان دادی.'
      : attempt.percent >= 75
        ? 'عملکرد عالی! با یک مرور کوتاه می‌توانی به نتیجه کامل برسی.'
        : attempt.percent >= 50
          ? 'شروع خوب! مرور پاسخ‌های تشریحی زیر نقاط ضعف را سریع برطرف می‌کند.'
          : 'جای نگرانی نیست؛ یادگیری با تمرین بیشتر شکل می‌گیرد. سؤالات اشتباه را دوباره مرور کن.';

  return (
    <div className="animate-gentle space-y-6">
      {/* Main Result Card */}
      <section className="rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 132 132" aria-label={`درصد موفقیت ${attempt.percent}`}>
                <circle cx="66" cy="66" r={radius} fill="none" stroke="#EEF4FB" strokeWidth="10" />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold text-[#172B4D] tabular-nums">
                  {toFaDigits(attempt.percent)}٪
                </span>
                <span className="text-[11px] font-medium text-[#718096]">
                  {attempt.passed ? 'قبول' : 'نیاز به تمرین'}
                </span>
              </div>
            </div>

            <div className="text-center sm:text-right">
              <p className="text-xs font-medium text-[#2878C8]">
                {MODE_LABELS[attempt.mode]} · {attempt.subjectTitle}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-[#172B4D]">{attempt.title}</h1>
              <p className="mt-2 max-w-lg text-sm leading-7 text-[#4A5B75]">{message}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={onRetake}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E63A8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>آزمون مجدد</span>
                </button>
                {attempt.wrongCount > 0 && (
                  <button
                    type="button"
                    onClick={onOpenMistakes}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F3CFD2] bg-[#FDEEEF] px-4 py-2 text-xs font-semibold text-[#C2414B] transition-colors hover:bg-[#FADCE0]"
                  >
                    <span>مرور هوشمند ({toFaDigits(attempt.reviewMovedIds?.length || attempt.wrongCount)})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToSubject}
                  className="rounded-xl border border-[#CBD8E6] bg-white px-4 py-2 text-xs font-semibold text-[#172B4D] transition-colors hover:bg-[#F6F9FD]"
                >
                  بازگشت به درس
                </button>
              </div>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4 md:w-auto md:grid-cols-2">
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-4 py-3 text-center">
              <p className="text-[11px] text-[#718096]">پاسخ صحیح</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#20A477] tabular-nums">
                {toFaDigits(attempt.correctCount)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-4 py-3 text-center">
              <p className="text-[11px] text-[#718096]">پاسخ غلط</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#E45B64] tabular-nums">
                {toFaDigits(attempt.wrongCount)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-4 py-3 text-center">
              <p className="text-[11px] text-[#718096]">بی‌پاسخ</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#4A5B75] tabular-nums">
                {toFaDigits(attempt.unansweredCount)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-4 py-3 text-center">
              <p className="text-[11px] text-[#718096]">زمان آزمون</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 text-xs font-bold text-[#172B4D] tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#718096]" />
                {formatDurationPersian(attempt.durationSeconds)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Detailed Explanations */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#172B4D]">تحلیل سؤال‌به‌سؤال</h2>
          <span className="text-xs text-[#718096] tabular-nums">
            نمره: {formatScoreNumber(attempt.score)} از {formatScoreNumber(attempt.maxScore)} · بی‌پاسخ:{' '}
            {toFaDigits(attempt.unansweredCount)}
          </span>
        </div>

        <div className="space-y-3">
          {attempt.details.map((d, idx) => (
            <div key={d.questionId} className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {d.isCorrect ? (
                    <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-[#20A477]" />
                  ) : (
                    <XCircle className="mt-1 h-5 w-5 shrink-0 text-[#E45B64]" />
                  )}
                  <div>
                    <p className="text-[11px] text-[#718096]">
                      سؤال {toFaDigits(idx + 1)}
                      {d.unitTitle ? ` · ${d.unitTitle}` : ''}
                    </p>
                    <p className="mt-1 text-sm font-semibold leading-7 text-[#172B4D]">
                      <FormattedText text={d.questionText} />
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-[#718096] tabular-nums">
                  {formatScoreNumber(d.earned)} / {formatScoreNumber(d.maxPoints)}
                </span>
              </div>

              {d.questionImages && d.questionImages.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2 pr-7 sm:grid-cols-4">
                  {d.questionImages.map((img) => (
                    <figure
                      key={img.url}
                      className="rounded-lg border border-[#E6ECF3] bg-white p-1.5 text-center"
                    >
                      <img src={img.url} alt={img.label} className="mx-auto h-16 w-full object-contain" />
                      <figcaption className="mt-1 text-[10px] font-bold text-[#172B4D]">{img.label}</figcaption>
                    </figure>
                  ))}
                </div>
              )}

              <div className="mt-3 grid gap-2 pr-7 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-[#F6F9FD] px-3 py-2 text-[#4A5B75]">
                  پاسخ تو:{' '}
                  <strong className="text-[#172B4D]">
                    {formatAnswerDisplay(d.userAnswer, d.questionOptions, d.questionType)}
                  </strong>
                </div>
                <div className="rounded-lg bg-[#E9F8F2] px-3 py-2 text-[#166B4E]">
                  پاسخ صحیح:{' '}
                  <strong>{formatAnswerDisplay(d.correctAnswer, d.questionOptions, d.questionType)}</strong>
                </div>
              </div>

              {d.feedbackMessage && (
                <p
                  className={`mr-7 mt-2.5 text-xs font-semibold ${
                    d.isCorrect ? 'text-[#166B4E]' : 'text-[#C2414B]'
                  }`}
                >
                  {d.feedbackMessage}
                </p>
              )}

              {d.explanation && (
                <p className="mr-7 mt-3 rounded-lg border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-xs leading-6 text-[#4A5B75]">
                  <FormattedText text={d.explanation} />
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function formatAnswerDisplay(
  value: ExamAttemptRecord['details'][number]['userAnswer'],
  options: string[],
  type: ExamAttemptRecord['details'][number]['questionType'],
): string {
  if (value === null || value === undefined || value === '') return 'بی‌پاسخ';
  if (type === 'mcq' || type === 'true_false') {
    const raw = Array.isArray(value) ? value[0] : value;
    const idx = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isInteger(idx) && options[idx] !== undefined) {
      return options[idx];
    }
    return String(raw ?? 'بی‌پاسخ');
  }
  if (type === 'multi' && Array.isArray(value)) {
    return value
      .map((v) => {
        const idx = Number(v);
        return Number.isInteger(idx) && options[idx] !== undefined ? options[idx] : String(v);
      })
      .join('، ');
  }
  if (Array.isArray(value)) {
    return value.filter(Boolean).join('، ') || 'بی‌پاسخ';
  }
  return String(value);
}
