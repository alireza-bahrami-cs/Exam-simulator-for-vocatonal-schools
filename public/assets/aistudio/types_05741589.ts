/* ---------- Common domain types shared by server and client ---------- */

export type Grade = '10' | '11';
export type QuestionType = 'mcq' | 'true_false' | 'multi' | 'fill_blank' | 'matching' | 'short_answer';
export type ExamKind = 'practice' | 'challenge' | 'simulator';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ContentStatus = 'draft' | 'published';
export type UserRole = 'student' | 'admin';

export type AnswerValue = number | number[] | string | string[] | null;

export interface User {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  grade: Grade | null;
  studentCode: string | null;
  xp: number;
  coins: number;
  streakDays: number;
  lastActivityDate: string | null;
  createdAt: string;
}

export interface UserWithLevel extends User {
  level: number;
  levelTitle: string;
  levelProgress: number;
  xpIntoLevel: number;
  xpForLevel: number;
  xpToNextLevel: number;
}

export interface Subject {
  id: number;
  grade: Grade;
  title: string;
  description: string;
  image: string | null;
  icon: string;
  color: string;
  orderIndex: number;
  isActive: boolean;
  hasModules: boolean;
  hasSimulator: boolean;
  createdAt?: string;
}

export interface Module {
  id: number;
  subjectId: number;
  number: number;
  title: string;
  description: string;
  icon: string | null;
  orderIndex: number;
  isActive: boolean;
}

export interface Question {
  id: number;
  subjectId: number;
  moduleId: number | null;
  type: QuestionType;
  text: string;
  image: string | null;
  options: string[];
  correct: (number | string)[];
  explanation: string;
  difficulty: Difficulty;
  points: number;
  tags: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Exam {
  id: number;
  subjectId: number;
  moduleId: number | null;
  kind: ExamKind;
  title: string;
  description: string;
  durationMinutes: number;
  questionCount: number; // 0 = all available questions
  passScore: number;
  isActive: boolean;
  createdAt?: string;
}

/* ------------------------------ CMS blocks ------------------------------ */

export type BlockType =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'image'
  | 'video'
  | 'code'
  | 'callout'
  | 'math'
  | 'quote'
  | 'divider';

export type CalloutTone = 'tip' | 'warning' | 'example' | 'summary';

export interface ContentBlock {
  id: string;
  type: BlockType;
  text?: string;
  items?: string[];
  ordered?: boolean;
  rows?: string[][];
  src?: string;
  alt?: string;
  caption?: string;
  language?: string;
  tone?: CalloutTone;
  title?: string;
  url?: string;
}

export interface LessonContent {
  id: number;
  subjectId: number;
  moduleId: number | null;
  title: string;
  subtitle: string;
  description: string;
  blocks: ContentBlock[];
  status: ContentStatus;
  orderIndex: number;
  updatedAt: string;
  publishedAt: string | null;
}

/* ------------------------------ Gamification ------------------------------ */

export interface BadgeDefinition {
  code: string;
  title: string;
  description: string;
  icon: string;
  color: string;
}

export interface EarnedBadge extends BadgeDefinition {
  earnedAt: string;
}

/* ------------------------------ Dashboards ------------------------------ */

export interface GradeSummaryCard {
  grade: Grade;
  title: string;
  subtitle: string;
  activeSubjects: number;
  availableExams: number;
  totalQuestions: number;
  progress: number;
  isCurrentGrade: boolean;
}

export interface SubjectCard {
  id: number;
  grade: Grade;
  title: string;
  description: string;
  image: string | null;
  icon: string;
  color: string;
  hasModules: boolean;
  moduleCount: number;
  questionCount: number;
  examCount: number;
  progress: number;
  bestScore: number | null;
  completedAttempts: number;
}

export interface DailyGoal {
  target: number;
  answeredToday: number;
  percent: number;
}

export interface GradeDashboard {
  grade: Grade;
  gradeTitle: string;
  user: UserWithLevel;
  dailyGoal: DailyGoal;
  totals: {
    subjects: number;
    exams: number;
    questions: number;
    completedAttempts: number;
    progress: number;
  };
  subjects: SubjectCard[];
  recentAttempts: RecentAttempt[];
  badges: EarnedBadge[];
}

export interface RecentAttempt {
  id: number;
  examId: number;
  examTitle: string;
  kind: ExamKind;
  subjectId: number;
  subjectTitle: string;
  moduleTitle: string | null;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  xpEarned: number;
  correctCount: number;
  totalCount: number;
  submittedAt: string | null;
  status: string;
}

export interface ModuleCard {
  id: number;
  number: number;
  title: string;
  description: string;
  icon: string | null;
  questionCount: number;
  contentCount: number;
  hasContent: boolean;
  exams: ExamCard[];
  completedExamCount: number;
  totalExamCount: number;
  completed: boolean;
  mastery: number;
  bestScore: number | null;
  status: 'not_started' | 'in_progress' | 'completed';
}

export interface ExamCard {
  id: number;
  kind: ExamKind;
  title: string;
  description: string;
  durationMinutes: number;
  questionCount: number;
  availableQuestions: number;
  passScore: number;
  attemptsCount: number;
  bestPercent: number | null;
  completed: boolean;
  isActive: boolean;
}

export interface SubjectDetail {
  subject: Subject;
  modules: ModuleCard[];
  standaloneExams: ExamCard[];
  contentCount: number;
  questionCount: number;
  progress: number;
  mastery: number;
  bestScore: number | null;
  completedAttempts: number;
  hasContent: boolean;
}

/* ------------------------------ Attempts ------------------------------ */

export interface AttemptQuestion {
  id: number;
  type: QuestionType;
  text: string;
  image: string | null;
  options: string[];
  matchOptions?: string[];
  points: number;
  difficulty: Difficulty;
  tags: string[];
}

export interface PracticeFeedback {
  isCorrect: boolean;
  correctAnswer: AnswerValue;
  explanation: string;
  earned: number;
}

export interface AttemptPayload {
  id: number;
  status: 'in_progress';
  exam: {
    id: number;
    title: string;
    kind: ExamKind;
    subjectId: number;
    subjectTitle: string;
    moduleTitle: string | null;
    durationMinutes: number;
    passScore: number;
  };
  questions: AttemptQuestion[];
  answers: Record<string, AnswerValue>;
  feedback: Record<string, PracticeFeedback>;
  startedAt: string;
  expiresAt: string | null;
  serverNow: string;
  resumed: boolean;
}

export interface ResultQuestion extends AttemptQuestion {
  userAnswer: AnswerValue;
  correctAnswer: AnswerValue;
  isCorrect: boolean;
  earned: number;
  explanation: string;
}

export interface AttemptResult {
  id: number;
  status: 'completed';
  exam: {
    id: number;
    title: string;
    kind: ExamKind;
    subjectId: number;
    subjectTitle: string;
    moduleTitle: string | null;
    passScore: number;
  };
  score: number;
  maxScore: number;
  percent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  xpEarned: number;
  coinsEarned: number;
  durationSeconds: number;
  submittedAt: string;
  newBadges: EarnedBadge[];
  user: UserWithLevel;
  questions: ResultQuestion[];
}

export interface MistakeItem {
  questionId: number;
  subjectId: number;
  subjectTitle: string;
  moduleId: number | null;
  moduleTitle: string | null;
  questionText: string;
  questionType: QuestionType;
  userAnswer: AnswerValue;
  correctAnswer: AnswerValue;
  explanation: string;
  wrongCount: number;
  lastWrongAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  fullName: string;
  grade: Grade | null;
  xp: number;
  level: number;
  levelTitle: string;
  completedAttempts: number;
  bestPercent: number;
  isMe: boolean;
}

/* ------------------------------ Admin payloads ------------------------------ */

export interface AdminModuleNode extends Module {
  questionCount: number;
  contentCount: number;
  exams: Exam[];
}

export interface AdminSubjectNode extends Subject {
  moduleCount: number;
  questionCount: number;
  contentCount: number;
  exams: Exam[];
  modules: AdminModuleNode[];
}

export interface AdminTree {
  grades: Array<{
    grade: Grade;
    title: string;
    subjects: AdminSubjectNode[];
  }>;
}

export interface AdminOverview {
  counts: {
    students: number;
    subjects: number;
    modules: number;
    questions: number;
    exams: number;
    attempts: number;
    contents: number;
  };
  averages: {
    scorePercent: number;
    passRate: number;
  };
  recentAttempts: RecentAttempt[];
  gradeActivity: Array<{ grade: Grade; attempts: number }>;
  topStudents: Array<{ id: number; fullName: string; grade: Grade | null; xp: number; attempts: number; avgPercent: number }>;
}

export const KIND_LABELS: Record<ExamKind, string> = {
  practice: 'تمرینی',
  challenge: 'چالشی',
  simulator: 'شبیه‌ساز',
};

export const TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'چهارگزینه‌ای',
  true_false: 'صحیح / غلط',
  multi: 'چندپاسخی',
  fill_blank: 'جای خالی',
  matching: 'تطبیقی',
  short_answer: 'پاسخ کوتاه',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'دشوار',
};

export const GRADE_TITLES: Record<Grade, string> = {
  '10': 'پایه دهم',
  '11': 'پایه یازدهم',
};
