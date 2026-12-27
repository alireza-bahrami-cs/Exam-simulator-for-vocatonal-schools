import { useState, type FormEvent } from 'react';
import { Flame, GraduationCap, Lock, LogOut, UserCircle2, X } from 'lucide-react';
import type { UserPublicProfile } from '../types/arena';
import { api, ApiError } from '../lib/api';
import { toFaDigits } from '../lib/format';

interface AuthModalProps {
  user: UserPublicProfile | null;
  activeGradeId: string | null;
  activeGradeTitle?: string;
  onClose: () => void;
  onAuthChange: (user: UserPublicProfile | null, adminSetupRequired?: boolean) => void;
}

export function AuthModal({ user, activeGradeId, activeGradeTitle, onClose, onAuthChange }: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignedIn = Boolean(user && !user.isGuest);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        tab === 'login'
          ? await api.login({ username, password, mode: 'student' })
          : await api.register({ username, displayName, password, gradeId: activeGradeId });
      onAuthChange(res.user, res.adminSetupRequired);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'عملیات انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await api.logout();
      onAuthChange(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-gentle w-full max-w-md rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="auth-modal-title" className="text-lg font-bold text-[#172B4D]">
            {isSignedIn ? 'حساب هنرجو' : 'ورود به حساب پویندگان'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#718096] hover:bg-[#EAF3FF] hover:text-[#172B4D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isSignedIn && user ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF3FF] text-[#2878C8]">
                <UserCircle2 className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-bold text-[#172B4D]">{user.displayName}</p>
                <p className="truncate text-xs text-[#718096]" dir="ltr">
                  @{user.username}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl border border-[#E6ECF3] p-3">
                <GraduationCap className="mx-auto h-5 w-5 text-[#2878C8]" />
                <p className="mt-1 text-sm font-bold text-[#172B4D]">
                  {activeGradeTitle || (user.gradeId ? `پایه ${toFaDigits(user.gradeId)}` : 'انتخاب‌نشده')}
                </p>
                <p className="text-xs text-[#718096]">پایه فعال</p>
              </div>
              <div className="rounded-xl border border-[#E6ECF3] p-3">
                <Flame className="mx-auto h-5 w-5 text-[#E9A23B]" />
                <p className="mt-1 text-sm font-bold text-[#172B4D] tabular-nums">
                  {toFaDigits(user.streakCount)} روز
                </p>
                <p className="text-xs text-[#718096]">تداوم تمرین</p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
              <Lock className="mt-1 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                نام و نام خانوادگی شما به این دستگاه متصل و قفل شده است. تغییر نام یا بازنشانی دستگاه فقط توسط مدیر سامانه امکان‌پذیر است.
              </span>
            </div>

            {!user.identityLocked && (
              <button
                type="button"
                onClick={handleLogout}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#F3CFD2] bg-[#FDEEEF] py-2.5 text-sm font-semibold text-[#C2414B] transition-colors hover:bg-[#FADCE0]"
              >
                <LogOut className="h-4 w-4" />
                <span>خروج از حساب</span>
              </button>
            )}
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-xs leading-6 text-[#718096]">
              با ایجاد حساب کاربری، تاریخچه آزمون‌ها، کارنامه‌ها و بانک اشتباهات شما همیشه ذخیره می‌شود و روی دستگاه‌های مختلف در دسترس خواهد بود.
            </p>

            <div className="mt-4 grid grid-cols-2 rounded-xl bg-[#F6F9FD] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                  tab === 'login' ? 'bg-white text-[#2878C8] shadow-xs' : 'text-[#718096]'
                }`}
              >
                ورود
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                  tab === 'register' ? 'bg-white text-[#2878C8] shadow-xs' : 'text-[#718096]'
                }`}
              >
                ثبت‌نام هنرجو
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {tab === 'register' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A5B75]">نام و نام خانوادگی</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="مثلاً: امیررضا محمدی"
                    className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-sm text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">نام کاربری (انگلیسی)</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="student_10"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">رمز عبور</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm text-[#172B4D] outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-[#FDEEEF] px-3 py-2 text-xs text-[#C2414B]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#2878C8] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8] disabled:opacity-60"
              >
                {busy ? 'در حال بررسی...' : tab === 'login' ? 'ورود' : 'ثبت‌نام و ذخیره سوابق'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
