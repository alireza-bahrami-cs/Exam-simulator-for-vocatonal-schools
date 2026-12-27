export type Role = 'student' | 'admin';
export type GradeId = string; // '10', '11', or admin-created grade id
export type SubjectCategory = string; // Dynamic category slug from DB ('specialized', 'basic', 'non_technical', 'general', etc.)
export type StructureType = 'module' | 'chapter';
export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'multi'
  | 'fill_blank'
  | 'matching'
  | 'short_answer'
  | 'descriptive';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ExamMode = 'practice' | 'simulator' | 'adaptive' | 'mistakes_review';
export type ExamScope = 'unit' | 'comprehensive' | 'mistakes' | 'smart';

export type AnswerValue = number | number[] | string | string[] | null;

export interface QuestionImageItem {
  label: string;
  url: string;
}

export interface GradeEntity {
  id: GradeId;
  title: string;
  description: string;
  posterUrl?: string | null;
  sortOrder: number;
  isPublished: boolean;
}

export interface SubjectCategoryEntity {
  id: string;
  title: string;
  defaultStructureType: StructureType;
  sortOrder: number;
  isPublished: boolean;
}

export interface SubjectImageRecord {
  id: string;
  subjectId: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isCustomUpload: boolean;
  uploadedAt: string;
  uploadedBy: string | null;
}

export interface QuestionEntity {
  id: string;
  type: QuestionType;
  text: string;
  options: string[];
  correct: (number | string)[];
  /** Additional acceptable equivalent answers (for descriptive / short_answer / fill_blank) */
  acceptedAnswers?: string[];
  explanation: string;
  difficulty: Difficulty;
  points: number;
  tags: string[];
  /** Optional associated exam definition ID (for term simulator exams, etc.) */
  examId?: string | null;
  /** Whether the question is active for new exams (defaults to true) */
  isActive?: boolean;
  /** Optional images attached to the question (e.g., picture matching A/B/C/D) */
  imageUrls?: QuestionImageItem[];
  /** Optional source PDF import job ID */
  sourcePdfJobId?: string | null;
  /** Revision number incremented when admin updates the question or answer key */
  revision?: number;
  updatedAt?: string;
}

/** Client-safe question view: omits `correct`, `acceptedAnswers`, and `explanation` during unsubmitted exams */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  text: string;
  options: string[];
  difficulty: Difficulty;
  points: number;
  tags: string[];
  matchingChoices?: string[];
  imageUrls?: QuestionImageItem[];
}

export interface LessonBlock {
  type: 'heading' | 'subheading' | 'paragraph' | 'list' | 'table' | 'code' | 'callout' | 'math' | 'quote';
  text?: string;
  items?: string[];
  ordered?: boolean;
  rows?: string[][];
  language?: string;
  tone?: 'tip' | 'warning' | 'example' | 'summary';
  title?: string;
}

export interface LessonSection {
  title: string;
  subtitle?: string;
  description?: string;
  blocks: LessonBlock[];
}

export interface SubjectUnit {
  id: string;
  number: number;
  title: string;
  description: string;
  difficulty: Difficulty;
  isPublished: boolean;
  questions: QuestionEntity[];
  lesson?: LessonSection;
}

export type SubjectIconName =
  | 'Code2'
  | 'Cpu'
  | 'CircuitBoard'
  | 'ShieldCheck'
  | 'Sigma'
  | 'Terminal'
  | 'Database'
  | 'Globe'
  | 'Network'
  | 'BrainCircuit'
  | 'MonitorCog'
  | 'Rocket'
  | 'BookOpen'
  | 'Atom'
  | 'FlaskConical'
  | 'Briefcase'
  | 'Sparkles'
  | 'FileText'
  | 'Wrench'
  | 'Palette'
  | 'Leaf'
  | 'Landmark'
  | 'Languages'
  | 'Radio'
  | 'Scale';

export interface SubjectEntity {
  id: string;
  gradeId: GradeId;
  category: SubjectCategory;
  structureType: StructureType;
  title: string;
  description: string;
  accentColor: string;
  icon: SubjectIconName;
  imageUrl: string | null;
  defaultDurationMinutes: number;
  passScore: number;
  isPublished: boolean;
  sortOrder: number;
  units: SubjectUnit[];
}

export interface ExamDefinition {
  id: string;
  gradeId: GradeId;
  subjectId: string;
  unitId: string | null;
  title: string;
  description?: string;
  mode: ExamMode;
  scope: ExamScope;
  durationMinutes: number;
  questionCount: number;
  difficulty: Difficulty | 'mixed';
  isPublished: boolean;
  /** Optional explicit ordered question IDs for curated term simulator exams */
  questionIds?: string[];
  /** Optional reference to private source PDF import job */
  sourcePdfJobId?: string | null;
  createdAt: string;
}

export interface AttemptAnswerDetail {
  questionId: string;
  userAnswer: AnswerValue;
  correctAnswer: AnswerValue;
  acceptedAnswers?: string[];
  isCorrect: boolean;
  earned: number;
  maxPoints: number;
  explanation: string;
  questionText: string;
  questionType: QuestionType;
  questionOptions: string[];
  questionImages?: QuestionImageItem[];
  difficulty: Difficulty;
  unitId: string | null;
  unitTitle: string | null;
  feedbackMessage?: string;
}

export interface CheckedPracticeFeedback {
  questionId: string;
  isCorrect: boolean;
  correctAnswer: AnswerValue;
  explanation: string;
  earned: number;
  maxPoints: number;
  message?: string;
  addedToReview?: boolean;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  studentNameSnapshot?: string;
  examDefinitionId?: string | null;
  gradeId: GradeId;
  subjectId: string;
  subjectTitle: string;
  category: SubjectCategory;
  structureType: StructureType;
  unitId: string | null;
  unitNumber: number | null;
  unitTitle: string | null;
  title: string;
  mode: ExamMode;
  scope: ExamScope;
  status: 'in_progress' | 'submitted';
  questionIds: string[];
  /** Immutable snapshot of question & answer key as used when this attempt started */
  questionSnapshots?: Record<string, QuestionEntity>;
  adaptiveDifficulty?: Difficulty;
  answers: Record<string, AnswerValue>;
  checkedPractice: Record<string, CheckedPracticeFeedback>;
  flaggedIds: string[];
  currentIndex: number;
  matchingChoices: Record<string, string[]>;
  reviewMovedIds?: string[];
  startedAt: string;
  submittedAt: string | null;
  submittedDate: string | null;
  durationLimitSeconds: number | null;
  durationSeconds: number;
  passScore: number;
  score: number;
  maxScore: number;
  percent: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalCount: number;
  passed: boolean;
  details: AttemptAnswerDetail[];
}

export interface ReviewAttemptHistoryItem {
  id: string;
  userAnswer: AnswerValue;
  isCorrect: boolean;
  attemptedAt: string;
  feedbackMessage: string;
}

export interface WrongAnswerRecord {
  id: string;
  userId: string;
  questionId: string;
  gradeId: GradeId;
  subjectId: string;
  subjectTitle: string;
  structureType: StructureType;
  unitId: string | null;
  unitNumber: number | null;
  unitTitle: string | null;
  question: PublicQuestion;
  /** Snapshot of the question & answer key used at exam time so future edits don't alter review history */
  questionSnapshot?: QuestionEntity;
  lastUserAnswer: AnswerValue;
  correctAnswer: AnswerValue;
  acceptedAnswers?: string[];
  explanation: string;
  wrongCount: number;
  lastWrongAt: string;
  /** History of attempts made inside Smart Review */
  reviewHistory?: ReviewAttemptHistoryItem[];
  resolvedAt?: string | null;
  isResolved?: boolean;
}

export interface AuditLogRecord {
  id: string;
  action:
    | 'student_register'
    | 'student_rename'
    | 'student_reset_device'
    | 'question_create'
    | 'question_update'
    | 'question_delete'
    | 'question_toggle'
    | 'answer_key_update'
    | 'pdf_import_upload'
    | 'pdf_import_approve'
    | 'pdf_import_reject'
    | 'exam_create'
    | 'exam_update'
    | 'exam_delete'
    | 'admin_claim';
  actorUserId: string | null;
  actorName: string;
  targetType: 'user' | 'question' | 'pdf_job' | 'exam' | 'system';
  targetId: string;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt: string;
}

export interface PdfImportDraftQuestion {
  id: string;
  numberLabel: string;
  type: QuestionType;
  text: string;
  options: string[];
  correct: (number | string)[];
  acceptedAnswers: string[];
  explanation: string;
  difficulty: Difficulty;
  points: number;
  status: 'pending' | 'approved' | 'rejected';
}

export interface PdfImportJob {
  id: string;
  title: string;
  questionFileName: string;
  questionFileStoredName: string;
  questionFileSizeBytes: number;
  answerFileName?: string | null;
  answerFileStoredName?: string | null;
  answerFileSizeBytes?: number | null;
  extractedQuestionText: string;
  extractedAnswerText: string;
  pageCount: number;
  noTextDetected: boolean;
  answerNoTextDetected?: boolean;
  warningMessage?: string | null;
  draftQuestions: PdfImportDraftQuestion[];
  gradeId: string | null;
  subjectId: string | null;
  unitId: string | null;
  examId: string | null;
  status: 'draft' | 'approved' | 'rejected' | 'partial';
  createdAt: string;
  updatedAt: string;
  uploadedBy: string | null;
  approvedCount: number;
}

export interface UserPublicProfile {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  isGuest: boolean;
  gradeId: GradeId | null;
  identityLocked?: boolean;
  deviceBound?: boolean;
  streakCount: number;
  bestStreak: number;
  lastActiveDate: string | null;
  createdAt: string;
}

export interface UnitProgressSummary {
  id: string;
  number: number;
  title: string;
  description: string;
  difficulty: Difficulty;
  isPublished: boolean;
  questionCount: number;
  attemptsCount: number;
  bestPercent: number | null;
  lastPercent: number | null;
  masteryPercent: number;
  lastActiveAt: string | null;
  status: 'empty' | 'not_started' | 'in_progress' | 'mastered';
  hasLesson: boolean;
}

export interface SubjectSummaryDTO {
  id: string;
  gradeId: GradeId;
  category: SubjectCategory;
  categoryTitle: string;
  structureType: StructureType;
  title: string;
  description: string;
  accentColor: string;
  icon: SubjectIconName;
  imageUrl: string | null;
  defaultDurationMinutes: number;
  passScore: number;
  isPublished: boolean;
  sortOrder: number;
  questionCount: number;
  unitCount: number;
  populatedUnitCount: number;
  masteredUnitCount: number;
  attemptsCount: number;
  bestPercent: number | null;
  masteryPercent: number;
  lastActiveAt: string | null;
  units: UnitProgressSummary[];
  exams?: ExamDefinition[];
}

export interface SmartInsight {
  id: string;
  kind: 'weak_spot' | 'retry' | 'challenge_up' | 'mistakes' | 'comprehensive' | 'getting_started';
  title: string;
  message: string;
  actionLabel: string;
  subjectId: string | null;
  unitId: string | null;
  mode: ExamMode;
  scope: ExamScope;
}

export interface AnalyticsOverview {
  gradeId: GradeId | null;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  totalWrong: number;
  totalAttempts: number;
  averagePercent: number;
  bestPercent: number;
  totalPracticeMinutes: number;
  streakCount: number;
  bestStreak: number;
  wrongCount: number;
  sevenDays: { dateKey: string; count: number; isToday: boolean }[];
  scoreTrend: { attemptId: string; label: string; percent: number; dateKey: string }[];
  recentAttempts: {
    id: string;
    title: string;
    subjectTitle: string;
    mode: ExamMode;
    percent: number;
    correctCount: number;
    wrongCount: number;
    submittedAt: string | null;
  }[];
  byCategory: {
    category: SubjectCategory;
    label: string;
    subjectCount: number;
    masteryPercent: number;
    attemptsCount: number;
  }[];
  subjectPerformance: {
    subjectId: string;
    title: string;
    category: SubjectCategory;
    structureType: StructureType;
    masteryPercent: number;
    attemptsCount: number;
    questionCount: number;
    units: {
      unitId: string;
      number: number;
      title: string;
      masteryPercent: number;
      attemptsCount: number;
      status: UnitProgressSummary['status'];
    }[];
  }[];
  weakSpots: {
    subjectId: string;
    subjectTitle: string;
    unitId: string;
    unitTitle: string;
    masteryPercent: number;
    attemptsCount: number;
    wrongCount: number;
  }[];
  recommendations: SmartInsight[];
  summaryText: string;
}

export interface AdminStudentSummary {
  id: string;
  username: string;
  displayName: string;
  isGuest: boolean;
  identityLocked?: boolean;
  deviceBound?: boolean;
  gradeId: string | null;
  attemptsCount: number;
  answeredCount: number;
  wrongCount?: number;
  reviewAttemptsCount?: number;
  averagePercent: number;
  passRate: number;
  lastActiveAt: string | null;
}

export interface AdminReportResponse {
  totalRegisteredStudents: number;
  totalGuests: number;
  totalSubmittedAttempts: number;
  averageScorePercent: number;
  overallPassRate: number;
  subjectBreakdown: {
    subjectId: string;
    gradeId: string;
    title: string;
    attemptsCount: number;
    averagePercent: number;
    questionCount: number;
  }[];
  students: AdminStudentSummary[];
}

export type AppRoute =
  | 'welcome'
  | 'dashboard'
  | 'subjects'
  | 'subject'
  | 'exam'
  | 'result'
  | 'my-exams'
  | 'mistakes'
  | 'analytics'
  | 'admin';

export const STRUCTURE_LABELS: Record<StructureType, string> = {
  module: 'پودمان‌محور',
  chapter: 'فصل‌محور',
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'چهارگزینه‌ای',
  true_false: 'صحیح / غلط',
  multi: 'چندپاسخی',
  fill_blank: 'جای خالی',
  matching: 'تطبیقی',
  short_answer: 'پاسخ کوتاه',
  descriptive: 'تشریحی',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'دشوار',
};

export const MODE_LABELS: Record<ExamMode, string> = {
  practice: 'آزمون تمرینی',
  simulator: 'آزمون شبیه‌ساز',
  adaptive: 'آزمون تطبیقی',
  mistakes_review: 'مرور هوشمند',
};

export const SCOPE_LABELS: Record<ExamScope, string> = {
  unit: 'پودمانی / فصلی',
  comprehensive: 'آزمون جامع درس',
  mistakes: 'مرور هوشمند',
  smart: 'پیشنهاد کمکیار',
};

export const SUBJECT_COLOR_OPTIONS = [
  { label: 'آبی پویندگان', value: '#2878C8' },
  { label: 'سرمه‌ای دانش', value: '#172B4D' },
  { label: 'آبی آسمانی', value: '#3B82C4' },
  { label: 'سبز پیشرفت', value: '#20A477' },
  { label: 'کهربایی آرام', value: '#C88424' },
  { label: 'رز ملایم', value: '#C2515A' },
];
