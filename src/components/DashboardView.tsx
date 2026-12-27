import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  MODE_LABELS,
  STRUCTURE_LABELS,
  type AnalyticsOverview,
  type ExamMode,
  type ExamScope,
  type SubjectCategory,
  type SubjectCategoryEntity,
  type SubjectSummaryDTO,
  type UserPublicProfile,
} from '../types/arena';
import { SubjectImage } from './SubjectImage';
import { formatPersianDate, toFaDigits } from '../lib/format';

interface DashboardViewProps {
  user: UserPublicProfile | null;
  gradeTitle: string;
  categories: SubjectCategoryEntity[];
  subjects: SubjectSummaryDTO[];
  analytics: AnalyticsOverview | null;
  loading: boolean;
  onOpenSubject: (subjectId: string) => void;
  onQuickExam: (params: {
    subjectId: string;
    unitId?: string | null;
    examId?: string | null;
    mode: ExamMode;
    scope: ExamScope;
    durationMinutes?: number;
  }) => void;
  onOpenSubjects: () => void;
  onOpenMistakes: () => void;
  onOpenMyExams: () => void;
  onOpenRecentAttempt: (attemptId: string) => void;
}

type SortMode = 'default' | 'mastery' | 'questions' | 'title';

export function DashboardView({
  user,
  gradeTitle,
  categories,
  subjects,
  analytics,
  loading,
  onOpenSubject,
  onQuickExam,
  onOpenSubjects,
  onOpenMistakes,
  onOpenMyExams,
  onOpenRecentAttempt,
}: DashboardViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<SubjectCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('default');

  const topInsight = analytics?.recommendations[0] ?? null;
  const recentAttempts = analytics?.recentAttempts ?? [];

  const sortedCategories = useMemo(
    () => [...categories].filter((c) => c.isPublished).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = subjects.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (q) {
        return (
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.units.some((u) => u.title.toLowerCase().includes(q))
        );
      }
      return true;
    });
    list = [...list];
    if (sortBy === 'mastery') list.sort((a, b) => b.masteryPercent - a.masteryPercent);
    else if (sortBy === 'questions') list.sort((a, b) => b.questionCount - a.questionCount);
    else if (sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else list.sort((a, b) => a.sortOrder - b.sortOrder);
    return list;
  }, [subjects, categoryFilter, search, sortBy]);

  const groupedByCategory = useMemo(() => {
    const groups: { category: SubjectCategoryEntity; items: SubjectSummaryDTO[] }[] = [];
    for (const cat of sortedCategories) {
      const items = filteredSubjects.filter((s) => s.category === cat.id);
      if (items.length > 0) groups.push({ category: cat, items });
    }
    const knownIds = new Set(sortedCategories.map((c) => c.id));
    const orphans = filteredSubjects.filter((s) => !knownIds.has(s.category));
    if (orphans.length > 0) {
      groups.push({
        category: {
          id: 'other',
          title: 'سایر دروس',
          defaultStructureType: 'module',
          sortOrder: 999,
          isPublished: true,
        },
        items: orphans,
      });
    }
    return groups;
  }, [filteredSubjects, sortedCategories]);

  const firstName = user && !user.isGuest ? user.displayName.split(' ')[0] : '';
  const totalCorrect = analytics?.totalCorrect ?? 0;
  const totalWrong = analytics?.totalWrong ?? 0;
  const totalAnswered = analytics?.totalQuestionsAnswered ?? 0;
  const accuracyPercent = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return (
    <div className="animate-gentle space-y-6">
      {/* Greeting Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#2878C8]">{gradeTitle} · نمای کلی</p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#172B4D] sm:text-[26px]">
            {firstName ? `سلام ${firstName}، آماده ارزیابی امروز هستی؟` : 'سلام، آماده ارزیابی امروز هستی؟'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenSubjects}
          className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-xl border border-[#E6ECF3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2878C8] transition-colors hover:border-[#65A9E8] hover:bg-[#EAF3FF] sm:self-auto"
        >
          <span>مشاهده همه دروس</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* 4 Honest Performance KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="آمار عملکرد">
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096]">
            <span className="text-xs font-medium">تعداد آزمون‌ها</span>
            <ClipboardList className="h-4 w-4 text-[#2878C8]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#172B4D] tabular-nums">
            {toFaDigits(analytics?.totalAttempts ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#718096] tabular-nums">
            {toFaDigits(analytics?.totalPracticeMinutes ?? 0)} دقیقه تمرین ثبت‌شده
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096]">
            <span className="text-xs font-medium">سؤالات پاسخ‌داده‌شده</span>
            <ClipboardCheck className="h-4 w-4 text-[#3B82C4]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#172B4D] tabular-nums">
            {toFaDigits(totalAnswered)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#718096] tabular-nums">
            قابل مرور: {toFaDigits(analytics?.wrongCount ?? 0)} سؤال
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096]">
            <span className="text-xs font-medium">صحیح و غلط</span>
            <CheckCircle2 className="h-4 w-4 text-[#20A477]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-extrabold text-[#20A477]">{toFaDigits(totalCorrect)}</span>
            <span className="text-sm text-[#9AA9BD]">/</span>
            <span className="text-xl font-bold text-[#E45B64]">{toFaDigits(totalWrong)}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#718096]">پاسخ صحیح در برابر غلط</p>
        </div>

        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#718096]">
            <span className="text-xs font-medium">درصد موفقیت</span>
            <TrendingUp className="h-4 w-4 text-[#2878C8]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#172B4D] tabular-nums">
            {toFaDigits(analytics?.averagePercent ?? accuracyPercent)}٪
          </p>
          <p className="mt-0.5 text-[11px] text-[#718096] tabular-nums">
            بهترین نتیجه: {toFaDigits(analytics?.bestPercent ?? 0)}٪
          </p>
        </div>
      </section>

      {/* Featured Term Simulator Exams */}
      {(() => {
        const featuredExams = subjects.flatMap((s) =>
          (s.exams ?? []).map((ex) => ({ subject: s, exam: ex })),
        );
        if (featuredExams.length === 0) return null;
        return (
          <section className="rounded-2xl border border-[#CFE1F9] bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#172B4D]">آزمون‌های شبیه‌ساز فعال</h2>
              <span className="text-xs text-[#2878C8] tabular-nums">
                {toFaDigits(featuredExams.length)} آزمون آماده
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {featuredExams.slice(0, 4).map(({ subject, exam }) => (
                <div
                  key={exam.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#2878C8]">{subject.title}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#172B4D]">{exam.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#718096] tabular-nums">
                      {toFaDigits(exam.questionIds?.length || exam.questionCount)} سؤال · {toFaDigits(exam.durationMinutes)} دقیقه
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickExam({
                        subjectId: subject.id,
                        unitId: exam.unitId,
                        examId: exam.id,
                        mode: exam.mode,
                        scope: exam.scope,
                        durationMinutes: exam.durationMinutes,
                      })
                    }
                    className="shrink-0 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1E63A8]"
                  >
                    شروع آزمون
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Statistical Helper Recommendation + Recent Exams */}
      <section className="grid gap-4 lg:grid-cols-12">
        {topInsight && (
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#CFE1F9] bg-gradient-to-l from-[#EAF3FF] to-white p-5 lg:col-span-7">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2878C8]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>پیشنهاد کمکیار آزمون</span>
              </p>
              <h2 className="mt-2 text-lg font-bold text-[#172B4D]">{topInsight.title}</h2>
              <p className="mt-1.5 text-sm leading-7 text-[#4A5B75]">{topInsight.message}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (topInsight.kind === 'mistakes') {
                    onOpenMistakes();
                  } else if (topInsight.subjectId) {
                    onQuickExam({
                      subjectId: topInsight.subjectId,
                      unitId: topInsight.unitId,
                      mode: topInsight.mode,
                      scope: topInsight.scope,
                    });
                  } else {
                    onOpenSubjects();
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2878C8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8]"
              >
                <span>{topInsight.actionLabel}</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs ${topInsight ? 'lg:col-span-5' : 'lg:col-span-12'}`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#172B4D]">
              <ClipboardList className="h-4 w-4 text-[#2878C8]" aria-hidden="true" />
              <span>آزمون‌های اخیر</span>
            </h2>
            <button
              type="button"
              onClick={onOpenMyExams}
              className="text-xs font-medium text-[#2878C8] hover:underline"
            >
              تاریخچه کامل
            </button>
          </div>

          {recentAttempts.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#DCE6F2] bg-[#F6F9FD] p-5 text-center text-xs leading-6 text-[#718096]">
              هنوز آزمونی در این پایه ثبت نکرده‌ای.
              <br />
              یکی از دروس پایین را انتخاب کن تا اولین کارنامه‌ات اینجا نمایش داده شود.
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {recentAttempts.slice(0, 3).map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onOpenRecentAttempt(att.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-3 text-right transition-colors hover:border-[#65A9E8] hover:bg-[#EAF3FF]/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#172B4D]">{att.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#718096]">
                      {MODE_LABELS[att.mode]}
                      {att.submittedAt ? ` · ${formatPersianDate(att.submittedAt)}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-left tabular-nums">
                    <p
                      className={`text-sm font-extrabold ${
                        att.percent >= 80
                          ? 'text-[#20A477]'
                          : att.percent >= 60
                            ? 'text-[#2878C8]'
                            : 'text-[#E45B64]'
                      }`}
                    >
                      {toFaDigits(att.percent)}٪
                    </p>
                    <p className="text-[10px] text-[#718096]">
                      {toFaDigits(att.correctCount)} صحیح · {toFaDigits(att.wrongCount)} غلط
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E6ECF3] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="subtle-scroll flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-[#2878C8] text-white'
                  : 'text-[#4A5B75] hover:bg-[#EAF3FF] hover:text-[#2878C8]'
              }`}
            >
              همه دروس ({toFaDigits(subjects.length)})
            </button>
            {sortedCategories.map((cat) => {
              const count = subjects.filter((s) => s.category === cat.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-[#2878C8] text-white'
                      : 'text-[#4A5B75] hover:bg-[#EAF3FF] hover:text-[#2878C8]'
                  }`}
                >
                  {cat.title} ({toFaDigits(count)})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA9BD]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی درس یا سرفصل..."
                className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] py-1.5 pl-3 pr-9 text-xs text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="مرتب‌سازی دروس"
              className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2.5 py-1.5 text-xs text-[#172B4D] outline-none focus:border-[#2878C8]"
            >
              <option value="default">پیش‌فرض</option>
              <option value="mastery">بیشترین تسلط</option>
              <option value="questions">بیشترین سؤال</option>
              <option value="title">نام درس</option>
            </select>
          </div>
        </div>

        {/* Grouped Dedicated Subject Image Cards */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="overflow-hidden rounded-2xl border border-[#E6ECF3] bg-white">
                <div className="aspect-[16/10] w-full animate-pulse bg-[#EAF3FF]" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-[#F6F9FD]" />
                  <div className="h-3 w-full animate-pulse rounded bg-[#F6F9FD]" />
                </div>
              </div>
            ))}
          </div>
        ) : groupedByCategory.length === 0 ? (
          <div className="rounded-2xl border border-[#E6ECF3] bg-white p-10 text-center text-sm text-[#718096]">
            درسی مطابق جستجوی شما یافت نشد.
          </div>
        ) : (
          <div className="space-y-7">
            {groupedByCategory.map(({ category, items }) => (
              <div key={category.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#172B4D]">{category.title}</h2>
                  <span className="text-xs text-[#718096] tabular-nums">{toFaDigits(items.length)} درس</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((subject) => {
                    const unitWord = subject.structureType === 'module' ? 'پودمان' : 'فصل';
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        onClick={() => onOpenSubject(subject.id)}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6ECF3] bg-white text-right shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#65A9E8] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#2878C8]"
                      >
                        <SubjectImage
                          src={subject.imageUrl}
                          alt={`تصویر درس ${subject.title}`}
                          icon={subject.icon}
                          accentColor={subject.accentColor || '#2878C8'}
                          aspectClass="aspect-[16/10]"
                        />

                        <div className="flex flex-1 flex-col p-4">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-base font-bold text-[#172B4D] transition-colors group-hover:text-[#2878C8]">
                              {subject.title}
                            </h3>
                            <span className="shrink-0 text-xs font-bold text-[#2878C8] tabular-nums">
                              {toFaDigits(subject.masteryPercent)}٪
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-6 text-[#718096]">{subject.description}</p>

                          <div className="mt-auto pt-4">
                            <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF4FB]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${subject.masteryPercent}%`,
                                  backgroundColor:
                                    subject.masteryPercent >= 80
                                      ? '#20A477'
                                      : subject.masteryPercent > 0
                                        ? '#2878C8'
                                        : '#CBD8E6',
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#718096] tabular-nums">
                              <span>
                                {toFaDigits(subject.unitCount)} {unitWord} · {STRUCTURE_LABELS[subject.structureType]}
                              </span>
                              <span>{toFaDigits(subject.questionCount)} سؤال</span>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
