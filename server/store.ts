import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogRecord,
  ExamAttemptRecord,
  ExamDefinition,
  GradeEntity,
  PdfImportJob,
  QuestionEntity,
  Role,
  SubjectCategoryEntity,
  SubjectEntity,
  SubjectImageRecord,
  WrongAnswerRecord,
} from '../src/types/arena';
import {
  createSeedCategories,
  createSeedGrades,
  createSeedSubjectImages,
  createSeedSubjects,
} from './seed';
import {
  createGrade11EnglishTermExam1Questions,
  createGrade11EnglishTermExam2Questions,
  createGrade11EnglishTermExamDefinitions,
  createInitialPdfImportJobs,
  G11_EN1_SUBJECT_ID,
  G11_EN1_UNIT_ID,
} from './termExamsSeed';
import { normalizePersonName } from '../src/lib/evaluate';

export interface UserRecord {
  id: string;
  username: string;
  displayName: string;
  /** Normalized full name for duplicate-prevention across Persian/Arabic spacing & letters */
  normalizedDisplayName?: string;
  /** Bound Device ID hash (never exposed publicly) */
  deviceIdHash?: string | null;
  /** Once locked via student identity registration, student cannot self-rename */
  identityLocked?: boolean;
  passwordHash: string;
  role: Role;
  isGuest: boolean;
  gradeId: string | null;
  streakCount: number;
  bestStreak: number;
  lastActiveDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface ArenaDatabase {
  version: number;
  grades: GradeEntity[];
  subjectCategories: SubjectCategoryEntity[];
  subjects: SubjectEntity[];
  subjectImages: SubjectImageRecord[];
  exams: ExamDefinition[];
  users: UserRecord[];
  sessions: Record<string, SessionRecord>;
  attempts: ExamAttemptRecord[];
  wrongAnswers: WrongAnswerRecord[];
  pdfImportJobs: PdfImportJob[];
  auditLogs: AuditLogRecord[];
}

export const DB_SCHEMA_VERSION = 4;
const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const PRIVATE_PDFS_DIR = path.resolve(DATA_DIR, 'private-pdfs');
export const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const DB_FILE = path.resolve(DATA_DIR, 'pooyandegan-db.json');

let memoryDb: ArenaDatabase | null = null;
let activeDbFilePath = DB_FILE;

/** Allows isolated temporary DB files inside automated tests without touching real data. */
export function setDbFilePathForTests(filePath: string | null): void {
  activeDbFilePath = filePath ? path.resolve(filePath) : DB_FILE;
  memoryDb = null;
}

export function getActiveDbFilePath(): string {
  return activeDbFilePath;
}

function buildEmptyCurriculumWithEnglishTermExams(): {
  grades: GradeEntity[];
  subjectCategories: SubjectCategoryEntity[];
  subjects: SubjectEntity[];
  subjectImages: SubjectImageRecord[];
  exams: ExamDefinition[];
  pdfImportJobs: PdfImportJob[];
} {
  const grades = createSeedGrades();
  const subjectCategories = createSeedCategories();
  const rawSubjects = createSeedSubjects();

  // Empty all module/chapter contents (questions & lessons) while preserving the official structure
  const subjects: SubjectEntity[] = rawSubjects.map((s) => ({
    ...s,
    units: s.units.map((u) => {
      const { lesson: _removedLesson, ...rest } = u;
      void _removedLesson;
      return {
        ...rest,
        questions: [],
        description:
          s.id === G11_EN1_SUBJECT_ID && u.id === G11_EN1_UNIT_ID
            ? 'شامل دو آزمون شبیه‌ساز ترم مجزا برای درس اول زبان انگلیسی پایه یازدهم.'
            : 'محتوای این بخش آماده تعریف سؤال یا ورود از فایل PDF در پنل مدیریت است.',
      };
    }),
  }));

  const q1 = createGrade11EnglishTermExam1Questions();
  const q2 = createGrade11EnglishTermExam2Questions();
  const enSubject = subjects.find((s) => s.id === G11_EN1_SUBJECT_ID);
  const enUnit = enSubject?.units.find((u) => u.id === G11_EN1_UNIT_ID);
  if (enUnit) {
    enUnit.questions = [...q1, ...q2];
  }

  const subjectImages = createSeedSubjectImages(subjects);
  const exams = createGrade11EnglishTermExamDefinitions(q1, q2);
  const pdfImportJobs = createInitialPdfImportJobs(q1, q2);

  return { grades, subjectCategories, subjects, subjectImages, exams, pdfImportJobs };
}

function createInitialDb(): ArenaDatabase {
  const seed = buildEmptyCurriculumWithEnglishTermExams();
  return {
    version: DB_SCHEMA_VERSION,
    ...seed,
    users: [],
    sessions: {},
    attempts: [],
    wrongAnswers: [],
    auditLogs: [],
  };
}

/** Safely migrates legacy v1/v2 database records to v3/v4 (exported for unit tests). */
export function migrateDbToV3(raw: Record<string, unknown>): ArenaDatabase {
  const rawUsers = Array.isArray(raw.users) ? (raw.users as Record<string, unknown>[]) : [];
  const rawAttempts = Array.isArray(raw.attempts) ? (raw.attempts as Record<string, unknown>[]) : [];
  const rawWrong = Array.isArray(raw.wrongAnswers) ? (raw.wrongAnswers as WrongAnswerRecord[]) : [];
  const rawSessions = (raw.sessions && typeof raw.sessions === 'object'
    ? raw.sessions
    : {}) as Record<string, SessionRecord>;

  // Strip legacy XP/badge fields while preserving accounts, passwords, grades, and history
  const migratedUsers: UserRecord[] = rawUsers.map((u) => {
    const displayName = String(u.displayName ?? 'هنرجو');
    return {
      id: String(u.id ?? ''),
      username: String(u.username ?? ''),
      displayName,
      normalizedDisplayName: u.normalizedDisplayName
        ? String(u.normalizedDisplayName)
        : normalizePersonName(displayName),
      deviceIdHash: u.deviceIdHash ? String(u.deviceIdHash) : null,
      identityLocked: Boolean(u.identityLocked),
      passwordHash: String(u.passwordHash ?? ''),
      role: u.role === 'admin' ? 'admin' : 'student',
      isGuest: Boolean(u.isGuest),
      gradeId: u.gradeId ? String(u.gradeId) : null,
      streakCount: Number(u.streakCount) || 0,
      bestStreak: Number(u.bestStreak) || 0,
      lastActiveDate: u.lastActiveDate ? String(u.lastActiveDate) : null,
      createdAt: String(u.createdAt ?? new Date().toISOString()),
      updatedAt: String(u.updatedAt ?? new Date().toISOString()),
    };
  });

  // Strip legacy earnedXp/newBadges safely while keeping real quiz results and snapshots intact
  const migratedAttempts: ExamAttemptRecord[] = rawAttempts.map((a) => {
    const { earnedXp: _xp, newBadges: _badges, ...rest } = a;
    void _xp;
    void _badges;
    return rest as unknown as ExamAttemptRecord;
  });

  const existingVersion = Number(raw.version) || 1;
  if (existingVersion >= 3 && Array.isArray(raw.subjectCategories) && Array.isArray(raw.subjects)) {
    const subjects = (raw.subjects as SubjectEntity[]).map((s) => ({
      ...s,
      imageUrl: s.imageUrl ?? null,
    }));
    return {
      version: Math.max(existingVersion, 3),
      grades: Array.isArray(raw.grades) ? (raw.grades as GradeEntity[]) : createSeedGrades(),
      subjectCategories: raw.subjectCategories as SubjectCategoryEntity[],
      subjects,
      subjectImages: Array.isArray(raw.subjectImages)
        ? (raw.subjectImages as SubjectImageRecord[])
        : createSeedSubjectImages(subjects),
      exams: Array.isArray(raw.exams) ? (raw.exams as ExamDefinition[]) : [],
      users: migratedUsers,
      sessions: rawSessions,
      attempts: migratedAttempts,
      wrongAnswers: rawWrong,
      pdfImportJobs: Array.isArray(raw.pdfImportJobs) ? (raw.pdfImportJobs as PdfImportJob[]) : [],
      auditLogs: Array.isArray(raw.auditLogs) ? (raw.auditLogs as AuditLogRecord[]) : [],
    };
  }

  // Upgrade v1/v2 curriculum to official Pooyandegan Grade 10 & 11 subjects while keeping student records intact
  const grades = createSeedGrades();
  const subjectCategories = createSeedCategories();
  const subjects = createSeedSubjects();
  const subjectImages = createSeedSubjectImages(subjects);

  return {
    version: 3,
    grades,
    subjectCategories,
    subjects,
    subjectImages,
    exams: [],
    users: migratedUsers,
    sessions: rawSessions,
    attempts: migratedAttempts,
    wrongAnswers: rawWrong,
    pdfImportJobs: [],
    auditLogs: [],
  };
}

/**
 * Safely upgrades v3 -> v4:
 * - Saves a timestamped backup before clearing module contents
 * - Empties all existing module/chapter contents while preserving structure
 * - Adds the 2 separate Grade 11 English Lesson 1 term simulator exams from the PDFs
 * - Preserves ALL users, sessions, attempts, and wrongAnswers
 */
export function migrateDbToV4(raw: Record<string, unknown>, backupSourceFile?: string): ArenaDatabase {
  const v3 = migrateDbToV3(raw);
  const existingVersion = Number(raw.version) || 1;
  if (existingVersion >= DB_SCHEMA_VERSION) {
    return {
      ...v3,
      version: DB_SCHEMA_VERSION,
      pdfImportJobs: Array.isArray(raw.pdfImportJobs) ? (raw.pdfImportJobs as PdfImportJob[]) : [],
      auditLogs: Array.isArray(raw.auditLogs) ? (raw.auditLogs as AuditLogRecord[]) : [],
    };
  }

  // Only create automatic backup when running against the real DB file (not in-memory unit tests)
  if (backupSourceFile && fs.existsSync(backupSourceFile)) {
    try {
      ensureDirs();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = path.resolve(BACKUPS_DIR, `auto-pre-v4-${stamp}.json`);
      fs.copyFileSync(backupSourceFile, backupPath);
    } catch {
      // Do not fail migration if backup path isn't writable, though ensureDirs normally handles it
    }
  }

  const seed = buildEmptyCurriculumWithEnglishTermExams();
  return {
    version: DB_SCHEMA_VERSION,
    grades: seed.grades,
    subjectCategories: seed.subjectCategories,
    subjects: seed.subjects,
    subjectImages: seed.subjectImages,
    exams: seed.exams,
    users: v3.users,
    sessions: v3.sessions,
    attempts: v3.attempts,
    wrongAnswers: v3.wrongAnswers,
    pdfImportJobs: seed.pdfImportJobs,
    auditLogs: [
      ...(v3.auditLogs ?? []),
      {
        id: `audit-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        action: 'exam_create',
        actorUserId: null,
        actorName: 'سامانه',
        targetType: 'system',
        targetId: 'v4-migration',
        summary:
          'به‌روزرسانی به ساختار نسخه ۴: پشتیبان‌گیری خودکار، خالی کردن محتوای پودمان‌ها و ایجاد ۲ آزمون شبیه‌ساز ترم زبان انگلیسی یازدهم (درس اول).',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

function ensureDirs() {
  for (const dir of [path.dirname(activeDbFilePath), UPLOADS_DIR, PRIVATE_PDFS_DIR, BACKUPS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function persistDb(db: ArenaDatabase): void {
  ensureDirs();
  const tmpFile = `${activeDbFilePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpFile, activeDbFilePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function getDb(): ArenaDatabase {
  if (memoryDb) return memoryDb;
  ensureDirs();
  if (fs.existsSync(activeDbFilePath)) {
    const rawText = fs.readFileSync(activeDbFilePath, 'utf8');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch (err) {
      // Never silently overwrite a corrupt database file with empty seed data!
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const corruptBackup = `${activeDbFilePath}.corrupt-${stamp}.bak`;
      try {
        fs.copyFileSync(activeDbFilePath, corruptBackup);
      } catch {
        // ignore backup copy failure
      }
      throw new Error(
        `فایل پایگاه داده خوانده نشد و برای جلوگیری از حذف اطلاعات دست‌نخورده باقی ماند (نسخه پشتیبان: ${corruptBackup}). خطا: ${String(err)}`,
      );
    }
    if (parsed && typeof parsed === 'object') {
      const needsMigration = Number(parsed.version) !== DB_SCHEMA_VERSION;
      memoryDb = migrateDbToV4(parsed, activeDbFilePath);
      if (needsMigration) {
        persistDb(memoryDb);
      }
      return memoryDb;
    }
  }
  memoryDb = createInitialDb();
  persistDb(memoryDb);
  return memoryDb;
}

export function mutateDb<T>(mutator: (db: ArenaDatabase) => T): T {
  const db = getDb();
  const result = mutator(db);
  persistDb(db);
  return result;
}

export function appendAuditLog(
  db: ArenaDatabase,
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>,
): AuditLogRecord {
  const record: AuditLogRecord = {
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(record);
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
  return record;
}

export function resetCurriculumToSeed(): void {
  mutateDb((db) => {
    const seed = buildEmptyCurriculumWithEnglishTermExams();
    db.grades = seed.grades;
    db.subjectCategories = seed.subjectCategories;
    db.subjects = seed.subjects;
    db.subjectImages = seed.subjectImages;
    db.exams = seed.exams;
    db.pdfImportJobs = seed.pdfImportJobs;
  });
}

export function findQuestionLocation(
  db: ArenaDatabase,
  questionId: string,
): { subject: SubjectEntity; unit: SubjectEntity['units'][number]; question: QuestionEntity } | null {
  for (const subject of db.subjects) {
    for (const unit of subject.units) {
      const question = unit.questions.find((q) => q.id === questionId);
      if (question) {
        return { subject, unit, question };
      }
    }
  }
  return null;
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
