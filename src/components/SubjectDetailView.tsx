import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  STRUCTURE_LABELS,
  type ExamMode,
  type ExamScope,
  type SubjectSummaryDTO,
} from '../types/arena';
import type { SiblingSubjectDTO } from '../lib/api';
import { SubjectImage } from './SubjectImage';
import { formatPersianDate, toFaDigits } from '../lib/format';

interface SubjectDetailViewProps {
  subject: SubjectSummaryDTO;
  siblings: SiblingSubjectDTO[];
  onBack: () => void;
  onSwitchSubject: (subjectId: string) => void;
  onStartExam: (params: {
    subjectId: string;
    unitId?: string | null;
    examId?: string | null;
    mode: ExamMode;
    scope: ExamScope;
    durationMinutes?: number;
  }) => void;
  onOpenLesson: (subjectId: string, unitId: string) => void;
}

const STATUS_META = {
  empty: { label: 'در حال تکمیل', color: 'text-[#718096]' },
  not_started: { label: 'شروع‌نشده', color: 'text-[#4A5B75]' },
  in_progress: { label: 'در حال پیشرفت', color: 'text-[#2878C8]' },
  mastered: { label: 'مسلط شده', color: 'text-[#20A477]' },
} as const;

export function SubjectDetailView({
  subject,
  siblings,
  onBack,
  onSwitchSubject,
  onStartExam,
  onOpenLesson,
}: SubjectDetailViewProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const unitWord = subject.structureType === 'module' ? 'پودمان' : 'فصل';
  const populatedUnits = subject.units.filter((u) => u.questionCount > 0);
  const firstActiveUnit = populatedUnits[0] ?? null;

  return (
    <div className="animate-gentle space-y-6">
      {/* Top Back + Subject Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5B75] transition-colors hover:text-[#2878C8]"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به فهرست دروس</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setSwitcherOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E6ECF3] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B4D] transition-colors hover:border-[#65A9E8]"
          >
            <span>جابه‌جایی سریع درس</span>
            <ChevronDown className="h-4 w-4 text-[#718096]" />
          </button>
          {switcherOpen && (
            <div
              className="subtle-scroll absolute left-0 top-11 z-20 max-h-72 w-64 overflow-y-auto rounded-2xl border border-[#E6ECF3] bg-white p-2 shadow-lg"
              onMouseLeave={() => setSwitcherOpen(false)}
            >
              {siblings.map((sib) => (
                <button
                  key={sib.id}
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    if (sib.id !== subject.id) onSwitchSubject(sib.id);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-right text-xs transition-colors ${
                    sib.id === subject.id
                      ? 'bg-[#EAF3FF] font-semibold text-[#2878C8]'
                      : 'text-[#4A5B75] hover:bg-[#F6F9FD]'
                  }`}
                >
                  <span className="truncate">{sib.title}</span>
                  <span className="shrink-0 text-[10px] text-[#718096]">
                    {(sib.categoryTitle || '').replace('دروس ', '')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Subject Hero Summary with Cover Image */}
      <section className="overflow-hidden rounded-2xl border border-[#E6ECF3] bg-white shadow-xs">
        <div className="grid lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SubjectImage
              src={subject.imageUrl}
              alt={`تصویر درس ${subject.title}`}
              icon={subject.icon}
              accentColor={subject.accentColor || '#2878C8'}
              aspectClass="aspect-[16/10] lg:aspect-auto lg:h-full"
            />
          </div>
          <div className="flex flex-col justify-between gap-5 p-6 lg:col-span-8 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs text-[#718096]">
                {subject.categoryTitle} · {STRUCTURE_LABELS[subject.structureType]} ·{' '}
                {toFaDigits(subject.unitCount)} {unitWord}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-[#172B4D]">{subject.title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[#4A5B75]">{subject.description}</p>
            </div>

            <div className="flex shrink-0 items-center gap-6 border-t border-[#E6ECF3] pt-4 lg:border-r lg:border-t-0 lg:pr-6 lg:pt-0">
              <div>
                <p className="text-xs text-[#718096]">تسلط کلی</p>
                <p className="mt-0.5 text-2xl font-extrabold text-[#172B4D] tabular-nums">
                  {toFaDigits(subject.masteryPercent)}٪
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">تعداد سؤال</p>
                <p className="mt-0.5 text-2xl font-extrabold text-[#172B4D] tabular-nums">
                  {toFaDigits(subject.questionCount)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Term Simulator Exams (e.g. Grade 11 English Term 1 & Term 2) */}
      {subject.exams && subject.exams.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#172B4D]">آزمون‌های شبیه‌ساز ترم</h2>
            <span className="text-xs text-[#718096] tabular-nums">
              {toFaDigits(subject.exams.length)} آزمون آماده
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {subject.exams.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#CFE1F9] bg-gradient-to-l from-[#EAF3FF] to-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#2878C8]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 shadow-2xs">
                      <Clock className="h-3.5 w-3.5" />
                      {toFaDigits(ex.durationMinutes)} دقیقه
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 tabular-nums shadow-2xs">
                      {toFaDigits(ex.questionIds?.length || ex.questionCount)} سؤال
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold text-[#172B4D]">{ex.title}</h3>
                  {ex.description && (
                    <p className="mt-1.5 text-xs leading-6 text-[#4A5B75]">{ex.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onStartExam({
                      subjectId: subject.id,
                      unitId: ex.unitId,
                      examId: ex.id,
                      mode: ex.mode,
                      scope: ex.scope,
                      durationMinutes: ex.durationMinutes,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-[#2878C8] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#1E63A8]"
                >
                  <Play className="h-4 w-4" />
                  <span>شروع این آزمون</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Comprehensive & Adaptive Exam Banners */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#CFE1F9] bg-gradient-to-l from-[#EAF3FF] to-white p-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2878C8]">
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>ارزیابی کل سرفصل‌ها</span>
            </p>
            <h2 className="mt-1.5 text-lg font-bold text-[#172B4D]">آزمون جامع {subject.title}</h2>
            <p className="mt-1 text-xs leading-6 text-[#4A5B75]">
              ترکیب تصادفی از همه {subject.structureType === 'module' ? 'پودمان‌های' : 'فصل‌های'} دارای سؤال با زمان‌بندی شبیه‌ساز و کارنامه تحلیلی.
            </p>
          </div>
          <button
            type="button"
            disabled={subject.questionCount === 0}
            onClick={() =>
              onStartExam({
                subjectId: subject.id,
                unitId: null,
                mode: 'simulator',
                scope: 'comprehensive',
              })
            }
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-[#2878C8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            <span>شروع آزمون جامع درس</span>
          </button>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#20A477]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>سطح‌بندی هوشمند حین آزمون</span>
            </p>
            <h2 className="mt-1.5 text-lg font-bold text-[#172B4D]">آزمون تطبیقی هوشمند</h2>
            <p className="mt-1 text-xs leading-6 text-[#4A5B75]">
              با هر پاسخ تو، دشواری سؤال بعدی متناسب با عملکرد لحظه‌ای تنظیم می‌شود تا سریع‌تر نقاط ضعف را بشناسی.
            </p>
          </div>
          <button
            type="button"
            disabled={!firstActiveUnit}
            onClick={() =>
              firstActiveUnit &&
              onStartExam({
                subjectId: subject.id,
                unitId: firstActiveUnit.id,
                mode: 'adaptive',
                scope: 'unit',
              })
            }
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-[#2878C8] bg-white px-5 py-2.5 text-sm font-semibold text-[#2878C8] transition-colors hover:bg-[#EAF3FF] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>شروع آزمون تطبیقی</span>
          </button>
        </div>
      </section>

      {/* Units List (Unlimited Dynamic Modules or Chapters) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#172B4D]">
            {subject.structureType === 'module' ? 'پودمان‌های آموزشی' : 'فصل‌های آموزشی'}
          </h2>
          <span className="text-xs text-[#718096] tabular-nums">
            {toFaDigits(subject.masteredUnitCount)} از {toFaDigits(subject.unitCount)} {unitWord} مسلط شده
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {subject.units.map((unit) => {
            const st = STATUS_META[unit.status];
            const disabled = unit.questionCount === 0;
            return (
              <div
                key={unit.id}
                className="flex flex-col rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs transition-colors hover:border-[#CFE1F9]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#718096] tabular-nums">
                      {unitWord} {toFaDigits(unit.number)} · سطح {DIFFICULTY_LABELS[unit.difficulty]}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#172B4D]">{unit.title}</h3>
                  </div>
                  <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${st.color}`}>
                    {unit.status === 'mastered' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    {st.label}
                  </span>
                </div>

                {unit.description && (
                  <p className="mt-2 text-xs leading-6 text-[#4A5B75]">{unit.description}</p>
                )}

                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#718096] tabular-nums">
                    <span>
                      {toFaDigits(unit.questionCount)} سؤال
                      {unit.attemptsCount > 0 ? ` · ${toFaDigits(unit.attemptsCount)} آزمون` : ''}
                      {unit.lastActiveAt ? ` · ${formatPersianDate(unit.lastActiveAt)}` : ''}
                    </span>
                    <span className="font-semibold text-[#172B4D]">{toFaDigits(unit.masteryPercent)}٪</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF4FB]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${unit.masteryPercent}%`,
                        backgroundColor: unit.status === 'mastered' ? '#20A477' : '#2878C8',
                      }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E6ECF3] pt-4">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onStartExam({
                        subjectId: subject.id,
                        unitId: unit.id,
                        mode: 'practice',
                        scope: 'unit',
                      })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2878C8] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E63A8] disabled:bg-[#DCE6F2] disabled:text-[#718096]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>تمرین آموزشی</span>
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onStartExam({
                        subjectId: subject.id,
                        unitId: unit.id,
                        mode: 'simulator',
                        scope: 'unit',
                      })
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD8E6] bg-white px-3 py-2 text-xs font-semibold text-[#172B4D] transition-colors hover:border-[#2878C8] hover:text-[#2878C8] disabled:opacity-50"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>آزمون شبیه‌ساز</span>
                  </button>
                  {unit.hasLesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(subject.id, unit.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs font-medium text-[#4A5B75] transition-colors hover:bg-[#EAF3FF] hover:text-[#2878C8]"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>درس‌نامه</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
