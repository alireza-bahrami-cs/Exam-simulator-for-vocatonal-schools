import { useMemo, useState } from 'react';
import { ClipboardList, Eye, Search } from 'lucide-react';
import { MODE_LABELS, type ExamAttemptRecord, type ExamMode } from '../types/arena';
import { formatDurationPersian, formatPersianDate, toFaDigits } from '../lib/format';

interface MyExamsViewProps {
  attempts: ExamAttemptRecord[];
  loading: boolean;
  onOpenReport: (attempt: ExamAttemptRecord) => void;
  onExploreSubjects: () => void;
}

export function MyExamsView({ attempts, loading, onOpenReport, onExploreSubjects }: MyExamsViewProps) {
  const [modeFilter, setModeFilter] = useState<ExamMode | 'all'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((a) => {
      if (modeFilter !== 'all' && a.mode !== modeFilter) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.subjectTitle.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [attempts, modeFilter, search]);

  return (
    <div className="animate-gentle space-y-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172B4D]">آزمون‌های من</h1>
          <p className="mt-1 text-xs text-[#718096]">تاریخچه کامل آزمون‌های ثبت‌شده و دسترسی سریع به کارنامه تشریحی</p>
        </div>
        <span className="text-xs text-[#718096] tabular-nums">{toFaDigits(filtered.length)} آزمون</span>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6ECF3] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="subtle-scroll flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          <button
            type="button"
            onClick={() => setModeFilter('all')}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
              modeFilter === 'all' ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75] hover:bg-[#EAF3FF]'
            }`}
          >
            همه
          </button>
          {(['practice', 'simulator', 'adaptive', 'mistakes_review'] as ExamMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
                modeFilter === m ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75] hover:bg-[#EAF3FF]'
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        <div className="relative sm:w-56">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA9BD]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی درس یا آزمون..."
            className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] py-1.5 pl-3 pr-9 text-xs text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
          />
        </div>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-12 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-[#9AA9BD]" />
          <p className="mt-3 text-sm font-semibold text-[#172B4D]">هنوز آزمونی ثبت نکرده‌ای</p>
          <p className="mt-1 text-xs text-[#718096]">با شروع اولین تمرین یا آزمون شبیه‌ساز، کارنامه‌ات اینجا ذخیره می‌شود.</p>
          <button
            type="button"
            onClick={onExploreSubjects}
            className="mt-4 rounded-xl bg-[#2878C8] px-5 py-2 text-xs font-semibold text-white"
          >
            رفتن به فهرست دروس
          </button>
        </div>
      ) : (
        <div className="subtle-scroll overflow-x-auto rounded-2xl border border-[#E6ECF3] bg-white shadow-xs">
          <table className="w-full min-w-[640px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E6ECF3] bg-[#F6F9FD] text-xs font-semibold text-[#718096]">
                <th className="px-4 py-3">عنوان آزمون</th>
                <th className="px-4 py-3">نوع</th>
                <th className="px-4 py-3">تاریخ</th>
                <th className="px-4 py-3">زمان</th>
                <th className="px-4 py-3">صحیح / غلط</th>
                <th className="px-4 py-3">نتیجه</th>
                <th className="px-4 py-3 text-left">کارنامه</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className="border-b border-[#E6ECF3] last:border-b-0 hover:bg-[#F6F9FD]/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#172B4D]">{a.title}</p>
                    <p className="text-[11px] text-[#718096]">{a.subjectTitle}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#4A5B75]">{MODE_LABELS[a.mode]}</td>
                  <td className="px-4 py-3 text-xs text-[#718096]">
                    {a.submittedAt ? formatPersianDate(a.submittedAt) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#718096] tabular-nums">
                    {formatDurationPersian(a.durationSeconds)}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums">
                    <span className="font-semibold text-[#20A477]">{toFaDigits(a.correctCount)}</span>
                    <span className="mx-1 text-[#9AA9BD]">/</span>
                    <span className="font-semibold text-[#E45B64]">{toFaDigits(a.wrongCount)}</span>
                  </td>
                  <td className="px-4 py-3 font-bold tabular-nums">
                    <span className={a.percent >= 80 ? 'text-[#20A477]' : a.percent >= 60 ? 'text-[#2878C8]' : 'text-[#E45B64]'}>
                      {toFaDigits(a.percent)}٪
                    </span>
                  </td>
                  <td className="px-4 py-3 text-left">
                    <button
                      type="button"
                      onClick={() => onOpenReport(a)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF3] bg-white px-2.5 py-1 text-xs font-medium text-[#2878C8] hover:bg-[#EAF3FF]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>مشاهده</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
