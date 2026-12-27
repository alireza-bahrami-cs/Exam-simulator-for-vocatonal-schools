import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutGrid,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  MODE_LABELS,
  type AnswerValue,
  type CheckedPracticeFeedback,
  type PublicQuestion,
  type UserPublicProfile,
} from '../types/arena';
import { api, ApiError, type AttemptClientDTO } from '../lib/api';
import { isAnswered } from '../lib/evaluate';
import { formatTimer, toFaDigits } from '../lib/format';
import { FormattedText } from './FormattedText';

interface ExamRunnerProps {
  initialAttempt: AttemptClientDTO;
  onSubmitted: (attempt: AttemptClientDTO, user: UserPublicProfile) => void;
  onExit: () => void;
}

export function ExamRunner({ initialAttempt, onSubmitted, onExit }: ExamRunnerProps) {
  const [questions, setQuestions] = useState<PublicQuestion[]>(initialAttempt.questions);
  const [currentIndex, setCurrentIndex] = useState<number>(initialAttempt.currentIndex || 0);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(initialAttempt.answers ?? {});
  const [checkedMap, setCheckedMap] = useState<Record<string, CheckedPracticeFeedback>>(
    initialAttempt.checkedPractice ?? {},
  );
  const [flaggedIds, setFlaggedIds] = useState<string[]>(initialAttempt.flaggedIds ?? []);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => {
    if (!initialAttempt.durationLimitSeconds) return null;
    const elapsed = Math.floor((Date.now() - new Date(initialAttempt.startedAt).getTime()) / 1000);
    return Math.max(0, initialAttempt.durationLimitSeconds - elapsed);
  });
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [showConfirmExit, setShowConfirmExit] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);

  const isSimulator = initialAttempt.mode === 'simulator';
  const isAdaptive = initialAttempt.mode === 'adaptive';
  const currentQ = questions[currentIndex] ?? null;
  const currentAnswer = currentQ ? (answers[currentQ.id] ?? null) : null;
  const currentFeedback = currentQ && !isSimulator ? checkedMap[currentQ.id] ?? null : null;

  const answeredCount = useMemo(
    () => questions.filter((q) => isAnswered(answers[q.id] ?? null)).length,
    [questions, answers],
  );
  const unansweredCount = questions.length - answeredCount;

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submitRef = useRef<() => void>(() => {});
  const debounceTimerRef = useRef<number | null>(null);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitExam(initialAttempt.id, answersRef.current);
      onSubmitted(res.attempt, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ثبت آزمون با خطا مواجه شد.');
      setSubmitting(false);
    }
  }, [initialAttempt.id, onSubmitted, submitting]);

  submitRef.current = () => {
    void handleSubmit();
  };

  // Stable countdown timer for simulator exams (never recreates interval every second)
  const hasTimer = remainingSeconds !== null;
  useEffect(() => {
    if (!hasTimer) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(id);
          submitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasTimer]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const persistProgress = useCallback(
    (patch: { questionId?: string; answer?: AnswerValue; flaggedIds?: string[]; currentIndex?: number }) => {
      void api
        .saveAnswer(initialAttempt.id, patch)
        .then(() => setSaveWarning(null))
        .catch(() => {
          setSaveWarning('ذخیره موقت پاسخ با اختلال مواجه شد؛ هنگام ثبت نهایی دوباره ارسال می‌شود.');
        });
    },
    [initialAttempt.id],
  );

  const setQuestionAnswer = (value: AnswerValue, debounce = false) => {
    if (!currentQ || currentFeedback) return;
    setAnswers((prev) => ({ ...prev, [currentQ.id]: value }));
    if (debounce) {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      const qId = currentQ.id;
      debounceTimerRef.current = window.setTimeout(() => {
        persistProgress({ questionId: qId, answer: value });
      }, 600);
    } else {
      persistProgress({ questionId: currentQ.id, answer: value });
    }
  };

  const toggleFlag = () => {
    if (!currentQ) return;
    const next = flaggedIds.includes(currentQ.id)
      ? flaggedIds.filter((id) => id !== currentQ.id)
      : [...flaggedIds, currentQ.id];
    setFlaggedIds(next);
    persistProgress({ flaggedIds: next });
  };

  const goTo = (index: number) => {
    if (index < 0 || index >= questions.length) return;
    setCurrentIndex(index);
    setNavDrawerOpen(false);
    persistProgress({ currentIndex: index });
  };

  const handleCheck = async () => {
    if (!currentQ || isSimulator || checking || currentFeedback) return;
    if (!isAnswered(currentAnswer)) {
      setError('ابتدا پاسخ خود را انتخاب یا وارد کنید.');
      return;
    }
    setError(null);
    setChecking(true);
    try {
      const res = await api.checkAnswer(initialAttempt.id, {
        questionId: currentQ.id,
        answer: currentAnswer,
      });
      setCheckedMap((prev) => ({ ...prev, [currentQ.id]: res.feedback }));
      if (res.nextQuestion && !questions.some((q) => q.id === res.nextQuestion!.id)) {
        setQuestions((prev) => [...prev, res.nextQuestion!]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'بررسی پاسخ انجام نشد.');
    } finally {
      setChecking(false);
    }
  };

  if (!currentQ) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#E6ECF3] bg-white p-8 text-center">
        <p className="text-sm text-[#718096]">سؤالی برای نمایش وجود ندارد.</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#2878C8] px-5 py-2 text-sm font-semibold text-white"
        >
          بازگشت
        </button>
      </div>
    );
  }

  const isLast = currentIndex === questions.length - 1;
  const isFlagged = flaggedIds.includes(currentQ.id);
  const timerLow = remainingSeconds !== null && remainingSeconds <= 60;
  const progressPct = Math.round(((currentIndex + 1) / Math.max(1, questions.length)) * 100);

  const renderNavigatorGrid = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#172B4D]">نقشه سؤالات</h2>
        <span className="text-xs text-[#718096] tabular-nums">
          {toFaDigits(answeredCount)} / {toFaDigits(questions.length)}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q, idx) => {
          const answered = isAnswered(answers[q.id] ?? null);
          const flagged = flaggedIds.includes(q.id);
          const active = idx === currentIndex;
          const fb = !isSimulator ? checkedMap[q.id] : null;
          let cls = 'border-[#E6ECF3] bg-[#F6F9FD] text-[#4A5B75] hover:border-[#65A9E8]';
          if (fb) {
            cls = fb.isCorrect
              ? 'border-[#20A477] bg-[#E9F8F2] text-[#166B4E]'
              : 'border-[#E45B64] bg-[#FDEEEF] text-[#B8323B]';
          } else if (flagged) {
            cls = 'border-[#E9A23B] bg-[#FEF6E8] text-[#8B5A12]';
          } else if (answered) {
            cls = 'border-[#2878C8] bg-[#EAF3FF] text-[#1D4E89]';
          }
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => goTo(idx)}
              className={`flex h-10 items-center justify-center rounded-xl border text-xs font-bold transition-all tabular-nums ${cls} ${
                active ? 'ring-2 ring-[#2878C8] ring-offset-1' : ''
              }`}
              aria-label={`سؤال ${idx + 1}`}
            >
              {toFaDigits(idx + 1)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-[#E6ECF3] pt-3 text-[11px] text-[#718096]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[#E6ECF3] bg-[#F6F9FD]" />
          پاسخ داده نشده
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[#2878C8] bg-[#EAF3FF]" />
          پاسخ داده شده
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[#E9A23B] bg-[#FEF6E8]" />
          علامت‌گذاری‌شده
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm ring-2 ring-[#2878C8]" />
          سؤال جاری
        </span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F9FD] text-[#172B4D]">
      {/* Distraction-free Quiz Topbar */}
      <header className="sticky top-0 z-30 border-b border-[#E6ECF3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setShowConfirmExit(true)}
              aria-label="خروج از آزمون"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF] hover:text-[#172B4D]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#172B4D]">{initialAttempt.title}</p>
              <p className="truncate text-[11px] text-[#718096]">
                {MODE_LABELS[initialAttempt.mode]} · سؤال {toFaDigits(currentIndex + 1)} از{' '}
                {toFaDigits(questions.length)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {remainingSeconds !== null && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-bold tabular-nums ${
                  timerLow
                    ? 'border-[#E45B64] bg-[#FDEEEF] text-[#C2414B]'
                    : 'border-[#E6ECF3] bg-[#F6F9FD] text-[#172B4D]'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>{formatTimer(remainingSeconds)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setNavDrawerOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[#E6ECF3] bg-white px-3 text-xs font-semibold text-[#172B4D] lg:hidden"
            >
              <LayoutGrid className="h-4 w-4 text-[#2878C8]" />
              <span>نقشه</span>
            </button>
            <button
              type="button"
              onClick={() => setShowConfirmSubmit(true)}
              disabled={submitting}
              className="hidden items-center gap-1.5 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E63A8] sm:inline-flex"
            >
              <Send className="h-3.5 w-3.5" />
              <span>پایان و ثبت آزمون</span>
            </button>
          </div>
        </div>
        <div className="h-1 w-full bg-[#EEF4FB]">
          <div className="h-full bg-[#2878C8] transition-all duration-200" style={{ width: `${progressPct}%` }} />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Question Card */}
        <section className="lg:col-span-8">
          <div className="animate-gentle rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF3] pb-4">
              <div className="flex items-center gap-2 text-xs text-[#718096]">
                <span className="font-semibold text-[#2878C8] tabular-nums">
                  سؤال {toFaDigits(currentIndex + 1)}
                </span>
                <span>·</span>
                <span>سطح {DIFFICULTY_LABELS[currentQ.difficulty]}</span>
                <span>·</span>
                <span className="tabular-nums">{toFaDigits(currentQ.points)} امتیاز</span>
                {isAdaptive && (
                  <span className="inline-flex items-center gap-1 text-[#20A477] font-semibold">
                    · <Sparkles className="h-3.5 w-3.5" /> تطبیقی
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={toggleFlag}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isFlagged
                    ? 'border-[#E9A23B] bg-[#FEF6E8] text-[#8B5A12]'
                    : 'border-[#E6ECF3] bg-white text-[#718096] hover:text-[#172B4D]'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{isFlagged ? 'علامت‌گذاری شد' : 'علامت‌گذاری'}</span>
              </button>
            </div>

            <div className="mt-6 text-[17px] font-semibold leading-9 text-[#172B4D]">
              <FormattedText text={currentQ.text} />
            </div>

            {currentQ.imageUrls && currentQ.imageUrls.length > 0 && (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {currentQ.imageUrls.map((img) => (
                  <figure
                    key={img.url}
                    className="overflow-hidden rounded-xl border border-[#E6ECF3] bg-white p-2 text-center shadow-2xs"
                  >
                    <img
                      src={img.url}
                      alt={`تصویر ${img.label}`}
                      className="mx-auto h-28 w-full object-contain"
                    />
                    <figcaption className="mt-1.5 text-xs font-extrabold text-[#172B4D]">
                      {img.label}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}

            {/* Answer Controls */}
            <div className="mt-6 space-y-3">
              {(currentQ.type === 'mcq' || currentQ.type === 'true_false') &&
                currentQ.options.map((opt, idx) => {
                  const selected = currentAnswer === idx;
                  const fbCorrectIdx = currentFeedback?.correctAnswer;
                  const isRightOpt = currentFeedback && fbCorrectIdx === idx;
                  const isWrongPicked = currentFeedback && selected && !currentFeedback.isCorrect;

                  let style = 'border-[#E6ECF3] bg-white hover:border-[#65A9E8] hover:bg-[#F6F9FD]';
                  if (isRightOpt) style = 'border-[#20A477] bg-[#E9F8F2] text-[#166B4E]';
                  else if (isWrongPicked) style = 'border-[#E45B64] bg-[#FDEEEF] text-[#B8323B]';
                  else if (selected) style = 'border-[#2878C8] bg-[#EAF3FF] text-[#172B4D]';

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(currentFeedback)}
                      onClick={() => setQuestionAnswer(idx)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-4 text-right text-[15px] leading-7 transition-all ${style}`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${
                          selected
                            ? 'border-[#2878C8] bg-[#2878C8] text-white'
                            : 'border-[#CBD8E6] bg-white text-[#718096]'
                        }`}
                      >
                        {toFaDigits(idx + 1)}
                      </span>
                      <span className="flex-1">
                        <FormattedText text={opt} />
                      </span>
                    </button>
                  );
                })}

              {currentQ.type === 'multi' &&
                currentQ.options.map((opt, idx) => {
                  const selectedArr = Array.isArray(currentAnswer) ? currentAnswer.map(Number) : [];
                  const selected = selectedArr.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(currentFeedback)}
                      onClick={() => {
                        const next = selected
                          ? selectedArr.filter((i) => i !== idx)
                          : [...selectedArr, idx].sort((a, b) => a - b);
                        setQuestionAnswer(next);
                      }}
                      className={`flex w-full items-start gap-3 rounded-xl border p-4 text-right text-[15px] leading-7 transition-all ${
                        selected
                          ? 'border-[#2878C8] bg-[#EAF3FF] text-[#172B4D]'
                          : 'border-[#E6ECF3] bg-white hover:border-[#65A9E8]'
                      }`}
                    >
                      <span
                        className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold ${
                          selected ? 'border-[#2878C8] bg-[#2878C8] text-white' : 'border-[#CBD8E6] bg-white'
                        }`}
                      >
                        {selected ? '✓' : ''}
                      </span>
                      <span className="flex-1">
                        <FormattedText text={opt} />
                      </span>
                    </button>
                  );
                })}

              {(currentQ.type === 'fill_blank' || currentQ.type === 'short_answer') && (
                <div>
                  <label className="mb-2 block text-xs font-medium text-[#4A5B75]">پاسخ خود را تایپ کنید:</label>
                  <input
                    type="text"
                    dir="auto"
                    disabled={Boolean(currentFeedback)}
                    value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                    onChange={(e) => setQuestionAnswer(e.target.value, true)}
                    placeholder="پاسخ کوتاه..."
                    className="w-full rounded-xl border border-[#CBD8E6] bg-[#F6F9FD] px-4 py-3 text-sm text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
                  />
                </div>
              )}

              {currentQ.type === 'descriptive' && (
                <div>
                  <label className="mb-2 block text-xs font-medium text-[#4A5B75]">
                    پاسخ تشریحی خود را بنویسید:
                  </label>
                  <textarea
                    rows={3}
                    dir="auto"
                    disabled={Boolean(currentFeedback)}
                    value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                    onChange={(e) => setQuestionAnswer(e.target.value, true)}
                    placeholder="پاسخ خود را دقیق و خوانا بنویسید..."
                    className="w-full rounded-xl border border-[#CBD8E6] bg-[#F6F9FD] px-4 py-3 text-sm leading-7 text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
                  />
                </div>
              )}

              {currentQ.type === 'matching' && (
                <div className="space-y-3">
                  {currentQ.options.map((left, idx) => {
                    const arr = Array.isArray(currentAnswer)
                      ? currentAnswer.map(String)
                      : currentQ.options.map(() => '');
                    const choices = currentQ.matchingChoices ?? [];
                    return (
                      <div
                        key={idx}
                        className="flex flex-col gap-2 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span dir="auto" className="text-sm font-medium text-[#172B4D]">
                          <FormattedText text={left} />
                        </span>
                        <select
                          disabled={Boolean(currentFeedback)}
                          value={arr[idx] ?? ''}
                          onChange={(e) => {
                            const next = [...arr];
                            next[idx] = e.target.value;
                            setQuestionAnswer(next);
                          }}
                          className="rounded-lg border border-[#CBD8E6] bg-white px-3 py-2 text-xs text-[#172B4D] outline-none focus:border-[#2878C8]"
                        >
                          <option value="">انتخاب گزینه متناظر...</option>
                          {choices.map((ch, cIdx) => (
                            <option key={cIdx} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {saveWarning && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] font-medium text-amber-800">
                {saveWarning}
              </p>
            )}

            {error && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#FDEEEF] px-4 py-2.5 text-xs font-medium text-[#C2414B]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </p>
            )}

            {/* Instant Feedback (ONLY in non-simulator modes) */}
            {currentFeedback && !isSimulator && (
              <div
                className={`mt-6 rounded-2xl border p-4 ${
                  currentFeedback.isCorrect
                    ? 'border-[#B9E8D6] bg-[#E9F8F2] text-[#166B4E]'
                    : 'border-[#F3CFD2] bg-[#FDEEEF] text-[#9E2B34]'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  {currentFeedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5" />
                      <span>{currentFeedback.message || 'آفرین! پاسخ شما صحیح است.'}</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-5 w-5" />
                      <span>
                        {currentFeedback.message ||
                          'پاسخ شما صحیح نیست. این سؤال به بخش مرور هوشمند اضافه شد.'}
                      </span>
                    </>
                  )}
                </div>
                {currentFeedback.explanation && (
                  <p className="mt-2 text-sm leading-7">
                    <FormattedText text={currentFeedback.explanation} />
                  </p>
                )}
              </div>
            )}

            {/* Navigation Footer */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECF3] pt-5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => goTo(currentIndex - 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8E6] bg-white px-4 py-2.5 text-sm font-medium text-[#172B4D] transition-colors hover:bg-[#F6F9FD] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
                <span>قبلی</span>
              </button>

              <div className="flex items-center gap-2">
                {!isSimulator && !currentFeedback && (
                  <button
                    type="button"
                    disabled={checking}
                    onClick={handleCheck}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#20A477] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#198962] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{checking ? 'در حال بررسی...' : 'بررسی پاسخ'}</span>
                  </button>
                )}

                {!isLast ? (
                  <button
                    type="button"
                    onClick={() => goTo(currentIndex + 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2878C8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8]"
                  >
                    <span>سؤال بعدی</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmSubmit(true)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2878C8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8]"
                  >
                    <Send className="h-4 w-4" />
                    <span>ثبت نهایی آزمون</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Desktop Question Navigator */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-24 rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
            {renderNavigatorGrid()}
            <button
              type="button"
              onClick={() => setShowConfirmSubmit(true)}
              disabled={submitting}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2878C8] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8]"
            >
              <Send className="h-4 w-4" />
              <span>پایان و مشاهده کارنامه</span>
            </button>
          </div>
        </aside>
      </main>

      {/* Mobile Navigator Drawer */}
      {navDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-[#172B4D]/40 lg:hidden" onClick={() => setNavDrawerOpen(false)}>
          <div
            className="animate-gentle w-full rounded-t-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavigatorGrid()}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/40 p-4 backdrop-blur-[2px]">
          <div className="animate-gentle w-full max-w-sm rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#172B4D]">پایان و ثبت آزمون</h3>
            <p className="mt-2 text-sm leading-7 text-[#4A5B75]">
              {unansweredCount > 0
                ? `${toFaDigits(unansweredCount)} سؤال هنوز بدون پاسخ است. آیا مایلید آزمون همین حالا ثبت شود؟`
                : 'به همه سؤالات پاسخ داده‌اید. آیا برای دریافت کارنامه و امتیاز آماده‌اید؟'}
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmSubmit(false)}
                className="flex-1 rounded-xl border border-[#CBD8E6] py-2.5 text-sm font-medium text-[#172B4D]"
              >
                ادامه آزمون
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowConfirmSubmit(false);
                  void handleSubmit();
                }}
                className="flex-1 rounded-xl bg-[#2878C8] py-2.5 text-sm font-semibold text-white hover:bg-[#1E63A8]"
              >
                {submitting ? 'در حال ثبت...' : 'ثبت نهایی'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {showConfirmExit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/40 p-4 backdrop-blur-[2px]">
          <div className="animate-gentle w-full max-w-sm rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#172B4D]">خروج از آزمون</h3>
            <p className="mt-2 text-sm leading-7 text-[#4A5B75]">
              پاسخ‌های ثبت‌شده شما در سرور ذخیره می‌شوند و می‌توانید دوباره به آزمون بازگردید.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmExit(false)}
                className="flex-1 rounded-xl border border-[#CBD8E6] py-2.5 text-sm font-medium text-[#172B4D]"
              >
                ماندن
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 rounded-xl bg-[#E45B64] py-2.5 text-sm font-semibold text-white"
              >
                خروج موقت
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
