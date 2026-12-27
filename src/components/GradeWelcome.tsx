import { ArrowLeft, CheckCircle2, GraduationCap } from 'lucide-react';
import type { GradeSummaryDTO } from '../lib/api';
import { toFaDigits } from '../lib/format';
import logoMark from '../assets/images/pooyandegan_logo_mark_1797714644130.jpg';

interface GradeWelcomeProps {
  grades: GradeSummaryDTO[];
  loading: boolean;
  onSelectGrade: (gradeId: string) => void;
}

export function GradeWelcome({ grades, loading, onSelectGrade }: GradeWelcomeProps) {
  return (
    <div className="min-h-screen bg-[#F6F9FD] text-[#172B4D]">
      <header className="sticky top-0 z-20 border-b border-[#E6ECF3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src={logoMark}
              alt="نشان هنرستان کامپیوتر پویندگان"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-xl border border-[#E6ECF3] bg-white object-cover"
            />
            <div>
              <p className="text-sm font-bold text-[#172B4D]">شبیه‌ساز و کمکیار آزمون پویندگان</p>
              <p className="text-[11px] text-[#718096]">هنرستان کامپیوتر پویندگان</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Hero Heading */}
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-2xl font-extrabold leading-[1.35] text-[#172B4D] sm:text-3xl">
            پایه تحصیلی خود را انتخاب کنید
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-[#4A5B75]">
            با ورود به پایه دهم یا یازدهم، به فهرست کامل دروس تخصصی، پایه، غیرفنی و عمومی، آزمون‌های شبیه‌ساز و کارنامه تحلیلی دسترسی سریع داشته باشید.
          </p>
        </section>

        {/* Two Custom Grade Posters */}
        <section
          aria-label="انتخاب پایه تحصیلی"
          className="mx-auto mt-6 grid max-w-[740px] gap-5 sm:grid-cols-2 lg:gap-7"
        >
          {loading
            ? [1, 2].map((i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-3xl border border-[#E6ECF3] bg-white p-3 shadow-xs"
                >
                  <div className="aspect-[3/4] w-full animate-pulse rounded-2xl bg-[#EAF3FF]" />
                  <div className="mt-4 h-12 animate-pulse rounded-xl bg-[#F6F9FD]" />
                </div>
              ))
            : grades.map((grade) => {
                const fallbackPoster =
                  grade.id === '10'
                    ? '/assets/posters/grade-10-poster.webp'
                    : grade.id === '11'
                      ? '/assets/posters/grade-11-poster.webp'
                      : null;
                const poster = grade.posterUrl || fallbackPoster;

                return (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => onSelectGrade(grade.id)}
                    aria-label={`ورود به ${grade.title}`}
                    className="group flex flex-col overflow-hidden rounded-3xl border border-[#DCE6F2] bg-white p-2.5 text-right shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#2878C8] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2878C8]"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-[#0F2C59]">
                      {poster ? (
                        <img
                          src={poster}
                          alt={`پوستر ${grade.title} هنرستان کامپیوتر پویندگان`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#173B75] to-[#2878C8] text-white">
                          <GraduationCap className="h-16 w-16 opacity-90" />
                          <span className="text-2xl font-extrabold">{grade.title}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 px-2.5 pb-2 pt-3.5">
                      <div>
                        <h2 className="text-lg font-extrabold text-[#172B4D] transition-colors group-hover:text-[#2878C8]">
                          ورود به {grade.title}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#718096] tabular-nums">
                          {toFaDigits(grade.subjectCount)} درس رسمی · {toFaDigits(grade.questionCount)} سؤال فعال
                        </p>
                      </div>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FF] text-[#2878C8] transition-all group-hover:-translate-x-0.5 group-hover:bg-[#2878C8] group-hover:text-white">
                        <ArrowLeft className="h-5 w-5" />
                      </span>
                    </div>
                  </button>
                );
              })}
        </section>

        {/* Quiet Benefits Footer Row */}
        <section className="mx-auto mt-9 flex max-w-3xl flex-wrap items-center justify-center gap-x-7 gap-y-2.5 text-xs text-[#4A5B75]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#20A477]" aria-hidden="true" />
            ساختار رسمی دروس پایه دهم و یازدهم
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#20A477]" aria-hidden="true" />
            آزمون شبیه‌ساز زمان‌دار و تطبیقی
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#20A477]" aria-hidden="true" />
            کارنامه دقیق، مرور هوشمند و آمار پیشرفت
          </span>
        </section>
      </main>
    </div>
  );
}
