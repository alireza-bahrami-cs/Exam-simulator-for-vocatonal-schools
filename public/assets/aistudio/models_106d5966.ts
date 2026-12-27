import type {
  ContentBlock,
  Difficulty,
  Exam,
  ExamKind,
  Grade,
  LessonContent,
  Module,
  Question,
  QuestionType,
  Subject,
  User,
  UserRole,
  UserWithLevel,
  ContentStatus,
} from '../shared/types';
import { getLevelInfo } from '../shared/gamification';

export interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  role: UserRole;
  full_name: string;
  grade: Grade | null;
  student_code: string | null;
  xp: number;
  coins: number;
  streak_days: number;
  last_activity_date: string | null;
  created_at: string;
}

export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    fullName: row.full_name,
    grade: row.grade,
    studentCode: row.student_code,
    xp: row.xp,
    coins: row.coins,
    streakDays: row.streak_days,
    lastActivityDate: row.last_activity_date,
    createdAt: row.created_at,
  };
}

export function withLevel(user: User): UserWithLevel {
  const lvl = getLevelInfo(user.xp);
  return { ...user, ...lvl };
}

export interface SubjectRow {
  id: number;
  grade: Grade;
  title: string;
  description: string;
  image: string | null;
  icon: string;
  color: string;
  order_index: number;
  is_active: number;
  has_modules: number;
  has_simulator: number;
  created_at: string;
}

export function toSubject(row: SubjectRow): Subject {
  return {
    id: row.id,
    grade: row.grade,
    title: row.title,
    description: row.description,
    image: row.image,
    icon: row.icon,
    color: row.color,
    orderIndex: row.order_index,
    isActive: !!row.is_active,
    hasModules: !!row.has_modules,
    hasSimulator: !!row.has_simulator,
    createdAt: row.created_at,
  };
}

export interface ModuleRow {
  id: number;
  subject_id: number;
  number: number;
  title: string;
  description: string;
  icon: string | null;
  order_index: number;
  is_active: number;
}

export function toModule(row: ModuleRow): Module {
  return {
    id: row.id,
    subjectId: row.subject_id,
    number: row.number,
    title: row.title,
    description: row.description,
    icon: row.icon,
    orderIndex: row.order_index,
    isActive: !!row.is_active,
  };
}

export interface QuestionRow {
  id: number;
  subject_id: number;
  module_id: number | null;
  type: QuestionType;
  text: string;
  image: string | null;
  options_json: string;
  correct_json: string;
  explanation: string;
  difficulty: Difficulty;
  points: number;
  tags_json: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function toQuestion(row: QuestionRow): Question {
  return {
    id: row.id,
    subjectId: row.subject_id,
    moduleId: row.module_id,
    type: row.type,
    text: row.text,
    image: row.image,
    options: safeParse<string[]>(row.options_json, []),
    correct: safeParse<(number | string)[]>(row.correct_json, []),
    explanation: row.explanation,
    difficulty: row.difficulty,
    points: row.points,
    tags: safeParse<string[]>(row.tags_json, []),
    isActive: !!row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface ExamRow {
  id: number;
  subject_id: number;
  module_id: number | null;
  kind: ExamKind;
  title: string;
  description: string;
  duration_minutes: number;
  question_count: number;
  pass_score: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export function toExam(row: ExamRow): Exam {
  return {
    id: row.id,
    subjectId: row.subject_id,
    moduleId: row.module_id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    durationMinutes: row.duration_minutes,
    questionCount: row.question_count,
    passScore: row.pass_score,
    isActive: !!row.is_active,
    createdAt: row.created_at,
  };
}

export interface ContentRow {
  id: number;
  subject_id: number;
  module_id: number | null;
  title: string;
  subtitle: string;
  description: string;
  blocks_json: string;
  status: ContentStatus;
  order_index: number;
  updated_at: string;
  published_at: string | null;
}

export function toContent(row: ContentRow): LessonContent {
  return {
    id: row.id,
    subjectId: row.subject_id,
    moduleId: row.module_id,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    blocks: safeParse<ContentBlock[]>(row.blocks_json, []),
    status: row.status,
    orderIndex: row.order_index,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

export interface AttemptRow {
  id: number;
  user_id: number;
  exam_id: number;
  subject_id: number;
  module_id: number | null;
  kind: ExamKind;
  status: string;
  question_ids_json: string;
  current_index: number;
  started_at: string;
  expires_at: string | null;
  submitted_at: string | null;
  submitted_date: string | null;
  score: number;
  max_score: number;
  correct_count: number;
  total_count: number;
  xp_earned: number;
  coins_earned: number;
  passed: number;
  duration_seconds: number;
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  return safeParse(raw, fallback);
}
