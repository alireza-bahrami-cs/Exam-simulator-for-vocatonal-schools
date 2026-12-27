import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Play,
  Send,
  Trash2,
} from 'lucide-react';
import type { AnswerValue, WrongAnswerRecord } from '../types/arena';
import { api, ApiError } from '../lib/api';
import { formatAnswerForDisplay } from '../lib/evaluate';
import { formatPersianDate, toFaDigits } from '../lib/format';
import { FormattedText } from './FormattedText';

interface MistakesViewProps {
  mistakes: WrongAnswerRecord[];
  loading: boolean;
  onStartReview: (subjectId?: string) => void;
  onDismiss: (questionId: string) => void;
  onRefresh?: () => void;
}

interface RetryResultState {
  isCorrect: boolean;
  message: string;
  correctAnswer: AnswerValue;
  acceptedAnswers: string[];
  explanation: string;
  removedFromReview: boolean;
}

export function MistakesView({
  mistakes,
  loading,
  onStartReview,
  onDismiss,
  onRefresh,
}: MistakesViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [tab, setTab] = useState<'queue' | 'history'>('queue');
  const [draftAnswers, setDraftAnswers] = useState<Record<string, AnswerValue>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, RetryResultState>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<WrongAnswerRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await api.smartReviewHistory();
      setHistoryItems(res.history);
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (tab === 'history') {
      void loadHistory();
    }
  }, [tab]);

  const subjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mistakes) {
      if (!map.has(m.subjectId)) map.set(m.subjectId, m.subjectTitle);
    }
    return Array.from(map.entries());
  }, [mistakes]);

  const filtered = useMemo(
    () => (subjectFilter === 'all' ? mistakes : mistakes.filter((m) => m.subjectId === subjectFilter)),
    [mistakes, subjectFilter],
  );

  const handleRetry = async (m: WrongAnswerRecord) => {
    const ans = draftAnswers[m.questionId] ?? null;
    if (ans === null || ans === '' || (Array.isArray(ans) && ans.length === 0)) {
      setErrorMsg('لطفاً ابتدا پاسخ خود را وارد یا انتخاب کنید.');
      return;
    }
    setBusyId(m.questionId);
    setErrorMsg(null);
    try {
      const res = await api.retryMistake(m.questionId, ans);
      setResults((prev) => ({ ...prev, [m.questionId]: res }));
      setRevealedIds((prev) => ({ ...prev, [m.questionId]: true }));
      if (res.removedFromReview) {
        onRefresh?.();
        if (tab === 'history') void loadHistory();
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'بررسی پاسخ ناموفق بود.');
    } finally {
      setBusyId(null);
    }
  };

  const renderRetryControl = (m: WrongAnswerRecord) => {
    const q = m.question;
    const val = draftAnswers[m.questionId] ?? null;
    const disabled = busyId === m.questionId || Boolean(results[m.questionId]?.isCorrect);

    if (q.type === 'mcq' || q.type === 'true_false') {
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => setDraftAnswers((prev) => ({ ...prev, [m.questionId]: idx }))}
              className={`rounded-xl border px-3 py-2 text-right text-xs transition ${
                val === idx
                  ? 'border-[#2878C8] bg-[#EAF3FF] font-semibold text-[#172B4D]'
                  : 'border-[#E6ECF3] bg-white hover:border-[#65A9E8]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      );
    }

    if (q.type === 'multi') {
      const arr = Array.isArray(val) ? val.map(Number) : [];
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((opt, idx) => {
            const active = arr.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = active ? arr.filter((x) => x !== idx) : [...arr, idx].sort((a, b) => a - b);
                  setDraftAnswers((prev) => ({ ...prev, [m.questionId]: next }));
                }}
                className={`rounded-xl border px-3 py-2 text-right text-xs transition ${
                  active
                    ? 'border-[#2878C8] bg-[#EAF3FF] font-semibold text-[#172B4D]'
                    : 'border-[#E6ECF3] bg-white hover:border-[#65A9E8]'
                }`}
              >
                {active ? '✓ ' : ''}
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    if (q.type === 'matching') {
      const arr = Array.isArray(val) ? val.map(String) : q.options.map(() => '');
      const choices = q.matchingChoices ?? [];
      return (
        <div className="space-y-2">
          {q.options.map((left, idx) => (
            <div key={idx} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-[#172B4D]">{left}</span>
              <select
                disabled={disabled}
                value={arr[idx] ?? ''}
                onChange={(e) => {
                  const next = [...arr];
                  next[idx] = e.target.value;
                  setDraftAnswers((prev) => ({ ...prev, [m.questionId]: next }));
                }}
                className="rounded-lg border border-[#CBD8E6] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">انتخاب گزینه...</option>
                {choices.map((ch, cIdx) => (
                  <option key={cIdx} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      );
    }

    if (q.type === 'descriptive') {
      return (
        <textarea
          rows={2}
          dir="auto"
          disabled={disabled}
          value={typeof val === 'string' ? val : ''}
          onChange={(e) => setDraftAnswers((prev) => ({ ...prev, [m.questionId]: e.target.value }))}
          placeholder="پاسخ صحیح را دوباره بنویسید..."
          className="w-full rounded-xl border border-[#CBD8E6] bg-white px-3.5 py-2 text-xs leading-6 outline-none focus:border-[#2878C8]"
        />
      );
    }

    return (
      <input
        type="text"
        dir="auto"
        disabled={disabled}
        value={typeof val === 'string' ? val : ''}
        onChange={(e) => setDraftAnswers((prev) => ({ ...prev, [m.questionId]: e.target.value }))}
        placeholder="پاسخ خود را وارد کنید..."
        className="w-full rounded-xl border border-[#CBD8E6] bg-white px-3.5 py-2 text-xs outline-none focus:border-[#2878C8]"
      />
    );
  };

  return (
    <div className="animate-gentle space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172B4D]">مرور هوشمند</h1>
          <p className="mt-1 text-xs text-[#718096]">
            سؤال‌های اشتباه اینجا جمع می‌شوند. با هر پاسخ صحیح در مرور مجدد، آن سؤال از صف حذف شده و در تاریخچه باقی می‌ماند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E6ECF3] bg-white p-1">
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'queue' ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75]'
              }`}
            >
              صف مرور ({toFaDigits(mistakes.length)})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'history' ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              تاریخچه مرور
            </button>
          </div>

          {tab === 'queue' && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => onStartReview(subjectFilter === 'all' ? undefined : subjectFilter)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2878C8] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E63A8]"
            >
              <Play className="h-4 w-4" />
              <span>آزمون یکجای مرور ({toFaDigits(filtered.length)})</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {tab === 'queue' ? (
        <>
          {subjects.length > 1 && (
            <div className="subtle-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  subjectFilter === 'all'
                    ? 'bg-[#2878C8] text-white'
                    : 'border border-[#E6ECF3] bg-white text-[#4A5B75]'
                }`}
              >
                همه دروس ({toFaDigits(mistakes.length)})
              </button>
              {subjects.map(([id, title]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubjectFilter(id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    subjectFilter === id
                      ? 'bg-[#2878C8] text-white'
                      : 'border border-[#E6ECF3] bg-white text-[#4A5B75]'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="h-48 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#E6ECF3] bg-white p-12 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#20A477]" />
              <p className="mt-3 text-sm font-bold text-[#172B4D]">صف مرور هوشمند تو خالی است!</p>
              <p className="mt-1 text-xs text-[#718096]">
                عالی است؛ هر سؤالی که در آزمون‌های بعدی اشتباه پاسخ داده شود به‌طور خودکار اینجا قرار می‌گیرد.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((m) => {
                const res = results[m.questionId];
                const revealed = Boolean(revealedIds[m.questionId]);
                return (
                  <div key={m.id} className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-[#718096]">
                          {m.subjectTitle}
                          {m.unitTitle ? ` · ${m.unitTitle}` : ''} · {formatPersianDate(m.lastWrongAt)} ·{' '}
                          <span className="font-medium text-[#E45B64] tabular-nums">
                            {toFaDigits(m.wrongCount)} بار اشتباه
                          </span>
                        </p>
                        <h2 className="mt-1.5 text-sm font-semibold leading-7 text-[#172B4D]">
                          <FormattedText text={m.question.text} />
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDismiss(m.questionId)}
                        aria-label="حذف از صف مرور هوشمند"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9AA9BD] transition-colors hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {m.question.imageUrls && m.question.imageUrls.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {m.question.imageUrls.map((img) => (
                          <figure
                            key={img.url}
                            className="rounded-lg border border-[#E6ECF3] bg-white p-1.5 text-center"
                          >
                            <img src={img.url} alt={img.label} className="mx-auto h-20 w-full object-contain" />
                            <figcaption className="mt-1 text-[10px] font-bold text-[#172B4D]">
                              {img.label}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 rounded-xl bg-[#F6F9FD] px-3.5 py-2 text-xs text-[#4A5B75]">
                      آخرین پاسخ ثبت‌شده:{' '}
                      <strong className="text-[#172B4D]">
                        {formatAnswerForDisplay(
                          { type: m.question.type, options: m.question.options },
                          m.lastUserAnswer,
                        )}
                      </strong>
                    </div>

                    {/* Inline Retry Box */}
                    <div className="mt-4 space-y-3 rounded-xl border border-[#E6ECF3] bg-[#FAFCFF] p-3.5">
                      <p className="text-xs font-bold text-[#172B4D]">پاسخ مجدد:</p>
                      {renderRetryControl(m)}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === m.questionId || Boolean(res?.isCorrect)}
                          onClick={() => void handleRetry(m)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E63A8] disabled:opacity-60"
                        >
                          {busyId === m.questionId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>بررسی پاسخ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({ ...prev, [m.questionId]: !prev[m.questionId] }))
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#E6ECF3] bg-white px-3 py-2 text-xs font-semibold text-[#4A5B75] hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{revealed ? 'پنهان کردن پاسخ صحیح' : 'نمایش پاسخ صحیح'}</span>
                        </button>
                      </div>
                    </div>

                    {res && (
                      <div
                        className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                          res.isCorrect
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {res.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0" />
                        )}
                        <span>{res.message}</span>
                      </div>
                    )}

                    {revealed && (
                      <div className="mt-3 rounded-xl bg-[#E9F8F2] px-3.5 py-2.5 text-xs text-[#166B4E]">
                        <strong>پاسخ صحیح:</strong>{' '}
                        {formatAnswerForDisplay(
                          { type: m.question.type, options: m.question.options },
                          res?.correctAnswer ?? m.correctAnswer,
                        )}
                        {(res?.explanation || m.explanation) && (
                          <p className="mt-1.5 leading-6 text-[#355A4B]">
                            <FormattedText text={res?.explanation || m.explanation} />
                          </p>
                        )}
                      </div>
                    )}

                    {m.reviewHistory && m.reviewHistory.length > 0 && (
                      <details className="mt-3 text-xs text-slate-600">
                        <summary className="cursor-pointer font-semibold text-[#2878C8]">
                          سوابق تلاش‌های مرور ({toFaDigits(m.reviewHistory.length)})
                        </summary>
                        <ul className="mt-2 space-y-1 border-r-2 border-slate-200 pr-3">
                          {m.reviewHistory.map((h) => (
                            <li key={h.id} className="text-[11px]">
                              <span className={h.isCorrect ? 'text-emerald-700' : 'text-rose-600'}>
                                {h.isCorrect ? 'صحیح' : 'غلط'}
                              </span>{' '}
                              —{' '}
                              {formatAnswerForDisplay(
                                { type: m.question.type, options: m.question.options },
                                h.userAnswer,
                              )}{' '}
                              (
                              {formatPersianDate(h.attemptedAt)})
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : loadingHistory ? (
        <div className="h-48 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
      ) : historyItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-12 text-center text-xs text-[#718096]">
          هنوز سابقه‌ای در تاریخچه مرور هوشمند ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {historyItems.map((h) => (
            <div key={h.id} className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] text-[#718096]">
                    {h.subjectTitle} {h.unitTitle ? `· ${h.unitTitle}` : ''}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#172B4D]">{h.question.text}</p>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    h.isResolved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {h.isResolved ? 'رفع‌شده' : 'در صف مرور'}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#4A5B75]">
                تعداد تلاش در مرور: {toFaDigits(h.reviewHistory?.length ?? 0)}
                {h.resolvedAt ? ` · رفع‌شده در ${formatPersianDate(h.resolvedAt)}` : ''}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
