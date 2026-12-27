import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AnalyticsOverview,
  AppRoute,
  ExamAttemptRecord,
  ExamMode,
  ExamScope,
  LessonSection,
  SubjectCategoryEntity,
  SubjectSummaryDTO,
  UserPublicProfile,
  WrongAnswerRecord,
} from './types/arena';
import { api, ApiError, type AttemptClientDTO, type GradeSummaryDTO, type SiblingSubjectDTO } from './lib/api';
import { AppShell, type BreadcrumbItem } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { GradeWelcome } from './components/GradeWelcome';
import { DashboardView } from './components/DashboardView';
import { SubjectsView } from './components/SubjectsView';
import { StudentIdentityModal } from './components/StudentIdentityModal';

function isDirectAdminUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/admin' || window.location.hash === '#/admin';
}

// Lazy-loaded secondary views for faster initial load
const SubjectDetailView = lazy(() =>
  import('./components/SubjectDetailView').then((m) => ({ default: m.SubjectDetailView })),
);
const ExamRunner = lazy(() => import('./components/ExamRunner').then((m) => ({ default: m.ExamRunner })));
const ExamResultView = lazy(() =>
  import('./components/ExamResultView').then((m) => ({ default: m.ExamResultView })),
);
const MyExamsView = lazy(() => import('./components/MyExamsView').then((m) => ({ default: m.MyExamsView })));
const MistakesView = lazy(() => import('./components/MistakesView').then((m) => ({ default: m.MistakesView })));
const AnalyticsView = lazy(() => import('./components/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const AdminView = lazy(() => import('./components/AdminView').then((m) => ({ default: m.AdminView })));
const LessonReader = lazy(() => import('./components/LessonReader').then((m) => ({ default: m.LessonReader })));

const GRADE_STORAGE_KEY = 'pooyandegan_grade_id';

function readStoredGrade(): string | null {
  try {
    return window.localStorage.getItem(GRADE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredGrade(gradeId: string | null) {
  try {
    if (gradeId) window.localStorage.setItem(GRADE_STORAGE_KEY, gradeId);
    else window.localStorage.removeItem(GRADE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function ViewFallback() {
  return (
    <div className="space-y-4 py-4">
      <div className="h-24 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
      <div className="h-56 animate-pulse rounded-2xl border border-[#E6ECF3] bg-white" />
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('welcome');
  const [user, setUser] = useState<UserPublicProfile | null>(null);
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [envAdminEnabled, setEnvAdminEnabled] = useState(false);
  const [grades, setGrades] = useState<GradeSummaryDTO[]>([]);
  const [categories, setCategories] = useState<SubjectCategoryEntity[]>([]);
  const [activeGradeId, setActiveGradeId] = useState<string | null>(null);
  const [loadingBoot, setLoadingBoot] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Domain states
  const [subjects, setSubjects] = useState<SubjectSummaryDTO[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<SubjectSummaryDTO | null>(null);
  const [siblings, setSiblings] = useState<SiblingSubjectDTO[]>([]);

  const [activeAttempt, setActiveAttempt] = useState<AttemptClientDTO | null>(null);
  const [resultAttempt, setResultAttempt] = useState<ExamAttemptRecord | null>(null);

  const [myAttempts, setMyAttempts] = useState<ExamAttemptRecord[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);
  const [mistakes, setMistakes] = useState<WrongAnswerRecord[]>([]);
  const [loadingMistakes, setLoadingMistakes] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [identityPromptGradeId, setIdentityPromptGradeId] = useState<string | null>(null);
  const [resumableAttempt, setResumableAttempt] = useState<AttemptClientDTO | null>(null);
  const [lessonModal, setLessonModal] = useState<{
    subjectId: string;
    unitId: string;
    subjectTitle: string;
    lesson: LessonSection;
  } | null>(null);

  const activeGrade = useMemo(
    () => grades.find((g) => g.id === activeGradeId) ?? grades[0] ?? null,
    [grades, activeGradeId],
  );

  // Boot: hydrate session, grades, categories & persistent grade selection + hidden /admin route
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [meRes, idRes, gradesRes, catsRes, activeRes] = await Promise.all([
          api.me(),
          api.studentIdentityGet().catch(() => ({ registered: false, user: null, deviceBound: false })),
          api.grades(),
          api.categories(),
          api.activeExam().catch(() => ({ attempt: null })),
        ]);
        if (!alive) return;
        const resolvedUser = idRes.user ?? meRes.user;
        setUser(resolvedUser);
        setAdminSetupRequired(meRes.adminSetupRequired);
        setEnvAdminEnabled(meRes.envAdminEnabled);
        setGrades(gradesRes.grades);
        setCategories(catsRes.categories);
        if (activeRes.attempt && activeRes.attempt.status === 'in_progress') {
          setResumableAttempt(activeRes.attempt);
        }

        if (isDirectAdminUrl()) {
          setRoute('admin');
          return;
        }

        const validIds = new Set(gradesRes.grades.map((g) => g.id));
        const params = new URLSearchParams(window.location.search);
        const autoStart = params.get('autostart') === '1';
        const storedGrade = readStoredGrade();
        const serverGrade =
          resolvedUser?.gradeId && validIds.has(resolvedUser.gradeId) ? resolvedUser.gradeId : null;
        const resolvedGrade =
          serverGrade ?? (storedGrade && validIds.has(storedGrade) ? storedGrade : null);

        if (resolvedGrade) {
          setActiveGradeId(resolvedGrade);
          writeStoredGrade(resolvedGrade);
          setRoute('dashboard');
          if (!resolvedUser || resolvedUser.isGuest) {
            setIdentityPromptGradeId(resolvedGrade);
          }
        } else if (autoStart && gradesRes.grades.length > 0) {
          setActiveGradeId(gradesRes.grades[0].id);
          writeStoredGrade(gradesRes.grades[0].id);
          setRoute('dashboard');
        }
      } catch (err) {
        if (alive) {
          setGlobalError(err instanceof ApiError ? err.message : 'اتصال به سامانه برقرار نشد.');
        }
      } finally {
        if (alive) setLoadingBoot(false);
      }
    })();

    const onUrlChange = () => {
      if (isDirectAdminUrl()) {
        setRoute('admin');
      }
    };
    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);
    return () => {
      alive = false;
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
    };
  }, []);

  const refreshCurriculumMeta = useCallback(async () => {
    try {
      const [gradesRes, catsRes] = await Promise.all([api.grades(), api.categories()]);
      setGrades(gradesRes.grades);
      setCategories(catsRes.categories);
    } catch {
      // ignore
    }
  }, []);

  const refreshDashboardData = useCallback(async (gradeId: string | null) => {
    if (!gradeId) return;
    setLoadingSubjects(true);
    setLoadingAnalytics(true);
    setLoadingMistakes(true);
    try {
      const [subRes, anRes, misRes] = await Promise.all([
        api.subjects({ gradeId }),
        api.analytics(gradeId),
        api.mistakes({ gradeId }),
      ]);
      setSubjects(subRes.subjects);
      setAnalytics(anRes.analytics);
      setMistakes(misRes.mistakes);
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'بارگذاری اطلاعات انجام نشد.');
    } finally {
      setLoadingSubjects(false);
      setLoadingAnalytics(false);
      setLoadingMistakes(false);
    }
  }, []);

  useEffect(() => {
    if (activeGradeId && route !== 'welcome' && route !== 'exam') {
      void refreshDashboardData(activeGradeId);
    }
  }, [activeGradeId, route, refreshDashboardData]);

  const loadMyExams = useCallback(async () => {
    setLoadingAttempts(true);
    try {
      const res = await api.myExams(activeGradeId);
      setMyAttempts(res.attempts);
    } finally {
      setLoadingAttempts(false);
    }
  }, [activeGradeId]);

  useEffect(() => {
    if (route === 'my-exams') void loadMyExams();
  }, [route, loadMyExams]);

  const handleSelectGrade = async (gradeId: string) => {
    setActiveGradeId(gradeId);
    writeStoredGrade(gradeId);
    setSelectedSubject(null);
    setGlobalError(null);
    if (!user || user.isGuest) {
      setIdentityPromptGradeId(gradeId);
    }
    setRoute('dashboard');
    try {
      const res = await api.setGrade(gradeId);
      setUser(res.user);
    } catch {
      // Non-blocking for guests
    }
  };

  const handleOpenSubject = async (subjectId: string) => {
    setGlobalError(null);
    try {
      const res = await api.subjectDetail(subjectId);
      setSelectedSubject(res.subject);
      setSiblings(res.siblings);
      setRoute('subject');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'بارگذاری درس انجام نشد.');
    }
  };

  const handleOpenRecentAttempt = async (attemptId: string) => {
    setGlobalError(null);
    try {
      const res = await api.getExam(attemptId);
      setResultAttempt(res.attempt);
      setRoute('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'مشاهده کارنامه انجام نشد.');
    }
  };

  const handleStartExam = async (params: {
    subjectId?: string;
    unitId?: string | null;
    examId?: string | null;
    mode: ExamMode;
    scope: ExamScope;
    durationMinutes?: number;
  }) => {
    setGlobalError(null);
    setResumableAttempt(null);
    try {
      const res = await api.startExam(params);
      setActiveAttempt(res.attempt);
      setRoute('exam');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'شروع آزمون انجام نشد.');
    }
  };

  const handleExamSubmitted = (attempt: AttemptClientDTO, updatedUser: UserPublicProfile) => {
    setUser(updatedUser);
    setActiveAttempt(null);
    setResultAttempt(attempt);
    setRoute('result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLesson = async (subjectId: string, unitId: string) => {
    try {
      const res = await api.lesson(subjectId, unitId);
      setLessonModal({
        subjectId,
        unitId,
        subjectTitle: `${res.subjectTitle} · ${res.unitTitle}`,
        lesson: res.lesson,
      });
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'درس‌نامه یافت نشد.');
    }
  };

  const handleDismissMistake = async (questionId: string) => {
    try {
      await api.dismissMistake(questionId);
      setMistakes((prev) => prev.filter((m) => m.questionId !== questionId));
    } catch {
      // ignore
    }
  };

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const base: BreadcrumbItem = {
      label: activeGrade?.title ?? 'پویندگان',
      onClick: () => setRoute('dashboard'),
    };
    switch (route) {
      case 'dashboard':
        return [base, { label: 'داشبورد' }];
      case 'subjects':
        return [base, { label: 'دروس' }];
      case 'subject':
        return [
          base,
          { label: 'دروس', onClick: () => setRoute('subjects') },
          ...(selectedSubject
            ? [
                { label: selectedSubject.categoryTitle },
                { label: selectedSubject.title },
              ]
            : []),
        ];
      case 'result':
        return [base, { label: 'کارنامه آزمون' }];
      case 'my-exams':
        return [base, { label: 'آزمون‌های من' }];
      case 'mistakes':
        return [base, { label: 'مرور هوشمند' }];
      case 'analytics':
        return [base, { label: 'عملکرد من' }];
      case 'admin':
        return [{ label: 'مدیریت سامانه' }];
      default:
        return [base];
    }
  }, [route, activeGrade, selectedSubject]);

  const handleNavigate = (next: AppRoute) => {
    setGlobalError(null);
    if (!activeGradeId && next !== 'admin' && next !== 'welcome') {
      if (grades.length > 0) {
        setActiveGradeId(grades[0].id);
        writeStoredGrade(grades[0].id);
      }
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (route === 'welcome') {
    return (
      <GradeWelcome
        grades={grades}
        loading={loadingBoot}
        onSelectGrade={handleSelectGrade}
      />
    );
  }

  if (route === 'exam' && activeAttempt) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F6F9FD] p-8"><ViewFallback /></div>}>
        <ExamRunner
          initialAttempt={activeAttempt}
          onSubmitted={handleExamSubmitted}
          onExit={() => {
            setActiveAttempt(null);
            setRoute(selectedSubject ? 'subject' : 'dashboard');
          }}
        />
      </Suspense>
    );
  }

  return (
    <AppShell
      route={route}
      grades={grades}
      activeGradeId={activeGradeId}
      user={user}
      mistakesCount={mistakes.length}
      breadcrumbs={breadcrumbs}
      onNavigate={handleNavigate}
      onSelectGrade={handleSelectGrade}
      onOpenAuth={() => setAuthModalOpen(true)}
    >
      {resumableAttempt && route !== 'admin' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2878C8]/25 bg-[#EAF3FF] px-4 py-3 text-xs text-[#172B4D]">
          <span>
            یک آزمون ناتمام دارید: <strong>{resumableAttempt.title}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveAttempt(resumableAttempt);
                setResumableAttempt(null);
                setRoute('exam');
              }}
              className="rounded-xl bg-[#2878C8] px-3.5 py-1.5 font-bold text-white hover:bg-[#1f62a5]"
            >
              ادامه آزمون
            </button>
            <button
              type="button"
              onClick={() => setResumableAttempt(null)}
              className="rounded-xl border border-[#2878C8]/20 bg-white px-2.5 py-1.5 text-slate-600"
            >
              بعداً
            </button>
          </div>
        </div>
      )}

      {globalError && (
        <div
          className="mb-5 flex items-center justify-between rounded-xl border border-[#F3CFD2] bg-[#FDEEEF] px-4 py-3 text-xs font-medium text-[#C2414B]"
          role="alert"
        >
          <span>{globalError}</span>
          <button type="button" onClick={() => setGlobalError(null)} className="text-[11px] font-bold underline">
            بستن
          </button>
        </div>
      )}

      {route === 'dashboard' && (
        <DashboardView
          user={user}
          gradeTitle={activeGrade?.title ?? 'پایه تحصیلی'}
          categories={categories}
          subjects={subjects}
          analytics={analytics}
          loading={loadingSubjects}
          onOpenSubject={handleOpenSubject}
          onQuickExam={handleStartExam}
          onOpenSubjects={() => handleNavigate('subjects')}
          onOpenMistakes={() => handleNavigate('mistakes')}
          onOpenMyExams={() => handleNavigate('my-exams')}
          onOpenRecentAttempt={handleOpenRecentAttempt}
        />
      )}

      {route === 'subjects' && (
        <SubjectsView
          gradeTitle={activeGrade?.title ?? 'پایه تحصیلی'}
          categories={categories}
          subjects={subjects}
          loading={loadingSubjects}
          onOpenSubject={handleOpenSubject}
        />
      )}

      <Suspense fallback={<ViewFallback />}>
        {route === 'subject' && selectedSubject && (
          <SubjectDetailView
            subject={selectedSubject}
            siblings={siblings}
            onBack={() => handleNavigate('subjects')}
            onSwitchSubject={handleOpenSubject}
            onStartExam={handleStartExam}
            onOpenLesson={handleOpenLesson}
          />
        )}

        {route === 'result' && resultAttempt && (
          <ExamResultView
            attempt={resultAttempt}
            onBackToSubject={() => {
              if (resultAttempt.subjectId && resultAttempt.subjectId !== 'mistakes-bank') {
                void handleOpenSubject(resultAttempt.subjectId);
              } else {
                handleNavigate('subjects');
              }
            }}
            onRetake={() => {
              void handleStartExam({
                subjectId: resultAttempt.subjectId === 'mistakes-bank' ? undefined : resultAttempt.subjectId,
                unitId: resultAttempt.unitId,
                mode: resultAttempt.mode,
                scope: resultAttempt.scope,
              });
            }}
            onOpenMistakes={() => handleNavigate('mistakes')}
          />
        )}

        {route === 'my-exams' && (
          <MyExamsView
            attempts={myAttempts}
            loading={loadingAttempts}
            onOpenReport={(attempt) => {
              setResultAttempt(attempt);
              setRoute('result');
            }}
            onExploreSubjects={() => handleNavigate('subjects')}
          />
        )}

        {route === 'mistakes' && (
          <MistakesView
            mistakes={mistakes}
            loading={loadingMistakes}
            onStartReview={(subjectId) =>
              handleStartExam({
                subjectId,
                mode: 'mistakes_review',
                scope: 'mistakes',
              })
            }
            onDismiss={handleDismissMistake}
            onRefresh={() => {
              void refreshDashboardData(activeGradeId);
            }}
          />
        )}

        {route === 'analytics' && (
          <AnalyticsView
            analytics={analytics}
            loading={loadingAnalytics}
            onPracticeWeakSpot={handleStartExam}
          />
        )}

        {route === 'admin' && (
          <AdminView
            user={user}
            adminSetupRequired={adminSetupRequired}
            envAdminEnabled={envAdminEnabled}
            onAuthChange={(nextUser, setupReq) => {
              setUser(nextUser);
              if (typeof setupReq === 'boolean') setAdminSetupRequired(setupReq);
            }}
            onCurriculumChanged={() => {
              void refreshCurriculumMeta();
              void refreshDashboardData(activeGradeId);
            }}
          />
        )}

        {lessonModal && (
          <LessonReader
            lesson={lessonModal.lesson}
            courseTitle={lessonModal.subjectTitle}
            onClose={() => setLessonModal(null)}
            onStartPractice={() =>
              handleStartExam({
                subjectId: lessonModal.subjectId,
                unitId: lessonModal.unitId,
                mode: 'practice',
                scope: 'unit',
              })
            }
          />
        )}
      </Suspense>

      {authModalOpen && (
        <AuthModal
          user={user}
          activeGradeId={activeGradeId}
          activeGradeTitle={activeGrade?.title}
          onClose={() => setAuthModalOpen(false)}
          onAuthChange={(nextUser, setupReq) => {
            setUser(nextUser);
            if (typeof setupReq === 'boolean') setAdminSetupRequired(setupReq);
            void refreshDashboardData(activeGradeId);
          }}
        />
      )}

      {identityPromptGradeId && (!user || user.isGuest) && route !== 'admin' && (
        <StudentIdentityModal
          gradeId={identityPromptGradeId}
          gradeTitle={grades.find((g) => g.id === identityPromptGradeId)?.title ?? `پایه ${identityPromptGradeId}`}
          onRegistered={(newUser) => {
            setUser(newUser);
            setIdentityPromptGradeId(null);
            void refreshDashboardData(identityPromptGradeId);
          }}
          onCancel={() => {
            setIdentityPromptGradeId(null);
            setRoute('welcome');
          }}
        />
      )}
    </AppShell>
  );
}
