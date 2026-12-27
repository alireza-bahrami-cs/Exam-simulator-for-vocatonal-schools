import { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import {
  STRUCTURE_LABELS,
  type SubjectCategory,
  type SubjectCategoryEntity,
  type SubjectSummaryDTO,
} from '../types/arena';
import { SubjectImage } from './SubjectImage';
import { toFaDigits } from '../lib/format';

interface SubjectsViewProps {
  gradeTitle: string;
  categories: SubjectCategoryEntity[];
  subjects: SubjectSummaryDTO[];
  loading: boolean;
  onOpenSubject: (subjectId: string) => void;
}

export function SubjectsView({ gradeTitle, categories, subjects, loading, onOpenSubject }: SubjectsViewProps) {
  const [category, setCategory] = useState<SubjectCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'mastery' | 'questions' | 'title'>('default');

  const sortedCategories = useMemo(
    () => [...categories].filter((c) => c.isPublished).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = subjects.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.units.some((u) => u.title.toLowerCase().includes(q))
      );
    });
    list = [...list];
    if (sortBy === 'mastery') list.sort((a, b) => b.masteryPercent - a.masteryPercent);
    else if (sortBy === 'questions') list.sort((a, b) => b.questionCount - a.questionCount);
    else if (sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else list.sort((a, b) => a.sortOrder - b.sortOrder);
    return list;
  }, [subjects, category, search, sortBy]);

  return (
    <div className="animate-gentle space-y-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#2878C8]">{gradeTitle}</p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#172B4D]">فهرست دروس</h1>
        </div>
        <p className="text-xs text-[#718096] tabular-nums">
          {toFaDigits(filtered.length)} درس ·{' '}
          {toFaDigits(filtered.reduce((s, x) => s + x.questionCount, 0))} سؤال فعال
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E6ECF3] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="subtle-scroll flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              category === 'all' ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75] hover:bg-[#EAF3FF]'
            }`}
          >
            همه دسته‌ها
          </button>
          {sortedCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                category === cat.id ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75] hover:bg-[#EAF3FF]'
              }`}
            >
              {cat.title}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA9BD]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="نام درس یا سرفصل..."
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] py-1.5 pl-3 pr-9 text-xs text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="مرتب‌سازی"
            className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2.5 py-1.5 text-xs text-[#172B4D] outline-none focus:border-[#2878C8]"
          >
            <option value="default">ترتیب آموزشی</option>
            <option value="mastery">تسلط</option>
            <option value="questions">تعداد سؤال</option>
            <option value="title">الفبایی</option>
          </select>
        </div>
      </div>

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
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-10 text-center text-sm text-[#718096]">
          هیچ درسی در این دسته‌بندی یافت نشد.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenSubject(s.id)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6ECF3] bg-white text-right shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#65A9E8] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#2878C8]"
            >
              <SubjectImage
                src={s.imageUrl}
                alt={`تصویر درس ${s.title}`}
                icon={s.icon}
                accentColor={s.accentColor || '#2878C8'}
                aspectClass="aspect-[16/10]"
              />

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold text-[#172B4D] transition-colors group-hover:text-[#2878C8]">
                    {s.title}
                  </h2>
                  <span className="shrink-0 text-[11px] font-medium text-[#718096]">{s.categoryTitle}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-6 text-[#718096]">{s.description}</p>

                <div className="mt-auto pt-4">
                  <div className="mb-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#718096]">
                      {toFaDigits(s.unitCount)} {s.structureType === 'module' ? 'پودمان' : 'فصل'} ·{' '}
                      {STRUCTURE_LABELS[s.structureType]}
                    </span>
                    <span className="font-semibold text-[#172B4D]">{toFaDigits(s.masteryPercent)}٪</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF4FB]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${s.masteryPercent}%`,
                        backgroundColor: s.masteryPercent >= 80 ? '#20A477' : '#2878C8',
                      }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs font-medium text-[#2878C8]">
                    <span className="tabular-nums">{toFaDigits(s.questionCount)} سؤال</span>
                    <span className="inline-flex items-center gap-1">
                      مشاهده <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
