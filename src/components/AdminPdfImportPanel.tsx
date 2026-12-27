import { useEffect, useState } from 'react';
import {
  FileUp,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Loader2,
  Save,
  Plus,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { toFaDigits } from '../lib/format';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type GradeEntity,
  type PdfImportDraftQuestion,
  type PdfImportJob,
  type QuestionType,
  type SubjectEntity,
} from '../types/arena';

interface AdminPdfImportPanelProps {
  grades: GradeEntity[];
  subjects: SubjectEntity[];
  onCommitted: () => Promise<void> | void;
}

function fileToBase64DataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
    reader.readAsDataURL(file);
  });
}

export function AdminPdfImportPanel({ grades, subjects, onCommitted }: AdminPdfImportPanelProps) {
  const [jobs, setJobs] = useState<PdfImportJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Upload form state
  const [title, setTitle] = useState('');
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [answerFile, setAnswerFile] = useState<File | null>(null);
  const [targetGradeId, setTargetGradeId] = useState<string>(grades[0]?.id ?? '11');
  const [targetSubjectId, setTargetSubjectId] = useState<string>('');
  const [targetUnitId, setTargetUnitId] = useState<string>('');
  const [createExamTitle, setCreateExamTitle] = useState('');
  const [examDuration, setExamDuration] = useState(40);

  // Active job editable copy
  const [drafts, setDrafts] = useState<PdfImportDraftQuestion[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);

  const loadJobs = async (preferId?: string) => {
    setLoading(true);
    try {
      const res = await api.adminPdfImports();
      setJobs(res.jobs);
      const nextId = preferId ?? selectedJobId ?? res.jobs[0]?.id ?? null;
      setSelectedJobId(nextId);
      const found = res.jobs.find((j) => j.id === nextId);
      if (found) {
        setDrafts(found.draftQuestions ?? []);
        setSelectedDraftIds(
          (found.draftQuestions ?? []).filter((d) => d.status === 'pending').map((d) => d.id),
        );
        if (found.gradeId) setTargetGradeId(found.gradeId);
        if (found.subjectId) setTargetSubjectId(found.subjectId);
        if (found.unitId) setTargetUnitId(found.unitId);
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در دریافت فهرست PDFها' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs();
  }, []);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;
  const filteredSubjects = subjects.filter((s) => s.gradeId === targetGradeId);
  const selectedSubject = subjects.find((s) => s.id === targetSubjectId) ?? filteredSubjects[0] ?? null;
  const availableUnits = selectedSubject?.units ?? [];

  useEffect(() => {
    if (selectedSubject && selectedSubject.id !== targetSubjectId) {
      setTargetSubjectId(selectedSubject.id);
      setTargetUnitId(selectedSubject.units[0]?.id ?? '');
    }
  }, [targetGradeId]);

  const handleSelectJob = (job: PdfImportJob) => {
    setSelectedJobId(job.id);
    setDrafts(job.draftQuestions ?? []);
    setSelectedDraftIds((job.draftQuestions ?? []).filter((d) => d.status === 'pending').map((d) => d.id));
    if (job.gradeId) setTargetGradeId(job.gradeId);
    if (job.subjectId) setTargetSubjectId(job.subjectId);
    if (job.unitId) setTargetUnitId(job.unitId);
    setNotice(null);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionFile) {
      setNotice({ type: 'err', text: 'لطفاً فایل PDF سؤالات را انتخاب کنید.' });
      return;
    }
    if (questionFile.size > 10 * 1024 * 1024) {
      setNotice({ type: 'err', text: 'حجم فایل PDF نباید بیشتر از ۱۰ مگابایت باشد.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const qBase64 = await fileToBase64DataUrl(questionFile);
      const aBase64 = answerFile ? await fileToBase64DataUrl(answerFile) : undefined;
      const res = await api.adminUploadPdf({
        title: title.trim() || questionFile.name.replace(/\.pdf$/i, ''),
        questionFileName: questionFile.name,
        questionPdfBase64: qBase64,
        answerFileName: answerFile?.name,
        answerPdfBase64: aBase64,
        gradeId: targetGradeId || null,
        subjectId: selectedSubject?.id ?? null,
        unitId: targetUnitId || availableUnits[0]?.id || null,
      });
      setTitle('');
      setQuestionFile(null);
      setAnswerFile(null);
      await loadJobs(res.job.id);
      setNotice({
        type: res.job.noTextDetected ? 'err' : 'ok',
        text: res.job.noTextDetected
          ? res.job.warningMessage || 'فایل فاقد متن قابل استخراج است.'
          : `فایل بارگذاری شد و ${toFaDigits(res.job.draftQuestions.length)} پیش‌نویس سؤال استخراج گردید. تا تأیید نهایی به بانک سؤالات اضافه نمی‌شوند.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در بارگذاری PDF' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadSeparateAnswer = async (file: File) => {
    if (!selectedJob) return;
    setBusy(true);
    setNotice(null);
    try {
      const aBase64 = await fileToBase64DataUrl(file);
      const res = await api.adminUploadAnswerPdf(selectedJob.id, {
        answerFileName: file.name,
        answerPdfBase64: aBase64,
      });
      await loadJobs(res.job.id);
      setNotice({ type: 'ok', text: 'فایل پاسخنامه بارگذاری و با پیش‌نویس‌ها تطبیق داده شد.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در بارگذاری پاسخنامه' });
    } finally {
      setBusy(false);
    }
  };

  const updateDraft = (id: string, patch: Partial<PdfImportDraftQuestion>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const addEmptyDraft = () => {
    const newDraft: PdfImportDraftQuestion = {
      id: `draft-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      numberLabel: `${drafts.length + 1}`,
      type: 'descriptive',
      text: '',
      options: [],
      correct: [''],
      acceptedAnswers: [],
      explanation: '',
      difficulty: 'medium',
      points: 1,
      status: 'pending',
    };
    setDrafts((prev) => [...prev, newDraft]);
    setSelectedDraftIds((prev) => [...prev, newDraft.id]);
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    setSelectedDraftIds((prev) => prev.filter((x) => x !== id));
  };

  const handleSaveDrafts = async () => {
    if (!selectedJob) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.adminUpdatePdfJob(selectedJob.id, {
        gradeId: targetGradeId || null,
        subjectId: selectedSubject?.id ?? null,
        unitId: targetUnitId || null,
        draftQuestions: drafts,
      });
      setJobs((prev) => prev.map((j) => (j.id === res.job.id ? res.job : j)));
      setDrafts(res.job.draftQuestions);
      setNotice({ type: 'ok', text: 'تغییرات پیش‌نویس‌ها ذخیره شد.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'خطا در ذخیره پیش‌نویس‌ها' });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveSelected = async () => {
    if (!selectedJob) return;
    const subjId = selectedSubject?.id || targetSubjectId;
    const unitId = targetUnitId || availableUnits[0]?.id;
    if (!subjId || !unitId) {
      setNotice({ type: 'err', text: 'لطفاً پایه، درس و فصل/پودمان مقصد را مشخص کنید.' });
      return;
    }
    if (selectedDraftIds.length === 0) {
      setNotice({ type: 'err', text: 'حداقل یک پیش‌نویس تأییدنشده را انتخاب کنید.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      // Persist any unsaved edits first
      await api.adminUpdatePdfJob(selectedJob.id, {
        gradeId: targetGradeId,
        subjectId: subjId,
        unitId,
        draftQuestions: drafts,
      });
      const res = await api.adminApprovePdfJob(selectedJob.id, {
        subjectId: subjId,
        unitId,
        approvedDraftIds: selectedDraftIds,
        createExamTitle: createExamTitle.trim() || undefined,
        durationMinutes: examDuration,
      });
      setCreateExamTitle('');
      await loadJobs(res.job.id);
      await onCommitted();
      setNotice({
        type: 'ok',
        text: `${toFaDigits(res.addedCount)} سؤال پس از تأیید شما به بانک سؤالات اضافه شد${res.exam ? ` و آزمون «${res.exam.title}» ساخته شد.` : '.'}`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof ApiError ? err.message : 'تأیید و افزودن ناموفق بود.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <FileUp className="h-5 w-5 text-[#2878C8]" />
          <div>
            <h3 className="text-sm font-bold text-[#172B4D]">بارگذاری PDF سؤالات و پاسخنامه</h3>
            <p className="text-xs text-slate-500">
              استخراج متن سبک روی سرور (بدون هوش مصنوعی و بدون OCR). فایل‌های اصلی در فضای خصوصی
              مدیریت ذخیره می‌شوند و سؤالات فقط پس از ویرایش و تأیید شما در بانک سؤالات قرار می‌گیرند.
            </p>
          </div>
        </div>

        <form onSubmit={handleUpload} className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان بسته / آزمون (اختیاری)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#2878C8]"
          />
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:border-[#2878C8]">
            <span className="truncate">{questionFile ? questionFile.name : 'انتخاب PDF سؤالات (حداکثر ۱۰MB)'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => setQuestionFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:border-[#2878C8]">
            <span className="truncate">{answerFile ? answerFile.name : 'PDF پاسخنامه مجزا (اختیاری)'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => setAnswerFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !questionFile}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2878C8] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1f62a5] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
            بارگذاری و استخراج پیش‌نویس
          </button>
        </form>

        {notice && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {notice.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Jobs List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h4 className="mb-3 text-xs font-bold text-[#172B4D]">فایل‌های PDF بارگذاری‌شده ({toFaDigits(jobs.length)})</h4>
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">در حال بارگذاری...</div>
          ) : jobs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">هنوز فایل PDFای ثبت نشده است.</div>
          ) : (
            <div className="space-y-2">
              {jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => handleSelectJob(job)}
                  className={`w-full rounded-xl border p-3 text-right transition ${
                    job.id === selectedJobId
                      ? 'border-[#2878C8] bg-[#2878C8]/5'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-1 text-xs font-bold text-[#172B4D]">{job.title}</span>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        job.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : job.status === 'partial'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {job.status === 'approved'
                        ? 'تأیید شده'
                        : job.status === 'partial'
                          ? 'تأیید جزئی'
                          : 'پیش‌نویس'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                    <FileText className="h-3.5 w-3.5" />
                    <span>{toFaDigits(job.pageCount)} صفحه</span>
                    <span>·</span>
                    <span>{toFaDigits(job.draftQuestions.length)} پیش‌نویس</span>
                    {job.approvedCount > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-700">{toFaDigits(job.approvedCount)} افزوده‌شده</span>
                      </>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Job Details */}
        <div className="space-y-4 lg:col-span-8">
          {!selectedJob ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              یک فایل PDF را از فهرست سمت راست انتخاب کنید.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#172B4D]">{selectedJob.title}</h4>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      فایل سؤالات: {selectedJob.questionFileName} ({toFaDigits(selectedJob.pageCount)} صفحه)
                      {selectedJob.answerFileName ? ` | پاسخنامه: ${selectedJob.answerFileName}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={api.adminDownloadPdfUrl(selectedJob.id, 'question')}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      دانلود PDF اصلی
                    </a>
                    {selectedJob.answerFileStoredName && (
                      <a
                        href={api.adminDownloadPdfUrl(selectedJob.id, 'answer')}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        دانلود پاسخنامه
                      </a>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#2878C8]/30 bg-[#2878C8]/5 px-3 py-1.5 text-[11px] font-semibold text-[#2878C8] hover:bg-[#2878C8]/10">
                      <FileUp className="h-3.5 w-3.5" />
                      بارگذاری/جایگزینی پاسخنامه PDF
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadSeparateAnswer(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {selectedJob.warningMessage && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{selectedJob.warningMessage}</span>
                  </div>
                )}

                <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <summary className="cursor-pointer text-xs font-bold text-slate-700">
                    مشاهده متن خام استخراج‌شده (سؤالات و پاسخنامه)
                  </summary>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[11px] font-semibold text-slate-600">متن سؤالات:</div>
                      <pre
                        dir="auto"
                        className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] leading-5 text-slate-700"
                      >
                        {selectedJob.extractedQuestionText || 'متنی استخراج نشده است.'}
                      </pre>
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] font-semibold text-slate-600">متن پاسخنامه:</div>
                      <pre
                        dir="auto"
                        className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] leading-5 text-slate-700"
                      >
                        {selectedJob.extractedAnswerText || 'پاسخنامه‌ای شناسایی نشده است.'}
                      </pre>
                    </div>
                  </div>
                </details>
              </div>

              {/* Target assignment + Approve controls */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="text-xs font-bold text-[#172B4D]">
                    مقصد انتشار و تأیید نهایی ({toFaDigits(selectedDraftIds.length)} مورد انتخاب‌شده)
                  </h5>
                  <button
                    type="button"
                    onClick={addEmptyDraft}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    افزودن پیش‌نویس دستی
                  </button>
                </div>

                <div className="grid gap-2.5 md:grid-cols-4">
                  <select
                    value={targetGradeId}
                    onChange={(e) => setTargetGradeId(e.target.value)}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    {grades.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedSubject?.id ?? ''}
                    onChange={(e) => {
                      setTargetSubjectId(e.target.value);
                      const s = subjects.find((x) => x.id === e.target.value);
                      setTargetUnitId(s?.units[0]?.id ?? '');
                    }}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    {filteredSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={targetUnitId || availableUnits[0]?.id || ''}
                    onChange={(e) => setTargetUnitId(e.target.value)}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={createExamTitle}
                    onChange={(e) => setCreateExamTitle(e.target.value)}
                    placeholder="ساخت آزمون شبیه‌ساز جدید (اختیاری)"
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-2 text-[11px] text-slate-600">
                    <span>زمان آزمون جدید (دقیقه):</span>
                    <input
                      type="number"
                      min={3}
                      max={180}
                      value={examDuration}
                      onChange={(e) => setExamDuration(Number(e.target.value) || 30)}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDrafts}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      ذخیره پیش‌نویس‌ها
                    </button>
                    <button
                      type="button"
                      onClick={handleApproveSelected}
                      disabled={busy || selectedDraftIds.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      تأیید نهایی و افزودن به بانک سؤالات
                    </button>
                  </div>
                </div>
              </div>

              {/* Draft Editor Cards */}
              <div className="space-y-3">
                {drafts.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    پیش‌نویسی استخراج نشده است. می‌توانید با دکمه «افزودن پیش‌نویس دستی» سؤال اضافه کنید.
                  </div>
                ) : (
                  drafts.map((d) => {
                    const checked = selectedDraftIds.includes(d.id);
                    const locked = d.status === 'approved';
                    return (
                      <div
                        key={d.id}
                        className={`rounded-2xl border p-4 ${
                          locked
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : d.status === 'rejected'
                              ? 'border-slate-200 bg-slate-50 opacity-70'
                              : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {!locked && d.status !== 'rejected' && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedDraftIds((prev) =>
                                    e.target.checked
                                      ? [...prev, d.id]
                                      : prev.filter((x) => x !== d.id),
                                  );
                                }}
                                className="h-4 w-4 rounded accent-[#2878C8]"
                              />
                            )}
                            <span className="text-xs font-bold text-[#172B4D]">
                              سؤال {d.numberLabel || '—'}
                            </span>
                            {locked && (
                              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                افزوده‌شده به بانک
                              </span>
                            )}
                            {d.status === 'rejected' && (
                              <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                رد شده
                              </span>
                            )}
                          </div>
                          {!locked && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(d.id, {
                                    status: d.status === 'rejected' ? 'pending' : 'rejected',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                {d.status === 'rejected' ? 'بازگردانی' : 'رد'}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeDraft(d.id)}
                                className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                title="حذف پیش‌نویس"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid gap-2.5 md:grid-cols-4">
                          <select
                            disabled={locked}
                            value={d.type}
                            onChange={(e) => updateDraft(d.id, { type: e.target.value as QuestionType })}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          >
                            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                              <option key={t} value={t}>
                                {QUESTION_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                          <select
                            disabled={locked}
                            value={d.difficulty}
                            onChange={(e) =>
                              updateDraft(d.id, { difficulty: e.target.value as Difficulty })
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          >
                            {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((diff) => (
                              <option key={diff} value={diff}>
                                {DIFFICULTY_LABELS[diff]}
                              </option>
                            ))}
                          </select>
                          <input
                            disabled={locked}
                            type="number"
                            step="0.25"
                            min="0.25"
                            value={d.points}
                            onChange={(e) =>
                              updateDraft(d.id, { points: Math.max(0.25, Number(e.target.value) || 1) })
                            }
                            placeholder="بارم"
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            disabled={locked}
                            type="text"
                            value={d.correct.join(', ')}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (d.type === 'mcq' || d.type === 'true_false' || d.type === 'multi') {
                                const nums = raw
                                  .split(',')
                                  .map((x) => x.trim())
                                  .filter(Boolean)
                                  .map((x) => (Number.isNaN(Number(x)) ? x : Number(x)));
                                updateDraft(d.id, { correct: nums });
                              } else {
                                updateDraft(d.id, {
                                  correct: raw
                                    .split(',')
                                    .map((x) => x.trim())
                                    .filter(Boolean),
                                });
                              }
                            }}
                            placeholder={
                              d.type === 'mcq' || d.type === 'true_false'
                                ? 'شماره گزینه صحیح (۰ مبنا)'
                                : 'پاسخ صحیح'
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>

                        <textarea
                          disabled={locked}
                          dir="auto"
                          rows={2}
                          value={d.text}
                          onChange={(e) => updateDraft(d.id, { text: e.target.value })}
                          placeholder="متن سؤال"
                          className="mt-2.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#2878C8]"
                        />

                        {(d.type === 'mcq' || d.type === 'multi' || d.type === 'true_false') && (
                          <input
                            disabled={locked}
                            dir="auto"
                            type="text"
                            value={d.options.join(' | ')}
                            onChange={(e) =>
                              updateDraft(d.id, {
                                options: e.target.value.split('|').map((x) => x.trim()),
                              })
                            }
                            placeholder="گزینه‌ها جداشده با |"
                            className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        )}

                        {(d.type === 'descriptive' || d.type === 'short_answer' || d.type === 'fill_blank') && (
                          <input
                            disabled={locked}
                            dir="auto"
                            type="text"
                            value={(d.acceptedAnswers ?? []).join(' | ')}
                            onChange={(e) =>
                              updateDraft(d.id, {
                                acceptedAnswers: e.target.value
                                  .split('|')
                                  .map((x) => x.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="پاسخ‌های معادل قابل قبول (جداشده با |)"
                            className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
