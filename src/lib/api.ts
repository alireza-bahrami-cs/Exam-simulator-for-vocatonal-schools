import type {
  AdminReportResponse,
  AnalyticsOverview,
  AnswerValue,
  AuditLogRecord,
  CheckedPracticeFeedback,
  Difficulty,
  ExamAttemptRecord,
  ExamDefinition,
  ExamMode,
  ExamScope,
  GradeEntity,
  LessonSection,
  PdfImportDraftQuestion,
  PdfImportJob,
  PublicQuestion,
  QuestionEntity,
  ReviewAttemptHistoryItem,
  StructureType,
  SubjectCategory,
  SubjectCategoryEntity,
  SubjectEntity,
  SubjectIconName,
  SubjectImageRecord,
  SubjectSummaryDTO,
  SubjectUnit,
  UserPublicProfile,
  WrongAnswerRecord,
} from '../types/arena';
import { getOrCreateDeviceId, setStoredDeviceId } from './deviceId';

// Session token is held strictly in memory (never localStorage) alongside HttpOnly cookie.
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  const deviceId = getOrCreateDeviceId();
  if (deviceId) {
    headers['X-Device-Id'] = deviceId;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) ?? 'ارتباط با سامانه با اختلال مواجه شد. لطفاً دوباره تلاش کنید.';
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export interface AuthStateResponse {
  user: UserPublicProfile | null;
  token?: string;
  adminSetupRequired: boolean;
  envAdminEnabled: boolean;
}

export interface GradeSummaryDTO extends GradeEntity {
  subjectCount: number;
  questionCount: number;
  categoriesCount: number;
}

export interface AttemptClientDTO extends ExamAttemptRecord {
  questions: PublicQuestion[];
}

export interface SiblingSubjectDTO {
  id: string;
  title: string;
  category: SubjectCategory;
  categoryTitle: string;
  structureType: StructureType;
}

export interface AdminOverviewResponse {
  grades: GradeEntity[];
  categories: SubjectCategoryEntity[];
  subjects: SubjectEntity[];
  subjectImages: SubjectImageRecord[];
  exams: ExamDefinition[];
  stats: {
    totalUsers: number;
    totalAttempts: number;
    totalQuestions: number;
  };
}

export const api = {
  // Auth
  me: () => request<AuthStateResponse>('/api/auth/me'),
  guest: () =>
    request<AuthStateResponse>('/api/auth/guest', { method: 'POST' }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  register: (payload: { username: string; displayName: string; password: string; gradeId?: string | null }) =>
    request<AuthStateResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  login: (payload: { username?: string; password: string; mode?: 'student' | 'admin' }) =>
    request<AuthStateResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  claimAdmin: (payload: { username: string; displayName: string; password: string }) =>
    request<AuthStateResponse>('/api/auth/admin/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).then((res) => {
      setAuthToken(null);
      return res;
    }),
  setGrade: (gradeId: string) =>
    request<{ user: UserPublicProfile; token?: string }>('/api/profile/grade', {
      method: 'PATCH',
      body: JSON.stringify({ gradeId }),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),

  // Curriculum
  categories: () => request<{ categories: SubjectCategoryEntity[] }>('/api/categories'),
  grades: () => request<{ grades: GradeSummaryDTO[] }>('/api/grades'),
  subjects: (params: { gradeId?: string | null; category?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.gradeId) q.set('gradeId', params.gradeId);
    if (params.category && params.category !== 'all') q.set('category', params.category);
    if (params.search?.trim()) q.set('search', params.search.trim());
    const qs = q.toString();
    return request<{ subjects: SubjectSummaryDTO[] }>(`/api/subjects${qs ? `?${qs}` : ''}`);
  },
  subjectDetail: (id: string) =>
    request<{ subject: SubjectSummaryDTO; siblings: SiblingSubjectDTO[] }>(`/api/subjects/${encodeURIComponent(id)}`),
  lesson: (subjectId: string, unitId: string) =>
    request<{ subjectTitle: string; unitTitle: string; lesson: LessonSection }>(
      `/api/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}/lesson`,
    ),

  // Quiz Engine
  activeExam: () => request<{ attempt: AttemptClientDTO | null }>('/api/exams/active'),
  startExam: (payload: {
    subjectId?: string;
    unitId?: string | null;
    examId?: string | null;
    mode: ExamMode;
    scope: ExamScope;
    questionCount?: number;
    durationMinutes?: number;
  }) =>
    request<{ attempt: AttemptClientDTO; token?: string }>('/api/exams/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  getExam: (attemptId: string) =>
    request<{ attempt: AttemptClientDTO }>(`/api/exams/${encodeURIComponent(attemptId)}`),
  saveAnswer: (
    attemptId: string,
    payload: { questionId?: string; answer?: AnswerValue; flaggedIds?: string[]; currentIndex?: number },
  ) =>
    request<{ ok: boolean }>(`/api/exams/${encodeURIComponent(attemptId)}/answer`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  checkAnswer: (attemptId: string, payload: { questionId: string; answer: AnswerValue }) =>
    request<{
      feedback: CheckedPracticeFeedback;
      nextQuestion: PublicQuestion | null;
      attempt: AttemptClientDTO;
    }>(`/api/exams/${encodeURIComponent(attemptId)}/check`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitExam: (attemptId: string, answers: Record<string, AnswerValue>) =>
    request<{ attempt: AttemptClientDTO; user: UserPublicProfile }>(
      `/api/exams/${encodeURIComponent(attemptId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers }),
      },
    ),

  // Student History, Mistakes & Analytics
  myExams: (gradeId?: string | null) =>
    request<{ attempts: AttemptClientDTO[] }>(`/api/my-exams${gradeId ? `?gradeId=${encodeURIComponent(gradeId)}` : ''}`),
  mistakes: (params: { gradeId?: string | null; subjectId?: string | null } = {}) => {
    const q = new URLSearchParams();
    if (params.gradeId) q.set('gradeId', params.gradeId);
    if (params.subjectId) q.set('subjectId', params.subjectId);
    const qs = q.toString();
    return request<{ mistakes: WrongAnswerRecord[] }>(`/api/mistakes${qs ? `?${qs}` : ''}`);
  },
  dismissMistake: (questionId: string) =>
    request<{ ok: boolean }>(`/api/mistakes/${encodeURIComponent(questionId)}`, { method: 'DELETE' }),
  retryMistake: (questionId: string, answer: AnswerValue) =>
    request<{
      isCorrect: boolean;
      message: string;
      correctAnswer: AnswerValue;
      acceptedAnswers: string[];
      explanation: string;
      removedFromReview: boolean;
      remainingCount: number;
      reviewHistory: ReviewAttemptHistoryItem[];
    }>(`/api/mistakes/${encodeURIComponent(questionId)}/retry`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),
  smartReviewHistory: () => request<{ history: WrongAnswerRecord[] }>('/api/smart-review/history'),
  examsCatalog: (params: { gradeId?: string | null; subjectId?: string | null } = {}) => {
    const q = new URLSearchParams();
    if (params.gradeId) q.set('gradeId', params.gradeId);
    if (params.subjectId) q.set('subjectId', params.subjectId);
    const qs = q.toString();
    return request<{ exams: ExamDefinition[] }>(`/api/exams-catalog${qs ? `?${qs}` : ''}`);
  },
  // Student Identity (Device ID bound, duplicate check)
  studentIdentityGet: () =>
    request<{ registered: boolean; user: UserPublicProfile | null; deviceBound: boolean; token?: string }>(
      '/api/student/identity',
    ).then((res) => {
      if (res.token) setAuthToken(res.token);
      return res;
    }),
  studentIdentityRegister: (payload: { displayName: string; gradeId: string }) =>
    request<{ user: UserPublicProfile; token?: string; deviceId?: string }>('/api/student/identity', {
      method: 'POST',
      body: JSON.stringify({ ...payload, deviceId: getOrCreateDeviceId() || undefined }),
    }).then((res) => {
      if (res.token) setAuthToken(res.token);
      if (res.deviceId) setStoredDeviceId(res.deviceId);
      return res;
    }),
  analytics: (gradeId?: string | null) =>
    request<{ analytics: AnalyticsOverview }>(
      `/api/analytics${gradeId ? `?gradeId=${encodeURIComponent(gradeId)}` : ''}`,
    ),

  // Admin
  adminOverview: () => request<AdminOverviewResponse>('/api/admin/overview'),
  adminReports: () => request<{ report: AdminReportResponse }>('/api/admin/reports'),

  adminAddGrade: (payload: { id?: string; title: string; description?: string }) =>
    request<{ grade: GradeEntity }>('/api/admin/grades', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateGrade: (id: string, payload: Partial<{ title: string; description: string; isPublished: boolean }>) =>
    request<{ grade: GradeEntity }>(`/api/admin/grades/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminAddCategory: (payload: { id?: string; title: string; defaultStructureType: StructureType }) =>
    request<{ category: SubjectCategoryEntity }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateCategory: (
    id: string,
    payload: Partial<{ title: string; defaultStructureType: StructureType; isPublished: boolean }>,
  ) =>
    request<{ category: SubjectCategoryEntity }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminDeleteCategory: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  adminAddSubject: (payload: {
    gradeId: string;
    category: SubjectCategory;
    structureType: StructureType;
    title: string;
    description?: string;
    accentColor?: string;
    icon?: SubjectIconName;
    defaultDurationMinutes?: number;
    passScore?: number;
    unitCount: number;
    unitTitles?: string[];
  }) =>
    request<{ subject: SubjectEntity }>('/api/admin/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateSubject: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      gradeId: string;
      isPublished: boolean;
      defaultDurationMinutes: number;
      passScore: number;
      accentColor: string;
      category: SubjectCategory;
      structureType: StructureType;
    }>,
  ) =>
    request<{ subject: SubjectEntity }>(`/api/admin/subjects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminDeleteSubject: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminUploadSubjectImage: (id: string, dataUrl: string) =>
    request<{ subject: SubjectEntity; image: SubjectImageRecord }>(
      `/api/admin/subjects/${encodeURIComponent(id)}/image`,
      {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      },
    ),
  adminDeleteSubjectImage: (id: string) =>
    request<{ subject: SubjectEntity }>(`/api/admin/subjects/${encodeURIComponent(id)}/image`, {
      method: 'DELETE',
    }),

  adminAddUnit: (subjectId: string, payload: { title: string; description?: string; difficulty?: Difficulty }) =>
    request<{ unit: SubjectUnit }>(`/api/admin/subjects/${encodeURIComponent(subjectId)}/units`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateUnit: (
    subjectId: string,
    unitId: string,
    payload: Partial<{ title: string; description: string; isPublished: boolean; difficulty: Difficulty }>,
  ) =>
    request<{ unit: SubjectUnit }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  adminReorderUnits: (subjectId: string, unitIds: string[]) =>
    request<{ units: SubjectUnit[] }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/reorder`,
      { method: 'POST', body: JSON.stringify({ unitIds }) },
    ),
  adminDeleteUnit: (subjectId: string, unitId: string) =>
    request<{ ok: boolean }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}`,
      { method: 'DELETE' },
    ),

  adminAddQuestion: (
    subjectId: string,
    unitId: string,
    payload: {
      type: QuestionEntity['type'];
      text: string;
      options: string[];
      correct: (number | string)[];
      acceptedAnswers?: string[];
      explanation: string;
      difficulty: Difficulty;
      points: number;
      tags?: string[];
      examId?: string | null;
      isActive?: boolean;
    },
  ) =>
    request<{ question: QuestionEntity }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}/questions`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  adminUpdateQuestion: (
    subjectId: string,
    unitId: string,
    questionId: string,
    payload: Partial<{
      type: QuestionEntity['type'];
      text: string;
      options: string[];
      correct: (number | string)[];
      acceptedAnswers: string[];
      explanation: string;
      difficulty: Difficulty;
      points: number;
      tags: string[];
      examId: string | null;
      isActive: boolean;
    }>,
  ) =>
    request<{ question: QuestionEntity }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  adminDeleteQuestion: (subjectId: string, unitId: string, questionId: string) =>
    request<{ ok: boolean }>(
      `/api/admin/subjects/${encodeURIComponent(subjectId)}/units/${encodeURIComponent(unitId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'DELETE' },
    ),

  // Admin Student Management & Audit Logs
  adminRenameStudent: (studentId: string, displayName: string) =>
    request<{ user: UserPublicProfile }>(`/api/admin/students/${encodeURIComponent(studentId)}/rename`, {
      method: 'PUT',
      body: JSON.stringify({ displayName }),
    }),
  adminResetStudentDevice: (studentId: string) =>
    request<{ user: UserPublicProfile }>(`/api/admin/students/${encodeURIComponent(studentId)}/reset-device`, {
      method: 'POST',
    }),
  adminStudentHistory: (studentId: string) =>
    request<{
      student: UserPublicProfile;
      attempts: ExamAttemptRecord[];
      wrongAnswers: WrongAnswerRecord[];
      auditLogs: AuditLogRecord[];
    }>(`/api/admin/students/${encodeURIComponent(studentId)}/history`),
  adminAuditLogs: () => request<{ logs: AuditLogRecord[] }>('/api/admin/audit-logs'),

  // Admin PDF Question & Answer Key Import (No AI, Private Storage)
  adminPdfImports: () => request<{ jobs: PdfImportJob[] }>('/api/admin/pdf-imports'),
  adminUploadPdf: (payload: {
    title?: string;
    questionFileName: string;
    questionPdfBase64: string;
    answerFileName?: string;
    answerPdfBase64?: string;
    gradeId?: string | null;
    subjectId?: string | null;
    unitId?: string | null;
  }) =>
    request<{ job: PdfImportJob }>('/api/admin/pdf-imports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUploadAnswerPdf: (jobId: string, payload: { answerFileName: string; answerPdfBase64: string }) =>
    request<{ job: PdfImportJob }>(`/api/admin/pdf-imports/${encodeURIComponent(jobId)}/answer-pdf`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdatePdfJob: (
    jobId: string,
    payload: Partial<{
      title: string;
      gradeId: string | null;
      subjectId: string | null;
      unitId: string | null;
      examId: string | null;
      draftQuestions: PdfImportDraftQuestion[];
    }>,
  ) =>
    request<{ job: PdfImportJob }>(`/api/admin/pdf-imports/${encodeURIComponent(jobId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminApprovePdfJob: (
    jobId: string,
    payload: {
      subjectId: string;
      unitId: string;
      approvedDraftIds?: string[];
      createExamTitle?: string;
      durationMinutes?: number;
      examId?: string | null;
    },
  ) =>
    request<{ addedCount: number; exam: ExamDefinition | null; job: PdfImportJob }>(
      `/api/admin/pdf-imports/${encodeURIComponent(jobId)}/approve`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  adminDownloadPdfUrl: (jobId: string, kind: 'question' | 'answer') =>
    `/api/admin/pdf-imports/${encodeURIComponent(jobId)}/file/${kind}`,

  adminAddExam: (payload: {
    subjectId: string;
    unitId?: string | null;
    title: string;
    mode: ExamMode;
    durationMinutes: number;
    questionCount: number;
    difficulty: Difficulty | 'mixed';
  }) =>
    request<{ exam: ExamDefinition }>('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateExam: (id: string, payload: Partial<{ isPublished: boolean; title: string; durationMinutes: number }>) =>
    request<{ exam: ExamDefinition }>(`/api/admin/exams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminDeleteExam: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/exams/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  adminBackup: () =>
    request<{
      version: number;
      exportedAt?: string;
      grades: GradeEntity[];
      subjectCategories: SubjectCategoryEntity[];
      subjects: SubjectEntity[];
      subjectImages: SubjectImageRecord[];
      exams: ExamDefinition[];
      users?: unknown[];
      attempts?: unknown[];
      wrongAnswers?: unknown[];
      pdfImportJobs?: PdfImportJob[];
      auditLogs?: AuditLogRecord[];
    }>('/api/admin/backup'),
  adminResetSeed: () => request<{ ok: boolean }>('/api/admin/reset-seed', { method: 'POST' }),
};
