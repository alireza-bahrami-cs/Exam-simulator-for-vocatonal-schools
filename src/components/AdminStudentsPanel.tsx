import { useEffect, useState } from 'react';
import {
  Search,
  Lock,
  Unlock,
  Edit3,
  History,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatAnswerForDisplay } from '../lib/evaluate';
import { formatRelativeFa, toFaDigits } from '../lib/format';
import type {
  AdminStudentSummary,
  AuditLogRecord,
  ExamAttemptRecord,
  GradeEntity,
  UserPublicProfile,
  WrongAnswerRecord,
} from '../types/arena';

interface AdminStudentsPanelProps {
  students: AdminStudentSummary[];
  grades: GradeEntity[];
  onRefresh: () => Promise<void> | void;
}

export function AdminStudentsPanel({ students, grades, onRefresh }: AdminStudentsPanelProps) {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Rename modal state
  const [renamingStudent, setRenamingStudent] = useState<AdminStudentSummary | null>(null);
  const [newName, setNewName] = useState('');

  // History drawer state
  const [historyStudent, setHistoryStudent] = useState<{
    student: UserPublicProfile;
    attempts: ExamAttemptRecord[];
    wrongAnswers: WrongAnswerRecord[];
    auditLogs: AuditLogRecord[];
  } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Global audit logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [showAudit, setShowAudit] = useState(false);

  const loadAudit = async () => {
    try {
      const res = await api.adminAuditLogs();
      setAuditLogs(res.logs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (showAudit) void loadAudit();
  }, [showAudit]);

  const gradeLabel = (gradeId: string | null) =>
    grades.find((g) => g.id === gradeId)?.title ?? (gradeId ? `پایه ${gradeId}` : 'نامشخص');

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.displayName.toLowerCase().includes(q) || s.username.toLowerCase().includes(q);
  });

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingStudent) return;
    setBusyId(renamingStudent.id);
    setNotice(null);
    try {
      await api.adminRenameStudent(renamingStudent.id, newName.trim());
      setRenamingStudent(null);
      setNewName('');
      await onRefresh();
      if (showAudit) await loadAudit();
      setNotice({ type: 'ok', text: 'نام هنرجو با موفقیت اصلاح شد و در گزارش رویدادها ثبت گردید.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در تغییر نام' });
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDevice = async (student: AdminStudentSummary) => {
    setBusyId(student.id);
    setNotice(null);
    try {
      await api.adminResetStudentDevice(student.id);
      await onRefresh();
      if (showAudit) await loadAudit();
      setNotice({
        type: 'ok',
        text: `اتصال دستگاه «${student.displayName}» آزاد شد.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در آزادسازی دستگاه' });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenHistory = async (studentId: string) => {
    setLoadingHistory(true);
    setNotice(null);
    try {
      const res = await api.adminStudentHistory(studentId);
      setHistoryStudent(res);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در دریافت تاریخچه' });
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام هنرجو..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3 text-xs outline-none focus:border-[#2878C8]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAudit((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            showAudit
              ? 'border-[#2878C8] bg-[#2878C8]/10 text-[#2878C8]'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          {showAudit ? 'بازگشت به فهرست هنرجویان' : 'مشاهده گزارش رویدادها (Audit Log)'}
        </button>
      </div>

      {notice && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {showAudit ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold text-[#172B4D]">گزارش رویدادهای مدیریتی و هویت</h4>
          {auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">هنوز رویدادی ثبت نشده است.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-[#172B4D]">{log.summary}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      عامل: {log.actorName} · نوع: {log.action}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400">{formatRelativeFa(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
              <tr>
                <th className="px-4 py-3">نام هنرجو</th>
                <th className="px-3 py-3">پایه</th>
                <th className="px-3 py-3">وضعیت هویت / دستگاه</th>
                <th className="px-3 py-3">آزمون‌ها</th>
                <th className="px-3 py-3">صف مرور هوشمند</th>
                <th className="px-3 py-3">میانگین</th>
                <th className="px-3 py-3">آخرین فعالیت</th>
                <th className="px-4 py-3">اقدامات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    هنرجویی یافت نشد.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#172B4D]">{s.displayName}</div>
                      <div className="text-[11px] text-slate-400">{s.isGuest ? 'مهمان' : s.username}</div>
                    </td>
                    <td className="px-3 py-3">{gradeLabel(s.gradeId)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {s.identityLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <Lock className="h-3 w-3" />
                            قفل‌شده
                          </span>
                        ) : null}
                        {s.deviceBound ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            متصل به دستگاه
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                            <Unlock className="h-3 w-3" />
                            آزاد
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">{toFaDigits(s.attemptsCount)}</td>
                    <td className="px-3 py-3">
                      {toFaDigits(s.wrongCount ?? 0)} سؤال
                      {(s.reviewAttemptsCount ?? 0) > 0 && (
                        <span className="mr-1 text-[10px] text-slate-400">
                          ({toFaDigits(s.reviewAttemptsCount ?? 0)} تلاش)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-bold text-[#2878C8]">{toFaDigits(s.averagePercent)}٪</td>
                    <td className="px-3 py-3 text-[11px] text-slate-500">
                      {s.lastActiveAt ? formatRelativeFa(s.lastActiveAt) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenHistory(s.id)}
                          disabled={loadingHistory}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <History className="h-3.5 w-3.5" />
                          سوابق
                        </button>
                        {!s.isGuest && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingStudent(s);
                                setNewName(s.displayName);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              تغییر نام
                            </button>
                            {s.deviceBound && (
                              <button
                                type="button"
                                onClick={() => void handleResetDevice(s)}
                                disabled={busyId === s.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                title="آزادسازی اتصال دستگاه"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                بازنشانی دستگاه
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Rename Modal */}
      {renamingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <h4 className="text-sm font-bold text-[#172B4D]">تغییر نام هنرجو (دسترسی مدیر)</h4>
            <p className="mt-1 text-xs text-slate-500">
              نام فعلی: <strong>{renamingStudent.displayName}</strong>
            </p>
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2878C8]"
              placeholder="نام و نام خانوادگی جدید"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingStudent(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={busyId === renamingStudent.id || newName.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-bold text-white"
              >
                {busyId === renamingStudent.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                ذخیره نام جدید
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activity History Modal */}
      {historyStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#172B4D]">
                  تاریخچه فعالیت: {historyStudent.student.displayName}
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  {gradeLabel(historyStudent.student.gradeId)} · {toFaDigits(historyStudent.attempts.length)} آزمون ثبت‌شده
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                بستن
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <h5 className="mb-2 text-xs font-bold text-[#172B4D]">آزمون‌ها</h5>
                {historyStudent.attempts.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز آزمونی ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2.5">
                    {historyStudent.attempts.map((a) => (
                      <div key={a.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#172B4D]">{a.title}</span>
                            <span className="mr-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {a.status === 'submitted' ? 'تکمیل‌شده' : 'ناتمام'}
                            </span>
                          </div>
                          <span className="font-bold text-[#2878C8]">
                            {toFaDigits(a.percent)}٪ ({toFaDigits(a.correctCount)} صحیح /{' '}
                            {toFaDigits(a.wrongCount)} غلط)
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
                          <span>شروع: {new Date(a.startedAt).toLocaleString('fa-IR')}</span>
                          {a.submittedAt && (
                            <span>پایان: {new Date(a.submittedAt).toLocaleString('fa-IR')}</span>
                          )}
                          {a.reviewMovedIds && a.reviewMovedIds.length > 0 && (
                            <span className="text-amber-700">
                              {toFaDigits(a.reviewMovedIds.length)} سؤال منتقل‌شده به مرور هوشمند
                            </span>
                          )}
                        </div>
                        {a.details.length > 0 && (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-[11px] font-semibold text-[#2878C8]">
                              نمایش جزئیات پاسخ‌ها ({toFaDigits(a.details.length)})
                            </summary>
                            <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                              {a.details.map((d) => (
                                <div key={d.questionId} className="flex items-start gap-2 text-[11px]">
                                  {d.isCorrect ? (
                                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  ) : (
                                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                                  )}
                                  <div className="flex-1">
                                    <div className="text-slate-800">{d.questionText}</div>
                                    <div className="text-slate-500">
                                      پاسخ هنرجو:{' '}
                                      {formatAnswerForDisplay(
                                        { type: d.questionType, options: d.questionOptions },
                                        d.userAnswer,
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h5 className="mb-2 text-xs font-bold text-[#172B4D]">
                  سوابق مرور هوشمند ({toFaDigits(historyStudent.wrongAnswers.length)})
                </h5>
                {historyStudent.wrongAnswers.length === 0 ? (
                  <p className="text-xs text-slate-400">موردی در مرور هوشمند ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2">
                    {historyStudent.wrongAnswers.map((w) => (
                      <div key={w.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#172B4D]">{w.question.text}</span>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              w.isResolved
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {w.isResolved ? 'رفع‌شده' : 'در انتظار مرور'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          تعداد خطا: {toFaDigits(w.wrongCount)} | تلاش‌های مرور:{' '}
                          {toFaDigits(w.reviewHistory?.length ?? 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
