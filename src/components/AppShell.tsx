import { useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ClipboardList,
  Home,
  Menu,
  PanelRightClose,
  PanelRightOpen,
  UserCircle2,
  X,
} from 'lucide-react';
import type { AppRoute, UserPublicProfile } from '../types/arena';
import type { GradeSummaryDTO } from '../lib/api';
import { toFaDigits } from '../lib/format';
import logoMark from '../assets/images/pooyandegan_logo_mark_1797714644130.jpg';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface AppShellProps {
  route: AppRoute;
  grades: GradeSummaryDTO[];
  activeGradeId: string | null;
  user: UserPublicProfile | null;
  mistakesCount: number;
  breadcrumbs: BreadcrumbItem[];
  onNavigate: (route: AppRoute) => void;
  onSelectGrade: (gradeId: string) => void;
  onOpenAuth: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'داشبورد', icon: Home },
  { id: 'subjects', label: 'دروس', icon: BookOpen },
  { id: 'my-exams', label: 'آزمون‌های من', icon: ClipboardList },
  { id: 'mistakes', label: 'مرور هوشمند', icon: AlertCircle },
  { id: 'analytics', label: 'عملکرد من', icon: BarChart3 },
];

export function AppShell({
  route,
  grades,
  activeGradeId,
  user,
  mistakesCount,
  breadcrumbs,
  onNavigate,
  onSelectGrade,
  onOpenAuth,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const isActive = (id: AppRoute) => {
    if (id === 'subjects' && route === 'subject') return true;
    if (id === 'my-exams' && route === 'result') return true;
    return route === id;
  };

  return (
    <div className="flex min-h-screen bg-[#F6F9FD] text-[#172B4D]">
      {/* Desktop RTL Sidebar */}
      <aside
        aria-label="منوی اصلی"
        className={`hidden shrink-0 border-l border-[#E6ECF3] bg-white transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E6ECF3] px-4">
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            className="flex min-w-0 items-center gap-2.5 rounded-lg text-right focus-visible:outline-2 focus-visible:outline-[#2878C8]"
          >
            <img
              src={logoMark}
              alt="نشان هنرستان پویندگان"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-xl border border-[#E6ECF3] bg-white object-cover"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-[#172B4D]">آزمون پویندگان</p>
                <p className="truncate text-[11px] text-[#718096]">شبیه‌ساز و کمکیار</p>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'باز کردن منوی کناری' : 'جمع کردن منوی کناری'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#718096] transition-colors hover:bg-[#EAF3FF] hover:text-[#2878C8]"
          >
            {collapsed ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#EAF3FF] font-semibold text-[#2878C8]'
                    : 'text-[#4A5B75] hover:bg-[#F6F9FD] hover:text-[#172B4D]'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.75} />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.id === 'mistakes' && mistakesCount > 0 && (
                  <span className="mr-auto rounded-full bg-[#FDEEEF] px-2 py-0.5 text-[11px] font-semibold text-[#E45B64] tabular-nums">
                    {toFaDigits(mistakesCount)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E6ECF3] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('welcome')}
              className="flex shrink-0 items-center gap-2 lg:hidden"
              aria-label="بازگشت به انتخاب پایه"
            >
              <img
                src={logoMark}
                alt="نشان هنرستان پویندگان"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg border border-[#E6ECF3] bg-white object-cover"
              />
            </button>

            <nav aria-label="مسیر صفحه" className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
              {breadcrumbs.map((crumb, idx) => (
                <div key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                  {idx > 0 && <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-[#9AA9BD]" aria-hidden="true" />}
                  {crumb.onClick ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="truncate whitespace-nowrap text-[#718096] transition-colors hover:text-[#2878C8]"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="truncate font-semibold text-[#172B4D]">{crumb.label}</span>
                  )}
                </div>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Persistent Header Grade Switcher */}
            {grades.length > 0 && (
              <div
                className="hidden items-center rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-0.5 sm:flex"
                role="group"
                aria-label="تغییر پایه تحصیلی"
              >
                {grades.slice(0, 4).map((g) => {
                  const selected = activeGradeId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onSelectGrade(g.id)}
                      aria-pressed={selected}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-white font-semibold text-[#2878C8] shadow-xs'
                          : 'text-[#718096] hover:text-[#172B4D]'
                      }`}
                    >
                      {g.title.replace('پایه ', '')}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Account Button */}
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#E6ECF3] bg-white px-3 py-1.5 text-xs font-medium text-[#172B4D] transition-colors hover:border-[#65A9E8] hover:bg-[#EAF3FF]/50"
            >
              <UserCircle2 className="h-4 w-4 text-[#2878C8]" aria-hidden="true" />
              <span className="hidden max-w-[140px] truncate sm:inline">
                {user && !user.isGuest ? user.displayName : 'هویت هنرجو'}
              </span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="ناوبری موبایل"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-[#E6ECF3] bg-white/98 px-1 backdrop-blur-sm lg:hidden"
      >
        {(
          [
            { id: 'dashboard', label: 'داشبورد', icon: Home },
            { id: 'subjects', label: 'دروس', icon: BookOpen },
            { id: 'mistakes', label: 'مرور', icon: AlertCircle },
            { id: 'analytics', label: 'عملکرد', icon: BarChart3 },
          ] as { id: AppRoute; label: string; icon: typeof Home }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onNavigate(item.id);
              }}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[#2878C8]' : 'text-[#718096]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{item.label}</span>
              {item.id === 'mistakes' && mistakesCount > 0 && (
                <span className="absolute left-1/2 top-1 translate-x-2 rounded-full bg-[#E45B64] px-1 text-[9px] font-bold text-white tabular-nums">
                  {toFaDigits(mistakesCount)}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
            moreOpen || route === 'my-exams' ? 'text-[#2878C8]' : 'text-[#718096]'
          }`}
        >
          {moreOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          <span>بیشتر</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#172B4D]/35 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="animate-gentle absolute inset-x-0 bottom-16 rounded-t-2xl border-t border-[#E6ECF3] bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {grades.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[#E6ECF3] pb-3">
                <span className="text-xs text-[#718096]">پایه:</span>
                {grades.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSelectGrade(g.id);
                      setMoreOpen(false);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeGradeId === g.id
                        ? 'bg-[#EAF3FF] font-semibold text-[#2878C8]'
                        : 'bg-[#F6F9FD] text-[#4A5B75]'
                    }`}
                  >
                    {g.title}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'my-exams', label: 'آزمون‌های من', icon: ClipboardList },
                ] as { id: AppRoute; label: string; icon: typeof Home }[]
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onNavigate(item.id);
                    }}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-3 text-xs font-medium text-[#172B4D]"
                  >
                    <Icon className="h-5 w-5 text-[#2878C8]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
