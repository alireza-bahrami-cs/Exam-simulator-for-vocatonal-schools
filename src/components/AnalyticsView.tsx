import { AlertTriangle, BarChart3, Play, TrendingUp } from 'lucide-react';
import type { AnalyticsOverview, ExamMode, ExamScope } from '../types/arena';
import { formatPersianWeekdayShort, toFaDigits } from '../lib/format';

interface AnalyticsViewProps {
  analytics: AnalyticsOverview | null;
  loading: boolean;
  onPracticeWeakSpot: (params: { subjectId: string; unitId: string; mode: ExamMode; scope: ExamScope }) => void;
}

export function AnalyticsView({ analytics, loading, onPracticeWeakSpot }: AnalyticsViewProps) {
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="rounded-2xl border border-[#E6ECF3] bg-white p-10 text-center text-sm text-[#718096]">
        اطلاعات آماری در دسترس نیست.
      </div>
    );
  }

  const maxDayCount = Math.max(1, ...analytics.sevenDays.map((d) => d.count));

  return (
    <div className="animate-gentle space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#172B4D]">عملکرد من</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-7 text-[#4A5B75]">{analytics.summaryText}</p>
      </div>

      {/* Honest KPI Summary */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <p className="text-xs text-[#718096]">تعداد آزمون‌ها</p>
          <p className="mt-1 text-2xl font-extrabold text-[#172B4D] tabular-nums">
            {toFaDigits(analytics.totalAttempts)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <p className="text-xs text-[#718096]">سؤالات پاسخ‌داده‌شده</p>
          <p className="mt-1 text-2xl font-extrabold text-[#172B4D] tabular-nums">
            {toFaDigits(analytics.totalQuestionsAnswered)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <p className="text-xs text-[#718096]">صحیح / غلط</p>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-extrabold text-[#20A477]">{toFaDigits(analytics.totalCorrect)}</span>
            <span className="text-sm text-[#9AA9BD]">/</span>
            <span className="text-xl font-bold text-[#E45B64]">{toFaDigits(analytics.totalWrong)}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4 shadow-xs">
          <p className="text-xs text-[#718096]">درصد موفقیت</p>
          <p className="mt-1 text-2xl font-extrabold text-[#2878C8] tabular-nums">
            {toFaDigits(analytics.averagePercent)}٪
          </p>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* 7-day Bar Chart */}
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#172B4D]">
              <BarChart3 className="h-4 w-4 text-[#2878C8]" />
              <span>فعالیت ۷ روز گذشته</span>
            </h2>
            <span className="text-[11px] text-[#718096]">تعداد سؤال پاسخ‌داده‌شده</span>
          </div>

          <div className="mt-6 flex h-44 items-end justify-between gap-2 px-1">
            {analytics.sevenDays.map((day) => {
              const pct = Math.max(day.count > 0 ? 12 : 4, Math.round((day.count / maxDayCount) * 100));
              return (
                <div key={day.dateKey} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#4A5B75] tabular-nums">
                    {toFaDigits(day.count)}
                  </span>
                  <div className="flex h-28 w-full max-w-[36px] items-end rounded-lg bg-[#F6F9FD] p-1">
                    <div
                      className={`w-full rounded-md transition-all ${
                        day.count > 0 ? (day.isToday ? 'bg-[#2878C8]' : 'bg-[#65A9E8]') : 'bg-[#E6ECF3]'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className={`text-[11px] ${day.isToday ? 'font-bold text-[#2878C8]' : 'text-[#718096]'}`}>
                    {day.isToday ? 'امروز' : formatPersianWeekdayShort(day.dateKey)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Score Trend SVG Line Chart */}
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#172B4D]">
              <TrendingUp className="h-4 w-4 text-[#20A477]" />
              <span>روند پیشرفت نمرات</span>
            </h2>
            <span className="text-[11px] text-[#718096]">درصد هر آزمون</span>
          </div>

          {analytics.scoreTrend.length < 2 ? (
            <div className="flex h-44 items-center justify-center text-center text-xs text-[#718096]">
              با ثبت حداقل ۲ آزمون، نمودار روند پیشرفت نمرات نمایش داده می‌شود.
            </div>
          ) : (
            <div className="mt-6">
              <svg viewBox="0 0 360 150" className="h-44 w-full overflow-visible">
                {[0, 50, 100].map((v) => {
                  const y = 128 - (v / 100) * 108;
                  return (
                    <g key={v}>
                      <line x1="28" x2="352" y1={y} y2={y} stroke="#E6ECF3" strokeDasharray="3 3" />
                      <text x="20" y={y + 4} textAnchor="end" fontSize="10" fill="#718096">
                        {toFaDigits(v)}
                      </text>
                    </g>
                  );
                })}
                {(() => {
                  const pts = analytics.scoreTrend.map((p, i) => {
                    const x =
                      analytics.scoreTrend.length === 1
                        ? 190
                        : 36 + (i / (analytics.scoreTrend.length - 1)) * 308;
                    const y = 128 - (Math.max(0, Math.min(100, p.percent)) / 100) * 108;
                    return { x, y, ...p };
                  });
                  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
                  return (
                    <>
                      <polyline
                        fill="none"
                        stroke="#2878C8"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polyline}
                      />
                      {pts.map((p) => (
                        <circle
                          key={p.attemptId}
                          cx={p.x}
                          cy={p.y}
                          r="4.5"
                          fill="#FFFFFF"
                          stroke="#2878C8"
                          strokeWidth="2.5"
                        />
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}
        </div>
      </section>

      {/* Category Mastery + Weak Spots */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs lg:col-span-6">
          <h2 className="text-sm font-bold text-[#172B4D]">تسلط بر اساس دسته‌بندی دروس</h2>
          <div className="mt-4 space-y-4">
            {analytics.byCategory.map((cat) => (
              <div key={cat.category}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#172B4D]">
                    {cat.label} ({toFaDigits(cat.subjectCount)} درس)
                  </span>
                  <span className="font-bold text-[#2878C8] tabular-nums">{toFaDigits(cat.masteryPercent)}٪</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF4FB]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${cat.masteryPercent}%`,
                      backgroundColor: cat.masteryPercent >= 80 ? '#20A477' : '#2878C8',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs lg:col-span-6">
          <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#172B4D]">
            <AlertTriangle className="h-4 w-4 text-[#E9A23B]" />
            <span>نقاط نیازمند تقویت</span>
          </h2>
          {analytics.weakSpots.length === 0 ? (
            <p className="mt-6 text-center text-xs text-[#718096]">
              فعلاً نقطه ضعف خاصی شناسایی نشده است. با شرکت در آزمون‌های بیشتر این بخش دقیق‌تر می‌شود.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {analytics.weakSpots.map((ws) => (
                <div
                  key={`${ws.subjectId}-${ws.unitId}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#172B4D]">{ws.unitTitle}</p>
                    <p className="truncate text-[11px] text-[#718096] tabular-nums">
                      {ws.subjectTitle} · تسلط {toFaDigits(ws.masteryPercent)}٪
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onPracticeWeakSpot({
                        subjectId: ws.subjectId,
                        unitId: ws.unitId,
                        mode: 'practice',
                        scope: 'unit',
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2878C8] px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    <Play className="h-3 w-3" />
                    <span>تمرین</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Per-Subject Breakdown */}
      <section className="rounded-2xl border border-[#E6ECF3] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-[#172B4D]">عملکرد به تفکیک درس</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {analytics.subjectPerformance.map((sp) => (
            <div key={sp.subjectId} className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-bold text-[#172B4D]">{sp.title}</p>
                <span className="text-xs font-extrabold text-[#2878C8] tabular-nums">
                  {toFaDigits(sp.masteryPercent)}٪
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE6F2]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${sp.masteryPercent}%`,
                    backgroundColor: sp.masteryPercent >= 80 ? '#20A477' : '#2878C8',
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#718096] tabular-nums">
                {toFaDigits(sp.attemptsCount)} آزمون · {toFaDigits(sp.questionCount)} سؤال
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
