import { useState } from 'react';
import { Lock, UserCheck, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { UserPublicProfile } from '../types/arena';

interface StudentIdentityModalProps {
  gradeId: string;
  gradeTitle: string;
  onRegistered: (user: UserPublicProfile) => void;
  onCancel?: () => void;
}

export function StudentIdentityModal({
  gradeId,
  gradeTitle,
  onRegistered,
  onCancel,
}: StudentIdentityModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 3) {
      setError('لطفاً نام و نام خانوادگی کامل خود را (حداقل ۳ کاراکتر) وارد کنید.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.studentIdentityRegister({ displayName: trimmed, gradeId });
      onRegistered(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ثبت هویت انجام نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/50 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-identity-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="mb-5 flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2878C8]/10 text-[#2878C8]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 id="student-identity-title" className="text-lg font-bold text-[#172B4D]">
              ثبت نام و هویت هنرجو
            </h2>
            <p className="mt-1 text-xs leading-6 text-slate-600">
              پایه انتخاب‌شده: <strong className="text-[#172B4D]">{gradeTitle}</strong>. برای ثبت
              سوابق آزمون‌ها و بخش مرور هوشمند، نام و نام خانوادگی خود را وارد کنید.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="student-fullname" className="mb-1.5 block text-xs font-semibold text-slate-700">
              نام و نام خانوادگی (کامل و واقعی)
            </label>
            <input
              id="student-fullname"
              type="text"
              autoFocus
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="مثال: علی رضایی"
              maxLength={60}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#172B4D] outline-none transition focus:border-[#2878C8] focus:ring-2 focus:ring-[#2878C8]/20"
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-6 text-amber-900">
            <div className="flex items-start gap-2">
              <Lock className="mt-1 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                پس از ثبت، نام شما به این مرورگر/دستگاه متصل می‌شود و امکان تغییر نام یا ثبت نام
                تکراری توسط هنرجو وجود ندارد. در صورت نیاز به اصلاح، فقط مدیر سامانه می‌تواند آن را
                تغییر دهد.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px] leading-5 text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              شناسایی دستگاه در سطح مرورگر (شناسه تصادفی امن) انجام می‌شود و برای بازیابی خودکار
              سوابق شما در مراجعه‌های بعدی کاربرد دارد.
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                انصراف
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || displayName.trim().length < 3}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2878C8] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1f62a5] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  در حال ثبت...
                </>
              ) : (
                'تأیید و ورود به سامانه'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
