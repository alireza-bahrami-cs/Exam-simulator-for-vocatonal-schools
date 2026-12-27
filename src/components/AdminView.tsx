import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  MODE_LABELS,
  QUESTION_TYPE_LABELS,
  STRUCTURE_LABELS,
  SUBJECT_COLOR_OPTIONS,
  type AdminReportResponse,
  type Difficulty,
  type ExamDefinition,
  type ExamMode,
  type GradeEntity,
  type QuestionEntity,
  type StructureType,
  type SubjectCategory,
  type SubjectCategoryEntity,
  type SubjectEntity,
  type UserPublicProfile,
} from '../types/arena';
import { api, ApiError } from '../lib/api';
import { formatPersianDate, toFaDigits } from '../lib/format';
import { SubjectImage } from './SubjectImage';
import { AdminPdfImportPanel } from './AdminPdfImportPanel';
import { AdminStudentsPanel } from './AdminStudentsPanel';

interface AdminViewProps {
  user: UserPublicProfile | null;
  adminSetupRequired: boolean;
  envAdminEnabled: boolean;
  onAuthChange: (user: UserPublicProfile | null, adminSetupRequired?: boolean) => void;
  onCurriculumChanged: () => void;
}

type AdminTab =
  | 'subjects'
  | 'categories'
  | 'units'
  | 'questions'
  | 'pdf-import'
  | 'exams'
  | 'students'
  | 'grades'
  | 'reports'
  | 'backup';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export function AdminView({
  user,
  adminSetupRequired,
  envAdminEnabled,
  onAuthChange,
  onCurriculumChanged,
}: AdminViewProps) {
  const isAdmin = user?.role === 'admin';

  // Auth form states
  const [claimUser, setClaimUser] = useState('admin');
  const [claimName, setClaimName] = useState('مدیر هنرستان پویندگان');
  const [claimPass, setClaimPass] = useState('');
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Admin data states
  const [tab, setTab] = useState<AdminTab>('subjects');
  const [grades, setGrades] = useState<GradeEntity[]>([]);
  const [categories, setCategories] = useState<SubjectCategoryEntity[]>([]);
  const [subjects, setSubjects] = useState<SubjectEntity[]>([]);
  const [exams, setExams] = useState<ExamDefinition[]>([]);
  const [report, setReport] = useState<AdminReportResponse | null>(null);
  const [stats, setStats] = useState({ totalUsers: 0, totalAttempts: 0, totalQuestions: 0 });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Subject filter
  const [subjectGradeFilter, setSubjectGradeFilter] = useState<string>('all');

  // Create subject form
  const [newSubGrade, setNewSubGrade] = useState('10');
  const [newSubCat, setNewSubCat] = useState<SubjectCategory>('specialized');
  const [newSubStruct, setNewSubStruct] = useState<StructureType>('module');
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');
  const [newSubColor, setNewSubColor] = useState('#2878C8');
  const [newSubUnitCount, setNewSubUnitCount] = useState(5);

  // Edit subject inline state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubTitle, setEditSubTitle] = useState('');
  const [editSubDesc, setEditSubDesc] = useState('');
  const [editSubGrade, setEditSubGrade] = useState('10');
  const [editSubCat, setEditSubCat] = useState('specialized');
  const [editSubStruct, setEditSubStruct] = useState<StructureType>('module');
  const [editSubDuration, setEditSubDuration] = useState(10);
  const [uploadingImageFor, setUploadingImageFor] = useState<string | null>(null);

  // Category form
  const [newCatTitle, setNewCatTitle] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatStruct, setNewCatStruct] = useState<StructureType>('module');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatTitle, setEditCatTitle] = useState('');
  const [editCatStruct, setEditCatStruct] = useState<StructureType>('module');

  // Grade form
  const [newGradeTitle, setNewGradeTitle] = useState('');
  const [newGradeDesc, setNewGradeDesc] = useState('');

  // Selected subject/unit for Units & Questions tabs
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');

  // Unit form & edit
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [newUnitDiff, setNewUnitDiff] = useState<Difficulty>('easy');
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [editUnitTitle, setEditUnitTitle] = useState('');
  const [editUnitDesc, setEditUnitDesc] = useState('');
  const [editUnitDiff, setEditUnitDiff] = useState<Difficulty>('easy');

  // Question form
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionEntity['type']>('mcq');
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState(0);
  const [qCorrectMulti, setQCorrectMulti] = useState<number[]>([0]);
  const [qCorrectText, setQCorrectText] = useState('');
  const [qAcceptedText, setQAcceptedText] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState<Difficulty>('easy');
  const [qPoints, setQPoints] = useState(1);
  const [qExamId, setQExamId] = useState<string>('');
  const [qIsActive, setQIsActive] = useState<boolean>(true);

  // Exam form
  const [exSubjectId, setExSubjectId] = useState('');
  const [exTitle, setExTitle] = useState('');
  const [exMode, setExMode] = useState<ExamMode>('simulator');
  const [exDuration, setExDuration] = useState(15);
  const [exCount, setExCount] = useState(10);
  const [exDiff, setExDiff] = useState<Difficulty | 'mixed'>('mixed');

  const [confirmReset, setConfirmReset] = useState(false);

  const notify = (type: 'ok' | 'err', text: string) => {
    setMessage({ type, text });
    window.setTimeout(() => setMessage(null), 4500);
  };

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const res = await api.adminOverview();
      setGrades(res.grades);
      setCategories(res.categories);
      setSubjects(res.subjects);
      setExams(res.exams);
      setStats(res.stats);
      if (res.subjects.length > 0 && !res.subjects.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(res.subjects[0].id);
        setSelectedUnitId(res.subjects[0].units[0]?.id ?? '');
      }
      if (res.subjects.length > 0 && !exSubjectId) {
        setExSubjectId(res.subjects[0].id);
      }
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof ApiError ? err.message : 'بارگذاری اطلاعات مدیریت انجام نشد.' });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedSubjectId, exSubjectId]);

  const loadReports = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await api.adminReports();
      setReport(res.report);
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (isAdmin && (tab === 'reports' || tab === 'students')) {
      void loadReports();
    }
  }, [isAdmin, tab, loadReports]);

  const categoryTitle = (id: string) => categories.find((c) => c.id === id)?.title ?? id;
  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) ?? null;
  const activeUnit = activeSubject?.units.find((u) => u.id === selectedUnitId) ?? activeSubject?.units[0] ?? null;

  const filteredSubjects =
    subjectGradeFilter === 'all' ? subjects : subjects.filter((s) => s.gradeId === subjectGradeFilter);

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await api.claimAdmin({ username: claimUser, displayName: claimName, password: claimPass });
      onAuthChange(res.user, false);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'ثبت حساب مدیر ناموفق بود.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await api.login({ username: loginUser, password: loginPass, mode: 'admin' });
      onAuthChange(res.user, false);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'ورود به پنل مدیریت ناموفق بود.');
    } finally {
      setAuthBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="animate-gentle mx-auto max-w-md py-6">
        <div className="rounded-2xl border border-[#E6ECF3] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF3FF] text-[#2878C8]">
            {adminSetupRequired ? <ShieldCheck className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#172B4D]">
            {adminSetupRequired ? 'راه‌اندازی اولیه حساب مدیریت' : 'ورود به پنل مدیریت سامانه'}
          </h1>
          <p className="mt-1.5 text-xs leading-6 text-[#718096]">
            {adminSetupRequired
              ? 'هنوز رمز مدیریتی تعریف نشده است. یک حساب مدیر امن بسازید تا دسترسی ویرایش دروس، دسته‌بندی‌ها، تصاویر و سؤالات تنها برای شما فعال باشد.'
              : envAdminEnabled
                ? 'رمز مدیریت تعریف‌شده در تنظیمات سرور را وارد کنید.'
                : 'نام کاربری و رمز عبور مدیر سامانه را وارد کنید.'}
          </p>

          {adminSetupRequired ? (
            <form onSubmit={handleClaimAdmin} className="mt-5 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">نام نمایشی مدیر</label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-sm outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">نام کاربری (انگلیسی)</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={claimUser}
                  onChange={(e) => setClaimUser(e.target.value)}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">رمز عبور مدیر (حداقل ۸ کاراکتر)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  dir="ltr"
                  value={claimPass}
                  onChange={(e) => setClaimPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>
              {authError && <p className="rounded-xl bg-[#FDEEEF] px-3 py-2 text-xs text-[#C2414B]">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-[#2878C8] py-2.5 text-sm font-semibold text-white hover:bg-[#1E63A8] disabled:opacity-60"
              >
                {authBusy ? 'در حال ثبت...' : 'ایجاد حساب مدیر و ورود'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="mt-5 space-y-3">
              {!envAdminEnabled && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A5B75]">نام کاربری مدیر</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm outline-none focus:border-[#2878C8] focus:bg-white"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A5B75]">رمز مدیریت</label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3.5 py-2.5 text-left text-sm outline-none focus:border-[#2878C8] focus:bg-white"
                />
              </div>
              {authError && <p className="rounded-xl bg-[#FDEEEF] px-3 py-2 text-xs text-[#C2414B]">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-[#2878C8] py-2.5 text-sm font-semibold text-white hover:bg-[#1E63A8] disabled:opacity-60"
              >
                {authBusy ? 'در حال بررسی...' : 'ورود به مدیریت'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== HANDLERS ====================
  const handleAddSubject = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddSubject({
        gradeId: newSubGrade,
        category: newSubCat,
        structureType: newSubStruct,
        title: newSubTitle,
        description: newSubDesc,
        accentColor: newSubColor,
        unitCount: newSubUnitCount,
      });
      setNewSubTitle('');
      setNewSubDesc('');
      notify('ok', 'درس جدید با موفقیت ایجاد شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ثبت درس انجام نشد.');
    }
  };

  const startEditSubject = (s: SubjectEntity) => {
    setEditingSubjectId(s.id);
    setEditSubTitle(s.title);
    setEditSubDesc(s.description);
    setEditSubGrade(s.gradeId);
    setEditSubCat(s.category);
    setEditSubStruct(s.structureType);
    setEditSubDuration(s.defaultDurationMinutes);
  };

  const handleSaveSubject = async (id: string) => {
    try {
      await api.adminUpdateSubject(id, {
        title: editSubTitle.trim(),
        description: editSubDesc.trim(),
        gradeId: editSubGrade,
        category: editSubCat,
        structureType: editSubStruct,
        defaultDurationMinutes: editSubDuration,
      });
      setEditingSubjectId(null);
      notify('ok', 'تغییرات درس ذخیره شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ذخیره تغییرات انجام نشد.');
    }
  };

  const handleImageUpload = (subjectId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('err', 'فقط فرمت‌های JPG، PNG و WebP مجاز هستند.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      notify('err', 'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.');
      return;
    }
    setUploadingImageFor(subjectId);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result ?? '');
        await api.adminUploadSubjectImage(subjectId, dataUrl);
        notify('ok', 'تصویر درس با موفقیت به‌روزرسانی شد.');
        await loadOverview();
        onCurriculumChanged();
      } catch (err) {
        notify('err', err instanceof ApiError ? err.message : 'بارگذاری تصویر ناموفق بود.');
      } finally {
        setUploadingImageFor(null);
      }
    };
    reader.onerror = () => {
      setUploadingImageFor(null);
      notify('err', 'خواندن فایل تصویر ناموفق بود.');
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteImage = async (subjectId: string) => {
    try {
      await api.adminDeleteSubjectImage(subjectId);
      notify('ok', 'تصویر درس حذف شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'حذف تصویر ناموفق بود.');
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddCategory({
        id: newCatSlug.trim() || undefined,
        title: newCatTitle.trim(),
        defaultStructureType: newCatStruct,
      });
      setNewCatTitle('');
      setNewCatSlug('');
      notify('ok', 'دسته‌بندی جدید ایجاد شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'افزودن دسته‌بندی انجام نشد.');
    }
  };

  const handleSaveCategory = async (id: string) => {
    try {
      await api.adminUpdateCategory(id, { title: editCatTitle.trim(), defaultStructureType: editCatStruct });
      setEditingCatId(null);
      notify('ok', 'دسته‌بندی ویرایش شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ویرایش دسته‌بندی انجام نشد.');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await api.adminDeleteCategory(id);
      notify('ok', 'دسته‌بندی حذف شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'حذف دسته‌بندی انجام نشد.');
    }
  };

  const handleAddGrade = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.adminAddGrade({ title: newGradeTitle, description: newGradeDesc });
      setNewGradeTitle('');
      setNewGradeDesc('');
      notify('ok', 'پایه تحصیلی جدید اضافه شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'افزودن پایه انجام نشد.');
    }
  };

  const handleAddUnit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    try {
      await api.adminAddUnit(activeSubject.id, {
        title: newUnitTitle,
        description: newUnitDesc,
        difficulty: newUnitDiff,
      });
      setNewUnitTitle('');
      setNewUnitDesc('');
      notify('ok', 'پودمان / فصل جدید افزوده شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'افزودن بخش انجام نشد.');
    }
  };

  const handleSaveUnit = async (unitId: string) => {
    if (!activeSubject) return;
    try {
      await api.adminUpdateUnit(activeSubject.id, unitId, {
        title: editUnitTitle.trim(),
        description: editUnitDesc.trim(),
        difficulty: editUnitDiff,
      });
      setEditingUnitId(null);
      notify('ok', 'بخش آموزشی ویرایش شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ویرایش بخش انجام نشد.');
    }
  };

  const handleMoveUnit = async (index: number, delta: -1 | 1) => {
    if (!activeSubject) return;
    const target = index + delta;
    if (target < 0 || target >= activeSubject.units.length) return;
    const ids = activeSubject.units.map((u) => u.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await api.adminReorderUnits(activeSubject.id, ids);
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'تغییر ترتیب انجام نشد.');
    }
  };

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQType('mcq');
    setQText('');
    setQOptions(['', '', '', '']);
    setQCorrectIndex(0);
    setQCorrectMulti([0]);
    setQCorrectText('');
    setQAcceptedText('');
    setQExplanation('');
    setQDifficulty('easy');
    setQPoints(1);
    setQExamId('');
    setQIsActive(true);
  };

  const handleStartEditQuestion = (q: QuestionEntity) => {
    setEditingQuestionId(q.id);
    setQType(q.type);
    setQText(q.text);
    setQOptions(q.options.length > 0 ? [...q.options, ...Array(Math.max(0, 4 - q.options.length)).fill('')] : ['', '', '', '']);
    setQCorrectIndex(typeof q.correct[0] === 'number' ? q.correct[0] : 0);
    setQCorrectMulti(q.type === 'multi' ? q.correct.map(Number).filter((n) => !Number.isNaN(n)) : [0]);
    setQCorrectText(
      q.type === 'matching'
        ? q.correct.map(String).join('، ')
        : q.type === 'fill_blank' || q.type === 'short_answer' || q.type === 'descriptive'
          ? q.correct.map(String).join(' | ')
          : '',
    );
    setQAcceptedText((q.acceptedAnswers ?? []).join(' | '));
    setQExplanation(q.explanation || '');
    setQDifficulty(q.difficulty);
    setQPoints(q.points);
    setQExamId(q.examId || '');
    setQIsActive(q.isActive !== false);
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !activeUnit) return;
    const options =
      qType === 'true_false'
        ? ['صحیح', 'غلط']
        : qType === 'fill_blank' || qType === 'short_answer' || qType === 'descriptive'
          ? []
          : qOptions.map((o) => o.trim()).filter(Boolean);
    const correct: (number | string)[] =
      qType === 'mcq' || qType === 'true_false'
        ? [qCorrectIndex]
        : qType === 'multi'
          ? qCorrectMulti
          : qType === 'matching'
            ? qCorrectText.split(/[،,]/).map((s) => s.trim()).filter(Boolean)
            : qCorrectText.split('|').map((s) => s.trim()).filter(Boolean);
    const acceptedAnswers = qAcceptedText
      .split(/[|\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingQuestionId) {
        await api.adminUpdateQuestion(activeSubject.id, activeUnit.id, editingQuestionId, {
          type: qType,
          text: qText.trim(),
          options,
          correct,
          acceptedAnswers,
          explanation: qExplanation.trim(),
          difficulty: qDifficulty,
          points: qPoints,
          examId: qExamId || null,
          isActive: qIsActive,
        });
        notify('ok', 'سؤال و پاسخنامه با موفقیت ویرایش شد (نتایج آزمون‌های قبلی تغییر نکرد).');
      } else {
        await api.adminAddQuestion(activeSubject.id, activeUnit.id, {
          type: qType,
          text: qText.trim(),
          options,
          correct,
          acceptedAnswers,
          explanation: qExplanation.trim(),
          difficulty: qDifficulty,
          points: qPoints,
          examId: qExamId || null,
          isActive: qIsActive,
        });
        notify('ok', 'سؤال جدید به بانک سؤال اضافه شد.');
      }
      resetQuestionForm();
      await loadOverview();
      onCurriculumChanged();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ثبت سؤال انجام نشد.');
    }
  };

  const handleAddExam = async (e: FormEvent) => {
    e.preventDefault();
    if (!exSubjectId) return;
    try {
      await api.adminAddExam({
        subjectId: exSubjectId,
        title: exTitle.trim(),
        mode: exMode,
        durationMinutes: exDuration,
        questionCount: exCount,
        difficulty: exDiff,
      });
      setExTitle('');
      notify('ok', 'آزمون جدید تعریف شد.');
      await loadOverview();
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : 'ایجاد آزمون انجام نشد.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const data = await api.adminBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pooyandegan-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      notify('ok', 'نسخه پشتیبان JSON دانلود شد.');
    } catch {
      notify('err', 'دانلود پشتیبان ناموفق بود.');
    }
  };

  const handleResetSeed = async () => {
    try {
      await api.adminResetSeed();
      setConfirmReset(false);
      notify('ok', 'محتوای درسی به حالت رسمی پیش‌فرض بازنشانی شد.');
      await loadOverview();
      onCurriculumChanged();
    } catch {
      notify('err', 'بازنشانی انجام نشد.');
    }
  };

  return (
    <div className="animate-gentle space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold text-[#172B4D]">مدیریت سامانه</h1>
          <p className="mt-1 text-xs text-[#718096]">مدیریت پایه‌ها، دسته‌بندی‌ها، دروس، تصاویر، سرفصل‌ها، آزمون‌ها و گزارش عملکرد</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4A5B75] tabular-nums">
          <span>{toFaDigits(subjects.length)} درس</span>
          <span>·</span>
          <span>{toFaDigits(stats.totalQuestions)} سؤال</span>
          <span>·</span>
          <span>{toFaDigits(stats.totalUsers)} هنرجو</span>
          <span>·</span>
          <span>{toFaDigits(stats.totalAttempts)} آزمون</span>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            message.type === 'ok'
              ? 'border-[#B9E8D6] bg-[#E9F8F2] text-[#166B4E]'
              : 'border-[#F3CFD2] bg-[#FDEEEF] text-[#C2414B]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Tabs */}
      <div className="subtle-scroll flex items-center gap-1 overflow-x-auto rounded-2xl border border-[#E6ECF3] bg-white p-1.5">
        {(
          [
            { id: 'subjects', label: 'دروس و تصاویر' },
            { id: 'categories', label: 'دسته‌بندی‌ها' },
            { id: 'units', label: 'پودمان‌ها و فصل‌ها' },
            { id: 'questions', label: 'بانک سؤالات' },
            { id: 'pdf-import', label: 'ورود PDF' },
            { id: 'exams', label: 'آزمون‌ها' },
            { id: 'students', label: 'هنرجویان و هویت' },
            { id: 'grades', label: 'پایه‌ها' },
            { id: 'reports', label: 'گزارش‌ها' },
            { id: 'backup', label: 'پشتیبان' },
          ] as { id: AdminTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === t.id ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75] hover:bg-[#EAF3FF]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <div className="h-32 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />}

      {/* SUBJECTS & IMAGES TAB */}
      {tab === 'subjects' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddSubject} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-4 lg:self-start">
            <h2 className="text-sm font-bold text-[#172B4D]">افزودن درس جدید</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">پایه</label>
                <select
                  value={newSubGrade}
                  onChange={(e) => setNewSubGrade(e.target.value)}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                >
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">دسته‌بندی</label>
                <select
                  value={newSubCat}
                  onChange={(e) => {
                    const cId = e.target.value;
                    setNewSubCat(cId);
                    const found = categories.find((c) => c.id === cId);
                    if (found) setNewSubStruct(found.defaultStructureType);
                  }}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">ساختار</label>
                <select
                  value={newSubStruct}
                  onChange={(e) => setNewSubStruct(e.target.value as StructureType)}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                >
                  <option value="module">پودمان‌محور</option>
                  <option value="chapter">فصل‌محور</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">
                  تعداد {newSubStruct === 'module' ? 'پودمان' : 'فصل'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={newSubUnitCount}
                  onChange={(e) => setNewSubUnitCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">نام درس</label>
              <input
                type="text"
                required
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                placeholder="مثلاً: برنامه‌نویسی وب"
                className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs outline-none focus:border-[#2878C8]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#4A5B75]">توضیح کوتاه</label>
              <textarea
                rows={2}
                value={newSubDesc}
                onChange={(e) => setNewSubDesc(e.target.value)}
                className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs outline-none focus:border-[#2878C8]"
              />
            </div>

            <div className="flex items-center gap-2">
              {SUBJECT_COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setNewSubColor(c.value)}
                  className={`h-6 w-6 rounded-full border-2 ${
                    newSubColor === c.value ? 'scale-110 border-[#172B4D]' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
            >
              <Plus className="h-4 w-4" />
              <span>ایجاد درس</span>
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            <div className="flex items-center gap-1.5 rounded-xl border border-[#E6ECF3] bg-white p-1.5">
              <button
                type="button"
                onClick={() => setSubjectGradeFilter('all')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  subjectGradeFilter === 'all' ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75]'
                }`}
              >
                همه پایه‌ها ({toFaDigits(subjects.length)})
              </button>
              {grades.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSubjectGradeFilter(g.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    subjectGradeFilter === g.id ? 'bg-[#2878C8] text-white' : 'text-[#4A5B75]'
                  }`}
                >
                  {g.title} ({toFaDigits(subjects.filter((s) => s.gradeId === g.id).length)})
                </button>
              ))}
            </div>

            {filteredSubjects.map((s) => (
              <div key={s.id} className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="w-full shrink-0 sm:w-32">
                    <div className="overflow-hidden rounded-xl border border-[#E6ECF3]">
                      <SubjectImage
                        src={s.imageUrl}
                        alt={s.title}
                        icon={s.icon}
                        accentColor={s.accentColor}
                        aspectClass="aspect-[16/10]"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1">
                      <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-1 text-[10px] font-semibold text-[#2878C8] hover:bg-[#EAF3FF]">
                        <ImagePlus className="h-3 w-3" />
                        <span>{uploadingImageFor === s.id ? '...' : 'تصویر'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => handleImageUpload(s.id, e)}
                        />
                      </label>
                      {s.imageUrl && (
                        <button
                          type="button"
                          title="حذف تصویر"
                          onClick={() => void handleDeleteImage(s.id)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {editingSubjectId === s.id ? (
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={editSubTitle}
                        onChange={(e) => setEditSubTitle(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD8E6] px-2.5 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={editSubDesc}
                        onChange={(e) => setEditSubDesc(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD8E6] px-2.5 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <select
                          value={editSubGrade}
                          onChange={(e) => setEditSubGrade(e.target.value)}
                          className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs"
                        >
                          {grades.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.title}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editSubCat}
                          onChange={(e) => setEditSubCat(e.target.value)}
                          className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editSubStruct}
                          onChange={(e) => setEditSubStruct(e.target.value as StructureType)}
                          className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs"
                        >
                          <option value="module">پودمان‌محور</option>
                          <option value="chapter">فصل‌محور</option>
                        </select>
                        <input
                          type="number"
                          min={3}
                          value={editSubDuration}
                          onChange={(e) => setEditSubDuration(Number(e.target.value))}
                          className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs tabular-nums"
                          title="زمان پیش‌فرض (دقیقه)"
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleSaveSubject(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2878C8] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Save className="h-3.5 w-3.5" /> ذخیره
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSubjectId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF3] px-3 py-1.5 text-xs text-[#4A5B75]"
                        >
                          <X className="h-3.5 w-3.5" /> انصراف
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#172B4D]">{s.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#718096] tabular-nums">
                          پایه {toFaDigits(s.gradeId)} · {categoryTitle(s.category)} · {STRUCTURE_LABELS[s.structureType]} (
                          {toFaDigits(s.units.length)}) · {toFaDigits(s.units.reduce((x, u) => x + u.questions.length, 0))} سؤال
                        </p>
                        {!s.isPublished && (
                          <span className="mt-1 inline-block rounded bg-[#FDEEEF] px-2 py-0.5 text-[10px] font-semibold text-[#C2414B]">
                            مخفی از هنرجو
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          title="ویرایش درس"
                          onClick={() => startEditSubject(s)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF] hover:text-[#2878C8]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title={s.isPublished ? 'مخفی کردن' : 'انتشار'}
                          onClick={async () => {
                            await api.adminUpdateSubject(s.id, { isPublished: !s.isPublished });
                            await loadOverview();
                            onCurriculumChanged();
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF]"
                        >
                          {s.isPublished ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          title="حذف درس"
                          onClick={async () => {
                            await api.adminDeleteSubject(s.id);
                            await loadOverview();
                            onCurriculumChanged();
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CATEGORIES TAB */}
      {tab === 'categories' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddCategory} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-5 lg:self-start">
            <h2 className="text-sm font-bold text-[#172B4D]">افزودن دسته‌بندی جدید</h2>
            <input
              type="text"
              required
              value={newCatTitle}
              onChange={(e) => setNewCatTitle(e.target.value)}
              placeholder="عنوان دسته‌بندی (مثلاً: دروس کارگاهی)"
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="ltr"
              value={newCatSlug}
              onChange={(e) => setNewCatSlug(e.target.value)}
              placeholder="شناسه انگلیسی (اختیاری)"
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-left text-xs"
            />
            <select
              value={newCatStruct}
              onChange={(e) => setNewCatStruct(e.target.value as StructureType)}
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            >
              <option value="module">ساختار پیش‌فرض: پودمان‌محور</option>
              <option value="chapter">ساختار پیش‌فرض: فصل‌محور</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
            >
              ایجاد دسته‌بندی
            </button>
          </form>

          <div className="space-y-2.5 lg:col-span-7">
            {categories.map((c) => {
              const count = subjects.filter((s) => s.category === c.id).length;
              return (
                <div key={c.id} className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  {editingCatId === c.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editCatTitle}
                        onChange={(e) => setEditCatTitle(e.target.value)}
                        className="flex-1 rounded-lg border border-[#CBD8E6] px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={editCatStruct}
                        onChange={(e) => setEditCatStruct(e.target.value as StructureType)}
                        className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs"
                      >
                        <option value="module">پودمان‌محور</option>
                        <option value="chapter">فصل‌محور</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleSaveCategory(c.id)}
                        className="rounded-lg bg-[#2878C8] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        ذخیره
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        className="rounded-lg border border-[#E6ECF3] px-3 py-1.5 text-xs"
                      >
                        لغو
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#172B4D]">{c.title}</p>
                        <p className="text-[11px] text-[#718096] tabular-nums">
                          {STRUCTURE_LABELS[c.defaultStructureType]} · {toFaDigits(count)} درس متصل
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(c.id);
                            setEditCatTitle(c.title);
                            setEditCatStruct(c.defaultStructureType);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(c.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* UNITS TAB */}
      {tab === 'units' && (
        <div className="space-y-4">
          <select
            value={selectedSubjectId}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value);
              const s = subjects.find((x) => x.id === e.target.value);
              setSelectedUnitId(s?.units[0]?.id ?? '');
            }}
            className="w-full max-w-md rounded-xl border border-[#E6ECF3] bg-white px-3.5 py-2.5 text-sm font-medium text-[#172B4D]"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                پایه {toFaDigits(s.gradeId)} — {s.title} ({categoryTitle(s.category)})
              </option>
            ))}
          </select>

          {activeSubject && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleAddUnit} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-5 lg:self-start">
                <h2 className="text-sm font-bold text-[#172B4D]">
                  افزودن {activeSubject.structureType === 'module' ? 'پودمان' : 'فصل'} به «{activeSubject.title}»
                </h2>
                <input
                  type="text"
                  required
                  value={newUnitTitle}
                  onChange={(e) => setNewUnitTitle(e.target.value)}
                  placeholder="عنوان بخش"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={newUnitDesc}
                  onChange={(e) => setNewUnitDesc(e.target.value)}
                  placeholder="توضیح کوتاه"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                />
                <select
                  value={newUnitDiff}
                  onChange={(e) => setNewUnitDiff(e.target.value as Difficulty)}
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                >
                  <option value="easy">آسان</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">دشوار</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
                >
                  افزودن بخش
                </button>
              </form>

              <div className="space-y-2.5 lg:col-span-7">
                {activeSubject.units.map((u, idx) => (
                  <div key={u.id} className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                    {editingUnitId === u.id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editUnitTitle}
                          onChange={(e) => setEditUnitTitle(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD8E6] px-2.5 py-1.5 text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={editUnitDesc}
                          onChange={(e) => setEditUnitDesc(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD8E6] px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={editUnitDiff}
                            onChange={(e) => setEditUnitDiff(e.target.value as Difficulty)}
                            className="rounded-lg border border-[#CBD8E6] px-2 py-1.5 text-xs"
                          >
                            <option value="easy">آسان</option>
                            <option value="medium">متوسط</option>
                            <option value="hard">دشوار</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleSaveUnit(u.id)}
                            className="rounded-lg bg-[#2878C8] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            ذخیره
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUnitId(null)}
                            className="rounded-lg border border-[#E6ECF3] px-3 py-1.5 text-xs"
                          >
                            لغو
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#172B4D]">
                            {toFaDigits(u.number)}. {u.title}
                          </p>
                          <p className="text-[11px] text-[#718096] tabular-nums">
                            {DIFFICULTY_LABELS[u.difficulty]} · {toFaDigits(u.questions.length)} سؤال
                            {!u.isPublished ? ' · غیرفعال' : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveUnit(idx, -1)}
                            title="انتقال به بالا"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeSubject.units.length - 1}
                            onClick={() => void handleMoveUnit(idx, 1)}
                            title="انتقال به پایین"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUnitId(u.id);
                              setEditUnitTitle(u.title);
                              setEditUnitDesc(u.description);
                              setEditUnitDiff(u.difficulty);
                            }}
                            title="ویرایش"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminUpdateUnit(activeSubject.id, u.id, { isPublished: !u.isPublished });
                              await loadOverview();
                              onCurriculumChanged();
                            }}
                            title={u.isPublished ? 'غیرفعال کردن' : 'فعال کردن'}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75]"
                          >
                            {u.isPublished ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminDeleteUnit(activeSubject.id, u.id);
                              await loadOverview();
                              onCurriculumChanged();
                            }}
                            title="حذف"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QUESTIONS TAB */}
      {tab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                const s = subjects.find((x) => x.id === e.target.value);
                setSelectedUnitId(s?.units[0]?.id ?? '');
              }}
              className="rounded-xl border border-[#E6ECF3] bg-white px-3.5 py-2 text-xs font-medium"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  پایه {toFaDigits(s.gradeId)} — {s.title}
                </option>
              ))}
            </select>
            {activeSubject && (
              <select
                value={activeUnit?.id ?? ''}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="rounded-xl border border-[#E6ECF3] bg-white px-3.5 py-2 text-xs font-medium"
              >
                {activeSubject.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title} ({toFaDigits(u.questions.length)} سؤال)
                  </option>
                ))}
              </select>
            )}
          </div>

          {activeSubject && activeUnit && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleAddQuestion} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-5 lg:self-start">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#172B4D]">
                    {editingQuestionId ? 'ویرایش سؤال و پاسخنامه' : 'افزودن سؤال جدید'}
                  </h2>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={resetQuestionForm}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      انصراف
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionEntity['type'])}
                    className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs"
                  >
                    {(Object.keys(QUESTION_TYPE_LABELS) as QuestionEntity['type'][]).map((qt) => (
                      <option key={qt} value={qt}>
                        {QUESTION_TYPE_LABELS[qt]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={qDifficulty}
                    onChange={(e) => setQDifficulty(e.target.value as Difficulty)}
                    className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs"
                  >
                    <option value="easy">آسان</option>
                    <option value="medium">متوسط</option>
                    <option value="hard">دشوار</option>
                  </select>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={20}
                    value={qPoints}
                    onChange={(e) => setQPoints(Number(e.target.value))}
                    className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs tabular-nums"
                  />
                </div>
                <textarea
                  required
                  dir="auto"
                  rows={3}
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="متن سؤال..."
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                />
                {(qType === 'mcq' || qType === 'multi' || qType === 'matching') && (
                  <div className="space-y-2">
                    {qOptions.map((opt, i) => (
                      <div key={i} className="flex items-center gap-2">
                        {qType === 'mcq' && (
                          <input
                            type="radio"
                            name="correct-opt"
                            checked={qCorrectIndex === i}
                            onChange={() => setQCorrectIndex(i)}
                          />
                        )}
                        {qType === 'multi' && (
                          <input
                            type="checkbox"
                            checked={qCorrectMulti.includes(i)}
                            onChange={(e) => {
                              setQCorrectMulti((prev) =>
                                e.target.checked ? [...prev, i] : prev.filter((x) => x !== i),
                              );
                            }}
                          />
                        )}
                        <input
                          type="text"
                          dir="auto"
                          value={opt}
                          onChange={(e) => {
                            const next = [...qOptions];
                            next[i] = e.target.value;
                            setQOptions(next);
                          }}
                          placeholder={`گزینه ${toFaDigits(i + 1)}`}
                          className="flex-1 rounded-lg border border-[#E6ECF3] bg-[#F6F9FD] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
                {qType === 'true_false' && (
                  <div className="flex gap-4 text-xs">
                    <label className="flex items-center gap-1.5">
                      <input type="radio" checked={qCorrectIndex === 0} onChange={() => setQCorrectIndex(0)} /> صحیح
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="radio" checked={qCorrectIndex === 1} onChange={() => setQCorrectIndex(1)} /> غلط
                    </label>
                  </div>
                )}
                {(qType === 'fill_blank' || qType === 'short_answer' || qType === 'descriptive' || qType === 'matching') && (
                  <input
                    type="text"
                    dir="auto"
                    required
                    value={qCorrectText}
                    onChange={(e) => setQCorrectText(e.target.value)}
                    placeholder={
                      qType === 'matching'
                        ? 'پاسخ‌های متناظر با کاما (،)'
                        : 'پاسخ صحیح مورد انتظار (چند پاسخ با |)...'
                    }
                    className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                  />
                )}
                {(qType === 'descriptive' || qType === 'short_answer' || qType === 'fill_blank') && (
                  <input
                    type="text"
                    dir="auto"
                    value={qAcceptedText}
                    onChange={(e) => setQAcceptedText(e.target.value)}
                    placeholder="پاسخ‌های معادل قابل قبول (اختیاری، جداشده با |)"
                    className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={qExamId}
                    onChange={(e) => setQExamId(e.target.value)}
                    className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2.5 py-2 text-xs"
                  >
                    <option value="">بدون اتصال به آزمون خاص</option>
                    {exams
                      .filter((ex) => ex.subjectId === activeSubject.id)
                      .map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title}
                        </option>
                      ))}
                  </select>
                  <label className="flex items-center gap-2 rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={qIsActive}
                      onChange={(e) => setQIsActive(e.target.checked)}
                    />
                    سؤال فعال باشد
                  </label>
                </div>
                <textarea
                  rows={2}
                  dir="auto"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="توضیح تشریحی (اختیاری)"
                  className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
                >
                  {editingQuestionId ? 'ذخیره تغییرات سؤال' : 'افزودن سؤال'}
                </button>
              </form>

              <div className="space-y-2.5 lg:col-span-7">
                {activeUnit.questions.length === 0 ? (
                  <p className="rounded-2xl border border-[#E6ECF3] bg-white p-8 text-center text-xs text-[#718096]">
                    هنوز سؤالی در این بخش ثبت نشده است.
                  </p>
                ) : (
                  activeUnit.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className={`flex items-start justify-between gap-3 rounded-2xl border bg-white p-4 ${
                        q.isActive === false ? 'border-amber-200 bg-amber-50/30 opacity-75' : 'border-[#E6ECF3]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-[#718096]">
                          {toFaDigits(idx + 1)} · {QUESTION_TYPE_LABELS[q.type]} · {DIFFICULTY_LABELS[q.difficulty]} ·{' '}
                          {toFaDigits(q.points)} نمره
                          {q.isActive === false ? ' · غیرفعال' : ''}
                          {q.revision && q.revision > 1 ? ` · ویرایش ${toFaDigits(q.revision)}` : ''}
                        </p>
                        <p className="mt-1 text-xs font-semibold leading-6 text-[#172B4D]">{q.text}</p>
                        {q.acceptedAnswers && q.acceptedAnswers.length > 0 && (
                          <p className="mt-1 text-[10px] text-emerald-700">
                            پاسخ‌های معادل: {q.acceptedAnswers.join(' | ')}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEditQuestion(q)}
                          title="ویرایش سؤال و پاسخنامه"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75] hover:bg-[#EAF3FF] hover:text-[#2878C8]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminUpdateQuestion(activeSubject.id, activeUnit.id, q.id, {
                              isActive: q.isActive === false,
                            });
                            await loadOverview();
                            onCurriculumChanged();
                          }}
                          title={q.isActive === false ? 'فعال کردن سؤال' : 'غیرفعال کردن سؤال'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75]"
                        >
                          {q.isActive === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminDeleteQuestion(activeSubject.id, activeUnit.id, q.id);
                            await loadOverview();
                            onCurriculumChanged();
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PDF IMPORT TAB */}
      {tab === 'pdf-import' && (
        <AdminPdfImportPanel
          grades={grades}
          subjects={subjects}
          onCommitted={async () => {
            await loadOverview();
            onCurriculumChanged();
          }}
        />
      )}

      {/* STUDENTS & IDENTITY TAB */}
      {tab === 'students' && (
        <AdminStudentsPanel
          students={report?.students ?? []}
          grades={grades}
          onRefresh={async () => {
            await loadReports();
            await loadOverview();
          }}
        />
      )}

      {/* EXAMS TAB */}
      {tab === 'exams' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddExam} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-5 lg:self-start">
            <h2 className="text-sm font-bold text-[#172B4D]">تعریف آزمون جدید</h2>
            <select
              value={exSubjectId}
              onChange={(e) => setExSubjectId(e.target.value)}
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  پایه {toFaDigits(s.gradeId)} — {s.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={exTitle}
              onChange={(e) => setExTitle(e.target.value)}
              placeholder="عنوان آزمون..."
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={exMode}
                onChange={(e) => setExMode(e.target.value as ExamMode)}
                className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs"
              >
                <option value="simulator">شبیه‌ساز</option>
                <option value="practice">تمرینی</option>
                <option value="adaptive">تطبیقی</option>
              </select>
              <input
                type="number"
                min={3}
                value={exDuration}
                onChange={(e) => setExDuration(Number(e.target.value))}
                className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs tabular-nums"
                placeholder="دقیقه"
              />
              <input
                type="number"
                min={1}
                max={30}
                value={exCount}
                onChange={(e) => setExCount(Number(e.target.value))}
                className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-2 py-2 text-xs tabular-nums"
                placeholder="تعداد"
              />
            </div>
            <select
              value={exDiff}
              onChange={(e) => setExDiff(e.target.value as Difficulty | 'mixed')}
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            >
              <option value="mixed">ترکیبی</option>
              <option value="easy">آسان</option>
              <option value="medium">متوسط</option>
              <option value="hard">دشوار</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
            >
              ایجاد آزمون
            </button>
          </form>

          <div className="space-y-2.5 lg:col-span-7">
            {exams.length === 0 ? (
              <p className="rounded-2xl border border-[#E6ECF3] bg-white p-8 text-center text-xs text-[#718096]">
                آزمون سفارشی تعریف نشده است.
              </p>
            ) : (
              exams.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  <div>
                    <p className="text-sm font-bold text-[#172B4D]">{ex.title}</p>
                    <p className="text-[11px] text-[#718096] tabular-nums">
                      {MODE_LABELS[ex.mode]} · {toFaDigits(ex.questionCount)} سؤال · {toFaDigits(ex.durationMinutes)} دقیقه
                      {!ex.isPublished ? ' · غیرفعال' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminUpdateExam(ex.id, { isPublished: !ex.isPublished });
                        await loadOverview();
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75]"
                    >
                      {ex.isPublished ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminDeleteExam(ex.id);
                        await loadOverview();
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#9AA9BD] hover:bg-[#FDEEEF] hover:text-[#E45B64]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* GRADES TAB */}
      {tab === 'grades' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddGrade} className="space-y-3 rounded-2xl border border-[#E6ECF3] bg-white p-5 lg:col-span-5 lg:self-start">
            <h2 className="text-sm font-bold text-[#172B4D]">افزودن پایه تحصیلی جدید</h2>
            <input
              type="text"
              required
              value={newGradeTitle}
              onChange={(e) => setNewGradeTitle(e.target.value)}
              placeholder="مثلاً: پایه دوازدهم"
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newGradeDesc}
              onChange={(e) => setNewGradeDesc(e.target.value)}
              placeholder="توضیح کوتاه"
              className="w-full rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2878C8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
            >
              افزودن پایه
            </button>
          </form>

          <div className="space-y-2.5 lg:col-span-7">
            {grades.map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6ECF3] bg-white p-4">
                <div>
                  <p className="text-sm font-bold text-[#172B4D]">{g.title}</p>
                  <p className="mt-0.5 text-xs text-[#718096]">{g.description || '—'}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.adminUpdateGrade(g.id, { isPublished: !g.isPublished });
                    await loadOverview();
                    onCurriculumChanged();
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6ECF3] text-[#4A5B75]"
                  title={g.isPublished ? 'مخفی کردن' : 'انتشار'}
                >
                  {g.isPublished ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <div className="space-y-5">
          {!report ? (
            <div className="h-32 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  <p className="text-xs text-[#718096]">هنرجویان عضو</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#172B4D] tabular-nums">
                    {toFaDigits(report.totalRegisteredStudents)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  <p className="text-xs text-[#718096]">کل آزمون‌های ثبت‌شده</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#172B4D] tabular-nums">
                    {toFaDigits(report.totalSubmittedAttempts)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  <p className="text-xs text-[#718096]">میانگین کل</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#2878C8] tabular-nums">
                    {toFaDigits(report.averageScorePercent)}٪
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6ECF3] bg-white p-4">
                  <p className="text-xs text-[#718096]">نرخ قبولی</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#20A477] tabular-nums">
                    {toFaDigits(report.overallPassRate)}٪
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6ECF3] bg-white p-5">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#172B4D]">
                  <BarChart3 className="h-4 w-4 text-[#2878C8]" />
                  <span>عملکرد هنرجویان</span>
                </h2>
                {report.students.length === 0 ? (
                  <p className="mt-4 text-xs text-[#718096]">هنوز گزارشی ثبت نشده است.</p>
                ) : (
                  <div className="subtle-scroll mt-3 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-right text-xs">
                      <thead>
                        <tr className="border-b border-[#E6ECF3] text-[#718096]">
                          <th className="py-2">نام</th>
                          <th className="py-2">پایه</th>
                          <th className="py-2">آزمون‌ها</th>
                          <th className="py-2">پاسخ‌ها</th>
                          <th className="py-2">میانگین</th>
                          <th className="py-2">آخرین فعالیت</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.students.map((st) => (
                          <tr key={st.id} className="border-b border-[#E6ECF3] last:border-b-0">
                            <td className="py-2.5 font-semibold text-[#172B4D]">
                              {st.displayName} {st.isGuest ? '(مهمان)' : ''}
                            </td>
                            <td className="py-2.5 text-[#718096]">{st.gradeId ? `پایه ${toFaDigits(st.gradeId)}` : '—'}</td>
                            <td className="py-2.5 tabular-nums">{toFaDigits(st.attemptsCount)}</td>
                            <td className="py-2.5 tabular-nums">{toFaDigits(st.answeredCount)}</td>
                            <td className="py-2.5 font-bold text-[#2878C8] tabular-nums">{toFaDigits(st.averagePercent)}٪</td>
                            <td className="py-2.5 text-[#718096]">{st.lastActiveAt ? formatPersianDate(st.lastActiveAt) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* BACKUP TAB */}
      {tab === 'backup' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E6ECF3] bg-white p-6">
            <h2 className="text-base font-bold text-[#172B4D]">دریافت نسخه پشتیبان</h2>
            <p className="mt-1.5 text-xs leading-6 text-[#718096]">
              تمامی پایه‌ها، دسته‌بندی‌ها، دروس، تصاویر، سرفصل‌ها، بانک سؤالات، هویت هنرجویان، تاریخچه آزمون‌ها، صف مرور هوشمند، گزارش فایل‌های PDF و رویدادهای مدیریتی را در قالب فایل کامل JSON دریافت کنید.
            </p>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#2878C8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E63A8]"
            >
              <Download className="h-4 w-4" />
              <span>دانلود پشتیبان JSON</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#F3CFD2] bg-[#FDEEEF]/50 p-6">
            <h2 className="text-base font-bold text-[#9E2B34]">بازنشانی محتوای پیش‌فرض</h2>
            <p className="mt-1.5 text-xs leading-6 text-[#718096]">
              بانک دروس و سؤالات را به فهرست رسمی پایه دهم و یازدهم هنرستان پویندگان برمی‌گرداند.
            </p>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#E45B64] bg-white px-4 py-2.5 text-xs font-semibold text-[#C2414B]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>بازنشانی به محتوای رسمی</span>
              </button>
            ) : (
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetSeed}
                  className="rounded-xl bg-[#E45B64] px-4 py-2 text-xs font-semibold text-white"
                >
                  تأیید بازنشانی
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl border border-[#CBD8E6] bg-white px-4 py-2 text-xs font-medium text-[#172B4D]"
                >
                  انصراف
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
