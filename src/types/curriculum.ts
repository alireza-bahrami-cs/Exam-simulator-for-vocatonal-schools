export type Grade = '10' | '11';
export type CourseCategory = 'specialized' | 'general';
export type QuestionType = 'mcq' | 'true_false' | 'multi' | 'fill_blank' | 'matching' | 'short_answer';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ExamMode = 'practice' | 'simulator';

export type AnswerValue = number | number[] | string | string[] | null;

export type LessonBlockType =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'code'
  | 'callout'
  | 'math'
  | 'quote';

export type CalloutTone = 'tip' | 'warning' | 'example' | 'summary';

export interface LessonBlock {
  type: LessonBlockType;
  text?: string;
  items?: string[];
  ordered?: boolean;
  rows?: string[][];
  language?: string;
  tone?: CalloutTone;
  title?: string;
}

export interface LessonSection {
  title: string;
  subtitle?: string;
  description?: string;
  blocks: LessonBlock[];
}

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  options: string[];
  correct: (number | string)[];
  explanation: string;
  difficulty: Difficulty;
  points: number;
  tags?: string[];
}

export interface ModuleItem {
  id: string;
  number: 1 | 2 | 3 | 4 | 5;
  title: string;
  description: string;
  questions: Question[];
  lesson?: LessonSection;
}

export interface CourseItem {
  id: string;
  grade: Grade;
  category: CourseCategory;
  title: string;
  description: string;
  accentColor: string;
  icon:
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
    | 'BookOpen';
  /** Exactly 5 modules for specialized courses; empty for general courses */
  modules: ModuleItem[];
  /** Direct question bank for general courses */
  questions: Question[];
  /** Direct lesson summary for general courses */
  lesson?: LessonSection;
  defaultDurationMinutes: number;
  passScore: number;
}

export interface AttemptAnswerDetail {
  questionId: string;
  userAnswer: AnswerValue;
  correctAnswer: AnswerValue;
  isCorrect: boolean;
  earned: number;
  maxPoints: number;
}

export interface AttemptRecord {
  id: string;
  courseId: string;
  courseTitle: string;
  grade: Grade;
  category: CourseCategory;
  moduleId: string | null;
  moduleNumber: number | null;
  moduleTitle: string | null;
  mode: ExamMode | 'mistakes_review';
  score: number;
  maxScore: number;
  percent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  durationSeconds: number;
  submittedAt: string;
  submittedDate: string;
  answers: AttemptAnswerDetail[];
  /** Snapshot of questions used during the exam so reviews stay accurate */
  questionSnapshots: Question[];
}

export interface MistakeRecord {
  questionId: string;
  courseId: string;
  courseTitle: string;
  grade: Grade;
  moduleId: string | null;
  moduleNumber: number | null;
  moduleTitle: string | null;
  question: Question;
  lastUserAnswer: AnswerValue;
  wrongCount: number;
  lastWrongAt: string;
}

export interface ActiveExamSession {
  id: string;
  courseId: string;
  courseTitle: string;
  grade: Grade;
  category: CourseCategory;
  moduleId: string | null;
  moduleNumber: number | null;
  moduleTitle: string | null;
  mode: ExamMode | 'mistakes_review';
  questions: Question[];
  /** Shuffled right-hand options per matching question id */
  matchingChoices: Record<string, string[]>;
  answers: Record<string, AnswerValue>;
  checkedPracticeIds: string[];
  flaggedIds: string[];
  currentIndex: number;
  startedAt: string;
  durationSeconds: number | null;
  passScore: number;
}

export interface UserState {
  selectedGrade: Grade | null;
  dailyGoal: number;
  /** Map of YYYY-MM-DD (Tehran time) -> answered question count */
  dailyAnswers: Record<string, number>;
  attempts: AttemptRecord[];
  mistakes: Record<string, MistakeRecord>;
  activeSession: ActiveExamSession | null;
}

export type AppView =
  | 'welcome'
  | 'dashboard'
  | 'course'
  | 'exam'
  | 'result'
  | 'path'
  | 'mistakes'
  | 'manage';

export const GRADE_LABELS: Record<Grade, string> = {
  '10': 'پایه دهم',
  '11': 'پایه یازدهم',
};

export const CATEGORY_LABELS: Record<CourseCategory, string> = {
  specialized: 'دروس تخصصی',
  general: 'دروس عمومی',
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

export const MODE_LABELS: Record<ExamMode | 'mistakes_review', string> = {
  practice: 'تمرین آموزشی',
  simulator: 'شبیه‌ساز زمان‌دار',
  mistakes_review: 'مرور اشتباهات',
};

export const COURSE_ICON_OPTIONS: CourseItem['icon'][] = [
  'BookOpen',
  'Code2',
  'Terminal',
  'Database',
  'Globe',
  'Network',
  'Cpu',
  'CircuitBoard',
  'ShieldCheck',
  'Sigma',
  'BrainCircuit',
  'MonitorCog',
  'Rocket',
];

export const COURSE_COLOR_OPTIONS = [
  { label: 'سبزآبی آرام', value: '#2A6F7B' },
  { label: 'مریم‌گلی', value: '#3B7D67' },
  { label: 'سربی ملایم', value: '#4B6B8A' },
  { label: 'کهربایی نرم', value: '#9C6D32' },
  { label: 'آلویی کمرنگ', value: '#6D5478' },
  { label: 'خاکستری گرم', value: '#5B6470' },
];
