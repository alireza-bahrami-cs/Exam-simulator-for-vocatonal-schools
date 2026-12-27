import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  AdminReportResponse,
  AdminStudentSummary,
  AnswerValue,
  AttemptAnswerDetail,
  Difficulty,
  ExamAttemptRecord,
  ExamDefinition,
  ExamMode,
  ExamScope,
  GradeEntity,
  PublicQuestion,
  QuestionEntity,
  StructureType,
  SubjectCategory,
  SubjectCategoryEntity,
  SubjectEntity,
  SubjectImageRecord,
  SubjectSummaryDTO,
  SubjectUnit,
  UserPublicProfile,
} from './src/types/arena';
import {
  DESCRIPTIVE_CORRECT_MESSAGE,
  DESCRIPTIVE_WRONG_MESSAGE,
  gradeAnswer,
  isAnswered,
  normalizePersonName,
  shuffleStrings,
  validateQuestionShape,
} from './src/lib/evaluate';
import { getTehranDateKey } from './src/lib/format';
import {
  attachAuth,
  clearSessionCookie,
  createRateLimiter,
  createSessionToken,
  destroySessionToken,
  hasAdminAccountClaimed,
  hashPassword,
  isAdminEnvPasscodeConfigured,
  readRequestToken,
  requireAdmin,
  requireAuth,
  safeEqualStrings,
  setSessionCookie,
  verifyCsrfForCookies,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import {
  buildAnalyticsOverview,
  computeStreakDays,
  pickAdaptiveQuestion,
  selectNextAdaptiveDifficulty,
} from './server/smart';
import {
  appendAuditLog,
  findQuestionLocation,
  getDb,
  mutateDb,
  resetCurriculumToSeed,
  UPLOADS_DIR,
  type ArenaDatabase,
  type UserRecord,
} from './server/store';
import { registerV4Routes } from './server/v4Routes';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB strict upload limit

const app = express();
app.set('trust proxy', 1);
const defaultJsonParser = express.json({ limit: '4mb' });
app.use((req, res, next) => {
  // Allow /api/admin/pdf-imports endpoints to use their own 16mb JSON parser
  if (req.method === 'POST' && req.path.startsWith('/api/admin/pdf-imports')) {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});
app.use(verifyCsrfForCookies);
app.use(attachAuth);

// Security header for uploaded/static assets
app.use('/assets', (_req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Serve validated custom uploaded subject images safely
app.get('/api/uploads/:fileName', (req, res) => {
  const fileName = String(req.params.fileName ?? '');
  if (!/^[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/.test(fileName)) {
    res.status(400).json({ error: 'نام فایل نامعتبر است.' });
    return;
  }
  const safePath = path.resolve(UPLOADS_DIR, fileName);
  if (!safePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'تصویر یافت نشد.' });
    return;
  }
  const ext = path.extname(fileName).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(safePath).pipe(res);
});

// --- Helpers ---
function toPublicUser(user: UserRecord): UserPublicProfile {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    isGuest: user.isGuest,
    gradeId: user.gradeId,
    identityLocked: Boolean(user.identityLocked),
    deviceBound: Boolean(user.deviceIdHash),
    streakCount: user.streakCount,
    bestStreak: user.bestStreak,
    lastActiveDate: user.lastActiveDate,
    createdAt: user.createdAt,
  };
}

function toPublicQuestion(q: QuestionEntity, matchingChoices?: string[]): PublicQuestion {
  return {
    id: q.id,
    type: q.type,
    text: q.text,
    options: q.options,
    difficulty: q.difficulty,
    points: q.points,
    tags: q.tags ?? [],
    ...(q.type === 'matching' ? { matchingChoices: matchingChoices ?? q.correct.map(String) } : {}),
    ...(q.imageUrls?.length ? { imageUrls: q.imageUrls } : {}),
  };
}

function cloneQuestionSnapshot(q: QuestionEntity): QuestionEntity {
  return JSON.parse(JSON.stringify(q)) as QuestionEntity;
}

function sanitizeAttemptForClient(db: ArenaDatabase, attempt: ExamAttemptRecord) {
  const isSubmitted = attempt.status === 'submitted';
  const questions: PublicQuestion[] = attempt.questionIds
    .map((qId) => {
      const snap = attempt.questionSnapshots?.[qId];
      const loc = snap ? null : findQuestionLocation(db, qId);
      const source = snap ?? loc?.question;
      if (!source) return null;
      return toPublicQuestion(source, attempt.matchingChoices[qId]);
    })
    .filter((q): q is PublicQuestion => q !== null);

  // Never expose questionSnapshots (answer keys!) to client endpoints
  const { questionSnapshots: _omitted, ...safeAttempt } = attempt;
  void _omitted;

  return {
    ...safeAttempt,
    questions,
    details: isSubmitted ? attempt.details : [],
    checkedPractice: attempt.mode === 'simulator' ? {} : attempt.checkedPractice,
  };
}

function buildSubjectSummary(db: ArenaDatabase, subject: SubjectEntity, userId: string | null): SubjectSummaryDTO {
  const userAttempts = userId
    ? db.attempts.filter(
        (a) =>
          a.userId === userId &&
          a.subjectId === subject.id &&
          a.status === 'submitted' &&
          a.mode !== 'mistakes_review',
      )
    : [];

  const publishedUnits = subject.units.filter((u) => u.isPublished);
  const units = publishedUnits.map((u) => {
    const uAttempts = userAttempts
      .filter((a) => a.unitId === u.id)
      .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''));
    const bestPercent = uAttempts.length > 0 ? Math.max(...uAttempts.map((a) => a.percent)) : null;
    const lastPercent = uAttempts[0]?.percent ?? null;
    const avg =
      uAttempts.length > 0
        ? Math.round(uAttempts.reduce((s, a) => s + a.percent, 0) / uAttempts.length)
        : 0;
    const masteryPercent = bestPercent !== null ? Math.round(bestPercent * 0.65 + avg * 0.35) : 0;
    const activeQCount = u.questions.filter((q) => q.isActive !== false).length;
    const status: 'empty' | 'not_started' | 'in_progress' | 'mastered' =
      activeQCount === 0
        ? 'empty'
        : uAttempts.length === 0
          ? 'not_started'
          : (bestPercent ?? 0) >= 80
            ? 'mastered'
            : 'in_progress';
    return {
      id: u.id,
      number: u.number,
      title: u.title,
      description: u.description,
      difficulty: u.difficulty,
      isPublished: u.isPublished,
      questionCount: activeQCount,
      attemptsCount: uAttempts.length,
      bestPercent,
      lastPercent,
      masteryPercent,
      lastActiveAt: uAttempts[0]?.submittedAt ?? null,
      status,
      hasLesson: Boolean(u.lesson),
    };
  });

  const populatedUnits = units.filter((u) => u.questionCount > 0);
  const masteredUnitCount = units.filter((u) => u.status === 'mastered').length;
  const compAttempts = userAttempts.filter((a) => a.scope === 'comprehensive');
  let masteryPercent = 0;
  if (populatedUnits.length > 0) {
    const avgUnits = Math.round(populatedUnits.reduce((s, u) => s + u.masteryPercent, 0) / populatedUnits.length);
    masteryPercent =
      compAttempts.length > 0
        ? Math.max(avgUnits, Math.max(...compAttempts.map((a) => a.percent)))
        : avgUnits;
  }

  const allSorted = [...userAttempts].sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''));
  const bestPercent = allSorted.length > 0 ? Math.max(...allSorted.map((a) => a.percent)) : null;
  const categoryEntity = db.subjectCategories.find((c) => c.id === subject.category);
  const exams = db.exams
    .filter((e) => e.isPublished && e.subjectId === subject.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    id: subject.id,
    gradeId: subject.gradeId,
    category: subject.category,
    categoryTitle: categoryEntity?.title ?? 'سایر دروس',
    structureType: subject.structureType,
    title: subject.title,
    description: subject.description,
    accentColor: subject.accentColor,
    icon: subject.icon,
    imageUrl: subject.imageUrl ?? null,
    defaultDurationMinutes: subject.defaultDurationMinutes,
    passScore: subject.passScore,
    isPublished: subject.isPublished,
    sortOrder: subject.sortOrder,
    questionCount: units.reduce((sum, u) => sum + u.questionCount, 0),
    unitCount: units.length,
    populatedUnitCount: populatedUnits.length,
    masteredUnitCount,
    attemptsCount: userAttempts.length,
    bestPercent,
    masteryPercent,
    lastActiveAt: allSorted[0]?.submittedAt ?? null,
    units,
    exams,
  };
}

function refreshUserStreak(db: ArenaDatabase, user: UserRecord) {
  const submitted = db.attempts.filter((a) => a.userId === user.id && a.status === 'submitted');
  const dailyCounts: Record<string, number> = {};
  for (const a of submitted) {
    const answered = a.correctCount + a.wrongCount;
    if (a.submittedDate) {
      dailyCounts[a.submittedDate] = (dailyCounts[a.submittedDate] ?? 0) + answered;
    }
  }
  const todayKey = getTehranDateKey();
  const streak = computeStreakDays(dailyCounts, todayKey);
  user.streakCount = streak;
  user.bestStreak = Math.max(user.bestStreak, streak);
  user.lastActiveDate = submitted.length > 0 ? todayKey : user.lastActiveDate;
  user.updatedAt = new Date().toISOString();
}

function sendAuthSuccess(req: AuthenticatedRequest, res: Response, user: UserRecord, token: string) {
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: toPublicUser(user),
    adminSetupRequired: !isAdminEnvPasscodeConfigured() && !hasAdminAccountClaimed(),
    envAdminEnabled: isAdminEnvPasscodeConfigured(),
  });
}

function ensureGuestOrUser(req: AuthenticatedRequest): { user: UserRecord; newToken: string | null } {
  if (req.authUser) return { user: req.authUser, newToken: null };
  const now = new Date().toISOString();
  const guestId = `guest-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const created = mutateDb((db) => {
    const user: UserRecord = {
      id: guestId,
      username: guestId,
      displayName: 'هنرجوی مهمان',
      passwordHash: '',
      role: 'student',
      isGuest: true,
      gradeId: null,
      streakCount: 0,
      bestStreak: 0,
      lastActiveDate: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    return user;
  });
  const newToken = createSessionToken(created.id);
  req.authUser = created;
  req.authToken = newToken;
  return { user: created, newToken };
}

function mergeGuestDataIntoUser(db: ArenaDatabase, guestId: string, targetUser: UserRecord) {
  if (guestId === targetUser.id) return;
  const guest = db.users.find((u) => u.id === guestId && u.isGuest);
  if (!guest) return;
  for (const a of db.attempts) {
    if (a.userId === guestId) a.userId = targetUser.id;
  }
  for (const w of db.wrongAnswers) {
    if (w.userId === guestId) {
      const exists = db.wrongAnswers.some((x) => x.userId === targetUser.id && x.questionId === w.questionId);
      if (!exists) w.userId = targetUser.id;
    }
  }
  db.wrongAnswers = db.wrongAnswers.filter((w) => w.userId !== guestId);
  if (!targetUser.gradeId && guest.gradeId) targetUser.gradeId = guest.gradeId;
  refreshUserStreak(db, targetUser);
}

function validateAndDetectImage(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12 || buffer.length > MAX_UPLOAD_BYTES) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

function deleteCustomUploadFile(imageUrl: string | null | undefined) {
  if (!imageUrl || !imageUrl.startsWith('/api/uploads/')) return;
  const fileName = imageUrl.replace('/api/uploads/', '');
  if (!/^[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/.test(fileName)) return;
  const fullPath = path.resolve(UPLOADS_DIR, fileName);
  if (fullPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore cleanup error
    }
  }
}

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40, keyPrefix: 'auth' });
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'login' });

// ==================== AUTH ROUTES ====================
app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.authUser ? toPublicUser(req.authUser) : null,
    adminSetupRequired: !isAdminEnvPasscodeConfigured() && !hasAdminAccountClaimed(),
    envAdminEnabled: isAdminEnvPasscodeConfigured(),
  });
});

app.post('/api/auth/guest', authLimiter, (req: AuthenticatedRequest, res) => {
  const { user, newToken } = ensureGuestOrUser(req);
  if (newToken) {
    sendAuthSuccess(req, res, user, newToken);
    return;
  }
  res.json({
    user: toPublicUser(user),
    adminSetupRequired: !isAdminEnvPasscodeConfigured() && !hasAdminAccountClaimed(),
    envAdminEnabled: isAdminEnvPasscodeConfigured(),
  });
});

app.post('/api/auth/register', authLimiter, (req: AuthenticatedRequest, res) => {
  const username = String(req.body?.username ?? '').trim().toLowerCase();
  const displayName = String(req.body?.displayName ?? '').trim().replace(/\s+/g, ' ');
  const password = String(req.body?.password ?? '');
  const gradeId = req.body?.gradeId ? String(req.body.gradeId) : null;

  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    res.status(400).json({ error: 'نام کاربری باید بین ۳ تا ۳۲ حرف انگلیسی، عدد یا زیرخط باشد.' });
    return;
  }
  if (displayName.length < 2 || displayName.length > 60) {
    res.status(400).json({ error: 'نام و نام خانوادگی را به‌درستی وارد کنید.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
    return;
  }

  const existing = getDb().users.find((u) => u.username === username);
  if (existing) {
    res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است.' });
    return;
  }
  const normDisplay = normalizePersonName(displayName);
  const dupName = getDb().users.find(
    (u) =>
      !u.isGuest &&
      u.role === 'student' &&
      (u.normalizedDisplayName || normalizePersonName(u.displayName)) === normDisplay,
  );
  if (dupName) {
    res.status(409).json({ error: 'این نام و نام خانوادگی قبلاً ثبت شده است.' });
    return;
  }

  const guestId = req.authUser?.isGuest ? req.authUser.id : null;
  const now = new Date().toISOString();
  const user = mutateDb((db) => {
    const newUser: UserRecord = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      username,
      displayName,
      normalizedDisplayName: normDisplay,
      identityLocked: true,
      passwordHash: hashPassword(password),
      role: 'student',
      isGuest: false,
      gradeId,
      streakCount: 0,
      bestStreak: 0,
      lastActiveDate: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newUser);
    if (guestId) {
      mergeGuestDataIntoUser(db, guestId, newUser);
    }
    appendAuditLog(db, {
      action: 'student_register',
      actorUserId: newUser.id,
      actorName: displayName,
      targetType: 'user',
      targetId: newUser.id,
      summary: `ثبت‌نام هنرجو «${displayName}» (${username}).`,
    });
    return newUser;
  });

  const token = createSessionToken(user.id);
  sendAuthSuccess(req, res, user, token);
});

app.post('/api/auth/login', loginLimiter, (req: AuthenticatedRequest, res) => {
  const username = String(req.body?.username ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const mode = req.body?.mode === 'admin' ? 'admin' : 'student';

  if (mode === 'admin' && isAdminEnvPasscodeConfigured()) {
    const expected = process.env.ADMIN_PASSCODE!.trim();
    if (!safeEqualStrings(expected, password)) {
      res.status(401).json({ error: 'رمز مدیریت نادرست است.' });
      return;
    }
    const adminUser = mutateDb((db) => {
      let existing = db.users.find((u) => u.role === 'admin' && u.username === 'admin');
      if (!existing) {
        const now = new Date().toISOString();
        existing = {
          id: 'admin-env',
          username: 'admin',
          displayName: 'مدیر هنرستان پویندگان',
          passwordHash: '',
          role: 'admin',
          isGuest: false,
          gradeId: '10',
          streakCount: 0,
          bestStreak: 0,
          lastActiveDate: null,
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(existing);
      }
      return existing;
    });
    const token = createSessionToken(adminUser.id);
    sendAuthSuccess(req, res, adminUser, token);
    return;
  }

  const found = getDb().users.find((u) => u.username === username && !u.isGuest);
  if (!found || !found.passwordHash || !verifyPassword(password, found.passwordHash)) {
    res.status(401).json({ error: 'نام کاربری یا رمز عبور نادرست است.' });
    return;
  }
  if (mode === 'admin' && found.role !== 'admin') {
    res.status(403).json({ error: 'این حساب دسترسی مدیریت ندارد.' });
    return;
  }

  const guestId = req.authUser?.isGuest ? req.authUser.id : null;
  if (guestId && found.role === 'student') {
    mutateDb((db) => {
      const target = db.users.find((u) => u.id === found.id);
      if (target) mergeGuestDataIntoUser(db, guestId, target);
    });
  }

  const token = createSessionToken(found.id);
  const refreshed = getDb().users.find((u) => u.id === found.id)!;
  sendAuthSuccess(req, res, refreshed, token);
});

app.post('/api/auth/admin/claim', loginLimiter, (req: AuthenticatedRequest, res) => {
  if (isAdminEnvPasscodeConfigured()) {
    res.status(403).json({ error: 'رمز مدیریت از طریق تنظیمات سرور فعال است.' });
    return;
  }
  if (hasAdminAccountClaimed()) {
    res.status(409).json({ error: 'حساب مدیر قبلاً ایجاد شده است. لطفاً وارد شوید.' });
    return;
  }
  const username = String(req.body?.username ?? 'admin').trim().toLowerCase();
  const displayName = String(req.body?.displayName ?? 'مدیر سامانه پویندگان').trim();
  const password = String(req.body?.password ?? '');
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    res.status(400).json({ error: 'نام کاربری مدیر نامعتبر است.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'رمز مدیریت باید حداقل ۸ کاراکتر باشد.' });
    return;
  }
  const admin = mutateDb((db) => {
    const now = new Date().toISOString();
    const record: UserRecord = {
      id: `admin-${Date.now()}`,
      username,
      displayName: displayName || 'مدیر سامانه پویندگان',
      passwordHash: hashPassword(password),
      role: 'admin',
      isGuest: false,
      gradeId: '10',
      streakCount: 0,
      bestStreak: 0,
      lastActiveDate: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(record);
    return record;
  });
  const token = createSessionToken(admin.id);
  sendAuthSuccess(req, res, admin, token);
});

app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
  const { token } = readRequestToken(req);
  if (token) destroySessionToken(token);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.patch('/api/profile/grade', (req: AuthenticatedRequest, res) => {
  const gradeId = String(req.body?.gradeId ?? '');
  const grade = getDb().grades.find((g) => g.id === gradeId && g.isPublished);
  if (!grade) {
    res.status(400).json({ error: 'پایه تحصیلی معتبر نیست.' });
    return;
  }
  const { user, newToken } = ensureGuestOrUser(req);
  mutateDb((db) => {
    const u = db.users.find((x) => x.id === user.id);
    if (u) {
      u.gradeId = gradeId;
      u.updatedAt = new Date().toISOString();
    }
  });
  const updated = getDb().users.find((x) => x.id === user.id)!;
  if (newToken) setSessionCookie(req, res, newToken);
  res.json({ user: toPublicUser(updated), ...(newToken ? { token: newToken } : {}) });
});

// ==================== PUBLIC CURRICULUM ROUTES ====================
app.get('/api/categories', (_req, res) => {
  const categories = [...getDb().subjectCategories]
    .filter((c) => c.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  res.json({ categories });
});

app.get('/api/grades', (_req, res) => {
  const db = getDb();
  const grades = db.grades
    .filter((g) => g.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => {
      const gSubjects = db.subjects.filter((s) => s.isPublished && s.gradeId === g.id);
      return {
        ...g,
        subjectCount: gSubjects.length,
        questionCount: gSubjects.reduce(
          (sum, s) =>
            sum + s.units.reduce((us, u) => us + (u.isPublished ? u.questions.filter((q) => q.isActive !== false).length : 0), 0),
          0,
        ),
        categoriesCount: new Set(gSubjects.map((s) => s.category)).size,
      };
    });
  res.json({ grades });
});

app.get('/api/subjects', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const gradeId = req.query.gradeId ? String(req.query.gradeId) : null;
  const category = req.query.category ? String(req.query.category) : null;
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
  const userId = req.authUser?.id ?? null;

  let list = db.subjects.filter((s) => s.isPublished);
  if (gradeId) list = list.filter((s) => s.gradeId === gradeId);
  if (category && category !== 'all') list = list.filter((s) => s.category === category);
  if (search) {
    list = list.filter(
      (s) =>
        s.title.toLowerCase().includes(search) ||
        s.description.toLowerCase().includes(search) ||
        s.units.some((u) => u.title.toLowerCase().includes(search)),
    );
  }
  list.sort((a, b) => a.sortOrder - b.sortOrder);

  res.json({
    subjects: list.map((s) => buildSubjectSummary(db, s, userId)),
  });
});

app.get('/api/subjects/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const subject = db.subjects.find((s) => s.id === req.params.id && s.isPublished);
  if (!subject) {
    res.status(404).json({ error: 'درس مورد نظر یافت نشد.' });
    return;
  }
  const siblings = db.subjects
    .filter((s) => s.isPublished && s.gradeId === subject.gradeId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => {
      const cat = db.subjectCategories.find((c) => c.id === s.category);
      return {
        id: s.id,
        title: s.title,
        category: s.category,
        categoryTitle: cat?.title ?? '',
        structureType: s.structureType,
      };
    });
  res.json({
    subject: buildSubjectSummary(db, subject, req.authUser?.id ?? null),
    siblings,
  });
});

app.get('/api/subjects/:id/units/:unitId/lesson', (req, res) => {
  const db = getDb();
  const subject = db.subjects.find((s) => s.id === req.params.id && s.isPublished);
  const unit = subject?.units.find((u) => u.id === req.params.unitId && u.isPublished);
  if (!subject || !unit || !unit.lesson) {
    res.status(404).json({ error: 'درس‌نامه‌ای برای این بخش ثبت نشده است.' });
    return;
  }
  res.json({
    subjectTitle: subject.title,
    unitTitle: unit.title,
    lesson: unit.lesson,
  });
});

// ==================== SECURE QUIZ ENGINE ====================
app.get('/api/exams/active', (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.json({ attempt: null });
    return;
  }
  const db = getDb();
  const active = db.attempts.find((a) => a.userId === req.authUser!.id && a.status === 'in_progress');
  res.json({ attempt: active ? sanitizeAttemptForClient(db, active) : null });
});

app.post('/api/exams/start', (req: AuthenticatedRequest, res) => {
  const { user, newToken } = ensureGuestOrUser(req);
  const modeRaw = String(req.body?.mode ?? 'practice');
  const mode: ExamMode =
    modeRaw === 'simulator' || modeRaw === 'adaptive' || modeRaw === 'mistakes_review'
      ? modeRaw
      : 'practice';
  const scopeRaw = String(req.body?.scope ?? 'unit');
  const scope: ExamScope =
    scopeRaw === 'comprehensive' || scopeRaw === 'mistakes' || scopeRaw === 'smart'
      ? scopeRaw
      : 'unit';
  const subjectId = req.body?.subjectId ? String(req.body.subjectId) : '';
  const unitId = req.body?.unitId ? String(req.body.unitId) : null;
  const examId = req.body?.examId ? String(req.body.examId) : null;
  const requestedCount = Math.min(60, Math.max(1, Number(req.body?.questionCount) || 12));

  const db = getDb();
  let selectedQuestions: QuestionEntity[] = [];
  let title = 'آزمون تمرینی';
  let gradeId = user.gradeId || '10';
  let category: SubjectCategory = 'specialized';
  let structureType: StructureType = 'module';
  let unitNumber: number | null = null;
  let unitTitle: string | null = null;
  let resolvedSubjectId = subjectId;
  let resolvedSubjectTitle = 'آزمون';
  let resolvedUnitId = unitId;
  let resolvedMode: ExamMode = mode;
  let resolvedScope: ExamScope = scope;
  let passScore = 60;
  let durationLimitSeconds: number | null = null;
  let adaptiveDifficulty: Difficulty | undefined;

  if (examId) {
    const examDef = db.exams.find((e) => e.id === examId && e.isPublished);
    if (!examDef) {
      res.status(404).json({ error: 'آزمون انتخاب‌شده یافت نشد.' });
      return;
    }
    const subject = db.subjects.find((s) => s.id === examDef.subjectId && s.isPublished);
    if (!subject) {
      res.status(404).json({ error: 'درس مربوط به این آزمون یافت نشد.' });
      return;
    }
    gradeId = subject.gradeId;
    category = subject.category;
    structureType = subject.structureType;
    resolvedSubjectId = subject.id;
    resolvedSubjectTitle = subject.title;
    resolvedUnitId = examDef.unitId;
    resolvedMode = examDef.mode;
    resolvedScope = examDef.scope;
    passScore = subject.passScore;
    title = examDef.title;

    if (examDef.unitId) {
      const u = subject.units.find((x) => x.id === examDef.unitId);
      if (u) {
        unitNumber = u.number;
        unitTitle = u.title;
      }
    }

    if (examDef.questionIds && examDef.questionIds.length > 0) {
      selectedQuestions = examDef.questionIds
        .map((qId) => findQuestionLocation(db, qId)?.question)
        .filter((q): q is QuestionEntity => Boolean(q) && q!.isActive !== false);
    } else {
      const pool = (
        examDef.unitId
          ? (subject.units.find((u) => u.id === examDef.unitId)?.questions ?? [])
          : subject.units.filter((u) => u.isPublished).flatMap((u) => u.questions)
      ).filter((q) => q.isActive !== false);
      selectedQuestions = pool.slice(0, examDef.questionCount || requestedCount);
    }
    if (selectedQuestions.length === 0) {
      res.status(400).json({ error: 'در حال حاضر سؤال فعالی در این آزمون وجود ندارد.' });
      return;
    }
    durationLimitSeconds =
      examDef.mode === 'simulator' ? Math.round(Math.max(3, examDef.durationMinutes || 30) * 60) : null;
  } else if (scope === 'mistakes' || mode === 'mistakes_review') {
    const userMistakes = db.wrongAnswers.filter(
      (w) => w.userId === user.id && !w.isResolved && (!subjectId || w.subjectId === subjectId),
    );
    selectedQuestions = userMistakes
      .map((m) => m.questionSnapshot ?? findQuestionLocation(db, m.questionId)?.question)
      .filter((q): q is QuestionEntity => Boolean(q))
      .slice(0, requestedCount);
    if (selectedQuestions.length === 0) {
      res.status(400).json({ error: 'در حال حاضر سؤالی در صف مرور هوشمند شما وجود ندارد.' });
      return;
    }
    title = 'مرور هوشمند';
    resolvedSubjectId = subjectId || 'mistakes-bank';
    resolvedSubjectTitle = 'مرور هوشمند';
    gradeId = userMistakes[0].gradeId;
    durationLimitSeconds = null;
  } else {
    const subject = db.subjects.find((s) => s.id === subjectId && s.isPublished);
    if (!subject) {
      res.status(404).json({ error: 'درس انتخاب‌شده یافت نشد.' });
      return;
    }
    gradeId = subject.gradeId;
    category = subject.category;
    structureType = subject.structureType;
    resolvedSubjectTitle = subject.title;
    passScore = subject.passScore;

    if (scope === 'comprehensive') {
      const pool = subject.units
        .filter((u) => u.isPublished)
        .flatMap((u) => u.questions.filter((q) => q.isActive !== false));
      if (pool.length === 0) {
        res.status(400).json({ error: 'هنوز سؤالی در این درس ثبت نشده است.' });
        return;
      }
      const copy = [...pool];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      selectedQuestions = copy.slice(0, Math.min(requestedCount, 20));
      title = `آزمون جامع ${subject.title}`;
      durationLimitSeconds = Math.round(
        (Number(req.body?.durationMinutes) || Math.max(6, selectedQuestions.length * 1.2)) * 60,
      );
    } else {
      const unit = subject.units.find((u) => u.id === unitId && u.isPublished);
      if (!unit) {
        res.status(404).json({ error: 'پودمان یا فصل انتخاب‌شده یافت نشد.' });
        return;
      }
      const activePool = unit.questions.filter((q) => q.isActive !== false);
      if (activePool.length === 0) {
        res.status(400).json({ error: 'هنوز سؤال فعالی در این بخش ثبت نشده است.' });
        return;
      }
      unitNumber = unit.number;
      unitTitle = unit.title;
      if (mode === 'adaptive') {
        adaptiveDifficulty = 'easy';
        const first = pickAdaptiveQuestion(activePool, new Set(), adaptiveDifficulty);
        selectedQuestions = first ? [first] : [];
        title = `آزمون تطبیقی · ${unit.title}`;
      } else {
        selectedQuestions = [...activePool];
        title = `${mode === 'simulator' ? 'آزمون شبیه‌ساز' : 'آزمون تمرینی'} · ${unit.title}`;
      }
      if (mode === 'simulator') {
        const mins = Number(req.body?.durationMinutes) || subject.defaultDurationMinutes || 10;
        durationLimitSeconds = Math.round(Math.max(3, mins) * 60);
      }
    }
  }

  const matchingChoices: Record<string, string[]> = {};
  const questionSnapshots: Record<string, QuestionEntity> = {};
  for (const q of selectedQuestions) {
    questionSnapshots[q.id] = cloneQuestionSnapshot(q);
    if (q.type === 'matching') {
      matchingChoices[q.id] = shuffleStrings(q.correct.map(String));
    }
  }

  const attempt: ExamAttemptRecord = {
    id: `att-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    userId: user.id,
    studentNameSnapshot: user.displayName,
    examDefinitionId: examId,
    gradeId,
    subjectId: resolvedSubjectId,
    subjectTitle: resolvedSubjectTitle,
    category,
    structureType,
    unitId: resolvedUnitId,
    unitNumber,
    unitTitle,
    title,
    mode: resolvedMode,
    scope: resolvedScope,
    status: 'in_progress',
    questionIds: selectedQuestions.map((q) => q.id),
    questionSnapshots,
    adaptiveDifficulty,
    answers: {},
    checkedPractice: {},
    flaggedIds: [],
    currentIndex: 0,
    matchingChoices,
    reviewMovedIds: [],
    startedAt: new Date().toISOString(),
    submittedAt: null,
    submittedDate: null,
    durationLimitSeconds,
    durationSeconds: 0,
    passScore,
    score: 0,
    maxScore: 0,
    percent: 0,
    correctCount: 0,
    wrongCount: 0,
    unansweredCount: 0,
    totalCount: selectedQuestions.length,
    passed: false,
    details: [],
  };

  mutateDb((d) => {
    d.attempts = d.attempts.filter((a) => !(a.userId === user.id && a.status === 'in_progress'));
    d.attempts.unshift(attempt);
  });

  if (newToken) setSessionCookie(req, res, newToken);
  res.status(201).json({
    attempt: sanitizeAttemptForClient(getDb(), attempt),
    ...(newToken ? { token: newToken } : {}),
  });
});

app.get('/api/exams/:attemptId', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const attempt = db.attempts.find((a) => a.id === req.params.attemptId && a.userId === req.authUser!.id);
  if (!attempt) {
    res.status(404).json({ error: 'آزمون مورد نظر یافت نشد.' });
    return;
  }
  res.json({ attempt: sanitizeAttemptForClient(db, attempt) });
});

app.put('/api/exams/:attemptId/answer', requireAuth, (req: AuthenticatedRequest, res) => {
  const questionId = req.body?.questionId ? String(req.body.questionId) : null;
  const hasAnswerField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'answer');
  const answer: AnswerValue = hasAnswerField ? req.body.answer : undefined;
  const flaggedIds = Array.isArray(req.body?.flaggedIds) ? req.body.flaggedIds.map(String) : null;
  const currentIndex = typeof req.body?.currentIndex === 'number' ? req.body.currentIndex : null;

  if (typeof answer === 'string' && answer.length > 4000) {
    res.status(400).json({ error: 'طول پاسخ بیش از حد مجاز است.' });
    return;
  }

  const updated = mutateDb((db) => {
    const attempt = db.attempts.find((a) => a.id === req.params.attemptId && a.userId === req.authUser!.id);
    if (!attempt || attempt.status !== 'in_progress') return null;

    if (questionId && hasAnswerField && attempt.questionIds.includes(questionId)) {
      if (!attempt.checkedPractice[questionId]) {
        attempt.answers[questionId] = answer;
      }
    }
    if (flaggedIds) {
      attempt.flaggedIds = flaggedIds.filter((id: string) => attempt.questionIds.includes(id));
    }
    if (currentIndex !== null && currentIndex >= 0 && currentIndex < attempt.questionIds.length) {
      attempt.currentIndex = currentIndex;
    }
    return attempt;
  });

  if (!updated) {
    res.status(404).json({ error: 'آزمون فعال یافت نشد یا قبلاً ثبت شده است.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/exams/:attemptId/check', requireAuth, (req: AuthenticatedRequest, res) => {
  const questionId = String(req.body?.questionId ?? '');
  const answer: AnswerValue = req.body?.answer ?? null;

  const result = mutateDb((db) => {
    const attempt = db.attempts.find((a) => a.id === req.params.attemptId && a.userId === req.authUser!.id);
    if (!attempt || attempt.status !== 'in_progress') {
      return { error: 'آزمون فعال یافت نشد.', status: 404 };
    }
    if (attempt.mode === 'simulator') {
      return { error: 'در آزمون شبیه‌ساز نمایش پاسخ پیش از تحویل مجاز نیست.', status: 403 };
    }
    if (!attempt.questionIds.includes(questionId)) {
      return { error: 'این سؤال در آزمون جاری وجود ندارد.', status: 400 };
    }
    if (attempt.checkedPractice[questionId]) {
      return { status: 200, feedback: attempt.checkedPractice[questionId], nextQuestion: null, attempt };
    }
    const loc = findQuestionLocation(db, questionId);
    const questionSource = attempt.questionSnapshots?.[questionId] ?? loc?.question;
    if (!questionSource) return { error: 'سؤال یافت نشد.', status: 404 };

    attempt.answers[questionId] = answer;
    const graded = gradeAnswer(questionSource, answer);
    const feedbackMessage = graded.isCorrect ? DESCRIPTIVE_CORRECT_MESSAGE : DESCRIPTIVE_WRONG_MESSAGE;
    let addedToReview = false;

    if (!graded.isCorrect && isAnswered(answer) && loc) {
      addedToReview = true;
      const nowIso = new Date().toISOString();
      const existingWrongIdx = db.wrongAnswers.findIndex(
        (w) => w.userId === attempt.userId && w.questionId === questionId,
      );
      if (existingWrongIdx !== -1) {
        const w = db.wrongAnswers[existingWrongIdx];
        w.wrongCount += 1;
        w.lastUserAnswer = answer;
        w.lastWrongAt = nowIso;
        w.isResolved = false;
        w.questionSnapshot = cloneQuestionSnapshot(questionSource);
        w.correctAnswer = graded.correctAnswer;
        w.acceptedAnswers = questionSource.acceptedAnswers ?? [];
      } else {
        db.wrongAnswers.unshift({
          id: `wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          userId: attempt.userId,
          questionId,
          gradeId: loc.subject.gradeId,
          subjectId: loc.subject.id,
          subjectTitle: loc.subject.title,
          structureType: loc.subject.structureType,
          unitId: loc.unit.id,
          unitNumber: loc.unit.number,
          unitTitle: loc.unit.title,
          question: toPublicQuestion(questionSource, attempt.matchingChoices[questionId]),
          questionSnapshot: cloneQuestionSnapshot(questionSource),
          lastUserAnswer: answer,
          correctAnswer: graded.correctAnswer,
          acceptedAnswers: questionSource.acceptedAnswers ?? [],
          explanation: questionSource.explanation,
          wrongCount: 1,
          lastWrongAt: nowIso,
          reviewHistory: [],
          isResolved: false,
        });
      }
      attempt.reviewMovedIds = Array.from(new Set([...(attempt.reviewMovedIds ?? []), questionId]));
    }

    const feedback = {
      questionId,
      isCorrect: graded.isCorrect,
      correctAnswer: graded.correctAnswer,
      explanation: questionSource.explanation,
      earned: graded.earned,
      maxPoints: Number(questionSource.points) || 1,
      message: questionSource.type === 'descriptive' ? feedbackMessage : undefined,
      addedToReview,
    };
    attempt.checkedPractice[questionId] = feedback;

    let nextQuestion: PublicQuestion | null = null;
    if (attempt.mode === 'adaptive' && attempt.unitId && attempt.questionIds.length < 6) {
      const subject = db.subjects.find((s) => s.id === attempt.subjectId);
      const unit = subject?.units.find((u) => u.id === attempt.unitId);
      if (unit) {
        const checks = Object.values(attempt.checkedPractice);
        const recent = checks.slice(-3);
        const acc = recent.length > 0 ? recent.filter((c) => c.isCorrect).length / recent.length : 0.5;
        const nextDiff = selectNextAdaptiveDifficulty(attempt.adaptiveDifficulty ?? 'easy', graded.isCorrect, acc);
        attempt.adaptiveDifficulty = nextDiff;
        const activePool = unit.questions.filter((q) => q.isActive !== false);
        const picked = pickAdaptiveQuestion(activePool, new Set(attempt.questionIds), nextDiff);
        if (picked) {
          attempt.questionIds.push(picked.id);
          attempt.questionSnapshots = {
            ...(attempt.questionSnapshots ?? {}),
            [picked.id]: cloneQuestionSnapshot(picked),
          };
          attempt.totalCount = attempt.questionIds.length;
          if (picked.type === 'matching') {
            attempt.matchingChoices[picked.id] = shuffleStrings(picked.correct.map(String));
          }
          nextQuestion = toPublicQuestion(picked, attempt.matchingChoices[picked.id]);
        }
      }
    }

    return { status: 200, feedback, nextQuestion, attempt };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    feedback: result.feedback,
    nextQuestion: result.nextQuestion,
    attempt: sanitizeAttemptForClient(getDb(), result.attempt),
  });
});

app.post('/api/exams/:attemptId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const clientAnswers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : null;

  const outcome = mutateDb((db) => {
    const attempt = db.attempts.find((a) => a.id === req.params.attemptId && a.userId === req.authUser!.id);
    if (!attempt) return { error: 'آزمون یافت نشد.', status: 404 };

    // Idempotent submission
    if (attempt.status === 'submitted') {
      const user = db.users.find((u) => u.id === attempt.userId)!;
      return { status: 200, attempt, user: toPublicUser(user) };
    }

    if (clientAnswers) {
      for (const qId of attempt.questionIds) {
        if (!attempt.checkedPractice[qId] && Object.prototype.hasOwnProperty.call(clientAnswers, qId)) {
          attempt.answers[qId] = clientAnswers[qId];
        }
      }
    }

    const now = new Date();
    const submittedAt = now.toISOString();
    const submittedDate = getTehranDateKey(now);
    const durationSeconds = Math.max(1, Math.round((now.getTime() - new Date(attempt.startedAt).getTime()) / 1000));

    let score = 0;
    let maxScore = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    const details: AttemptAnswerDetail[] = [];
    const reviewMovedIds = new Set<string>(attempt.reviewMovedIds ?? []);

    for (const qId of attempt.questionIds) {
      const snap = attempt.questionSnapshots?.[qId];
      const loc = findQuestionLocation(db, qId);
      const questionSource = snap ?? loc?.question;
      if (!questionSource) continue;

      const userAnswer = attempt.answers[qId] ?? null;
      const answered = isAnswered(userAnswer);
      const graded = gradeAnswer(questionSource, userAnswer);
      const pts = Number(questionSource.points) || 1;
      maxScore += pts;
      score += graded.earned;

      if (!answered) {
        unansweredCount += 1;
      } else if (graded.isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }

      const feedbackMessage =
        answered || attempt.mode === 'simulator'
          ? graded.isCorrect
            ? DESCRIPTIVE_CORRECT_MESSAGE
            : DESCRIPTIVE_WRONG_MESSAGE
          : undefined;

      details.push({
        questionId: qId,
        userAnswer,
        correctAnswer: graded.correctAnswer,
        acceptedAnswers: questionSource.acceptedAnswers ?? [],
        isCorrect: graded.isCorrect,
        earned: graded.earned,
        maxPoints: pts,
        explanation: questionSource.explanation,
        questionText: questionSource.text,
        questionType: questionSource.type,
        questionOptions: questionSource.options,
        questionImages: questionSource.imageUrls,
        difficulty: questionSource.difficulty,
        unitId: loc?.unit.id ?? attempt.unitId,
        unitTitle: loc?.unit.title ?? attempt.unitTitle,
        feedbackMessage: questionSource.type === 'descriptive' ? feedbackMessage : undefined,
      });

      const existingWrongIdx = db.wrongAnswers.findIndex(
        (w) => w.userId === attempt.userId && w.questionId === qId,
      );
      if (graded.isCorrect && answered) {
        if (existingWrongIdx !== -1) {
          const w = db.wrongAnswers[existingWrongIdx];
          w.isResolved = true;
          w.resolvedAt = submittedAt;
        }
      } else if (answered || attempt.mode === 'simulator') {
        reviewMovedIds.add(qId);
        if (existingWrongIdx !== -1) {
          const w = db.wrongAnswers[existingWrongIdx];
          w.wrongCount += 1;
          w.lastUserAnswer = userAnswer;
          w.lastWrongAt = submittedAt;
          w.isResolved = false;
          w.resolvedAt = null;
          w.questionSnapshot = cloneQuestionSnapshot(questionSource);
          w.correctAnswer = graded.correctAnswer;
          w.acceptedAnswers = questionSource.acceptedAnswers ?? [];
        } else {
          db.wrongAnswers.unshift({
            id: `wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            userId: attempt.userId,
            questionId: qId,
            gradeId: loc?.subject.gradeId ?? attempt.gradeId,
            subjectId: loc?.subject.id ?? attempt.subjectId,
            subjectTitle: loc?.subject.title ?? attempt.subjectTitle,
            structureType: loc?.subject.structureType ?? attempt.structureType,
            unitId: loc?.unit.id ?? attempt.unitId,
            unitNumber: loc?.unit.number ?? attempt.unitNumber,
            unitTitle: loc?.unit.title ?? attempt.unitTitle,
            question: toPublicQuestion(questionSource, attempt.matchingChoices[qId]),
            questionSnapshot: cloneQuestionSnapshot(questionSource),
            lastUserAnswer: userAnswer,
            correctAnswer: graded.correctAnswer,
            acceptedAnswers: questionSource.acceptedAnswers ?? [],
            explanation: questionSource.explanation,
            wrongCount: 1,
            lastWrongAt: submittedAt,
            reviewHistory: [],
            isResolved: false,
          });
        }
      }
    }

    const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const passed = percent >= attempt.passScore;

    attempt.status = 'submitted';
    attempt.submittedAt = submittedAt;
    attempt.submittedDate = submittedDate;
    attempt.durationSeconds = durationSeconds;
    attempt.score = Math.round(score * 10) / 10;
    attempt.maxScore = Math.round(maxScore * 10) / 10;
    attempt.percent = percent;
    attempt.correctCount = correctCount;
    attempt.wrongCount = wrongCount;
    attempt.unansweredCount = unansweredCount;
    attempt.totalCount = details.length;
    attempt.passed = passed;
    attempt.details = details;
    attempt.reviewMovedIds = Array.from(reviewMovedIds);

    const user = db.users.find((u) => u.id === attempt.userId)!;
    refreshUserStreak(db, user);

    return { status: 200, attempt, user: toPublicUser(user) };
  });

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({
    attempt: sanitizeAttemptForClient(getDb(), outcome.attempt),
    user: outcome.user,
  });
});

// ==================== STUDENT HISTORY, MISTAKES & ANALYTICS ====================
app.get('/api/my-exams', (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.json({ attempts: [] });
    return;
  }
  const db = getDb();
  const gradeId = req.query.gradeId ? String(req.query.gradeId) : null;
  const attempts = db.attempts
    .filter(
      (a) =>
        a.userId === req.authUser!.id &&
        a.status === 'submitted' &&
        (!gradeId || a.gradeId === gradeId),
    )
    .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''))
    .slice(0, 60)
    .map((a) => sanitizeAttemptForClient(db, a));
  res.json({ attempts });
});

app.get('/api/mistakes', (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.json({ mistakes: [] });
    return;
  }
  const gradeId = req.query.gradeId ? String(req.query.gradeId) : null;
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  const mistakes = getDb()
    .wrongAnswers.filter(
      (w) =>
        w.userId === req.authUser!.id &&
        !w.isResolved &&
        (!gradeId || w.gradeId === gradeId) &&
        (!subjectId || w.subjectId === subjectId),
    )
    .sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt))
    .map(({ questionSnapshot: _snap, ...safe }) => {
      void _snap;
      return safe;
    });
  res.json({ mistakes });
});

app.delete('/api/mistakes/:questionId', requireAuth, (req: AuthenticatedRequest, res) => {
  mutateDb((db) => {
    db.wrongAnswers = db.wrongAnswers.filter(
      (w) => !(w.userId === req.authUser!.id && w.questionId === req.params.questionId),
    );
  });
  res.json({ ok: true });
});

app.get('/api/analytics', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const gradeId = req.query.gradeId ? String(req.query.gradeId) : null;
  const userId = req.authUser?.id ?? null;
  const attempts = userId ? db.attempts.filter((a) => a.userId === userId) : [];
  const wrongAnswers = userId ? db.wrongAnswers.filter((w) => w.userId === userId) : [];
  const overview = buildAnalyticsOverview({
    gradeId,
    categories: db.subjectCategories,
    subjects: db.subjects,
    attempts,
    wrongAnswers,
    bestStreak: req.authUser?.bestStreak ?? 0,
  });
  res.json({ analytics: overview });
});

// ==================== ADMIN ROUTES (STRICTLY PROTECTED BY requireAdmin) ====================
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({
    grades: [...db.grades].sort((a, b) => a.sortOrder - b.sortOrder),
    categories: [...db.subjectCategories].sort((a, b) => a.sortOrder - b.sortOrder),
    subjects: [...db.subjects].sort((a, b) => a.sortOrder - b.sortOrder),
    subjectImages: db.subjectImages,
    exams: db.exams,
    stats: {
      totalUsers: db.users.filter((u) => !u.isGuest && u.role === 'student').length,
      totalAttempts: db.attempts.filter((a) => a.status === 'submitted').length,
      totalQuestions: db.subjects.reduce(
        (sum, s) => sum + s.units.reduce((us, u) => us + u.questions.length, 0),
        0,
      ),
    },
  });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const db = getDb();
  const submitted = db.attempts.filter((a) => a.status === 'submitted');
  const registered = db.users.filter((u) => !u.isGuest && u.role === 'student');
  const guests = db.users.filter((u) => u.isGuest);

  const avgScore =
    submitted.length > 0 ? Math.round(submitted.reduce((s, a) => s + a.percent, 0) / submitted.length) : 0;
  const passRate =
    submitted.length > 0
      ? Math.round((submitted.filter((a) => a.passed).length / submitted.length) * 100)
      : 0;

  const students: AdminStudentSummary[] = db.users
    .filter((u) => u.role === 'student')
    .map((u) => {
      const uAtt = submitted
        .filter((a) => a.userId === u.id)
        .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''));
      const answeredCount = uAtt.reduce((s, a) => s + a.correctCount + a.wrongCount, 0);
      const averagePercent =
        uAtt.length > 0 ? Math.round(uAtt.reduce((s, a) => s + a.percent, 0) / uAtt.length) : 0;
      const uPassRate =
        uAtt.length > 0 ? Math.round((uAtt.filter((a) => a.passed).length / uAtt.length) * 100) : 0;
      const uWrong = db.wrongAnswers.filter((w) => w.userId === u.id);
      const activeWrongCount = uWrong.filter((w) => !w.isResolved).length;
      const reviewAttemptsCount = uWrong.reduce((sum, w) => sum + (w.reviewHistory?.length ?? 0), 0);
      return {
        id: u.id,
        username: u.isGuest ? 'guest' : u.username,
        displayName: u.displayName,
        isGuest: u.isGuest,
        identityLocked: Boolean(u.identityLocked),
        deviceBound: Boolean(u.deviceIdHash),
        gradeId: u.gradeId,
        attemptsCount: uAtt.length,
        answeredCount,
        wrongCount: activeWrongCount,
        reviewAttemptsCount,
        averagePercent,
        passRate: uPassRate,
        lastActiveAt: uAtt[0]?.submittedAt ?? null,
      };
    })
    .filter((s) => !s.isGuest || s.attemptsCount > 0)
    .sort((a, b) => b.attemptsCount - a.attemptsCount);

  const subjectBreakdown = db.subjects.map((s) => {
    const sAtt = submitted.filter((a) => a.subjectId === s.id);
    return {
      subjectId: s.id,
      gradeId: s.gradeId,
      title: s.title,
      attemptsCount: sAtt.length,
      averagePercent:
        sAtt.length > 0 ? Math.round(sAtt.reduce((sum, a) => sum + a.percent, 0) / sAtt.length) : 0,
      questionCount: s.units.reduce((sum, u) => sum + u.questions.length, 0),
    };
  });

  const report: AdminReportResponse = {
    totalRegisteredStudents: registered.length,
    totalGuests: guests.length,
    totalSubmittedAttempts: submitted.length,
    averageScorePercent: avgScore,
    overallPassRate: passRate,
    subjectBreakdown,
    students,
  };
  res.json({ report });
});

// Admin Grades
app.post('/api/admin/grades', requireAdmin, (req, res) => {
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  if (!title) {
    res.status(400).json({ error: 'عنوان پایه الزامی است.' });
    return;
  }
  const grade = mutateDb((db) => {
    const id = String(req.body?.id ?? '').trim() || `grade-${Date.now()}`;
    const record: GradeEntity = {
      id,
      title,
      description,
      posterUrl: null,
      sortOrder: db.grades.length + 1,
      isPublished: true,
    };
    db.grades.push(record);
    return record;
  });
  res.status(201).json({ grade });
});

app.put('/api/admin/grades/:id', requireAdmin, (req, res) => {
  const updated = mutateDb((db) => {
    const g = db.grades.find((x) => x.id === req.params.id);
    if (!g) return null;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) g.title = req.body.title.trim();
    if (typeof req.body?.description === 'string') g.description = req.body.description.trim();
    if (typeof req.body?.isPublished === 'boolean') g.isPublished = req.body.isPublished;
    return g;
  });
  if (!updated) {
    res.status(404).json({ error: 'پایه یافت نشد.' });
    return;
  }
  res.json({ grade: updated });
});

// Admin Categories
app.post('/api/admin/categories', requireAdmin, (req, res) => {
  const title = String(req.body?.title ?? '').trim();
  const defaultStructureType: StructureType = req.body?.defaultStructureType === 'chapter' ? 'chapter' : 'module';
  if (!title) {
    res.status(400).json({ error: 'عنوان دسته‌بندی الزامی است.' });
    return;
  }
  const category = mutateDb((db) => {
    const rawSlug = String(req.body?.id ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');
    const id = rawSlug || `cat_${Date.now()}`;
    const record: SubjectCategoryEntity = {
      id,
      title,
      defaultStructureType,
      sortOrder: db.subjectCategories.length + 1,
      isPublished: true,
    };
    db.subjectCategories.push(record);
    return record;
  });
  res.status(201).json({ category });
});

app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const updated = mutateDb((db) => {
    const cat = db.subjectCategories.find((c) => c.id === req.params.id);
    if (!cat) return null;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) cat.title = req.body.title.trim();
    if (req.body?.defaultStructureType === 'module' || req.body?.defaultStructureType === 'chapter') {
      cat.defaultStructureType = req.body.defaultStructureType;
    }
    if (typeof req.body?.isPublished === 'boolean') cat.isPublished = req.body.isPublished;
    return cat;
  });
  if (!updated) {
    res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
    return;
  }
  res.json({ category: updated });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const used = db.subjects.some((s) => s.category === req.params.id);
  if (used) {
    res.status(409).json({ error: 'این دسته‌بندی به چند درس اختصاص داده شده است؛ ابتدا دسته آن دروس را تغییر دهید.' });
    return;
  }
  mutateDb((d) => {
    d.subjectCategories = d.subjectCategories.filter((c) => c.id !== req.params.id);
  });
  res.json({ ok: true });
});

// Admin Subjects
app.post('/api/admin/subjects', requireAdmin, (req, res) => {
  const gradeId = String(req.body?.gradeId ?? '10');
  const category = String(req.body?.category ?? 'specialized');
  const structureType: StructureType = req.body?.structureType === 'chapter' ? 'chapter' : 'module';
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const accentColor = String(req.body?.accentColor ?? '#2878C8');
  const defaultDurationMinutes = Math.max(3, Number(req.body?.defaultDurationMinutes) || 10);
  const unitCount = Math.max(0, Math.min(30, Number(req.body?.unitCount) || (structureType === 'module' ? 5 : 2)));
  const unitTitles: string[] = Array.isArray(req.body?.unitTitles) ? req.body.unitTitles : [];

  if (!title) {
    res.status(400).json({ error: 'عنوان درس نمی‌تواند خالی باشد.' });
    return;
  }
  if (!getDb().subjectCategories.some((c) => c.id === category)) {
    res.status(400).json({ error: 'دسته‌بندی درس معتبر نیست.' });
    return;
  }

  const subject = mutateDb((db) => {
    const id = `subj-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const units: SubjectUnit[] = Array.from({ length: unitCount }, (_, idx) => ({
      id: `${id}-${structureType === 'module' ? 'm' : 'ch'}${idx + 1}`,
      number: idx + 1,
      title:
        unitTitles[idx]?.trim() ||
        (structureType === 'module' ? `پودمان ${idx + 1}` : `فصل ${idx + 1}`),
      description: `آماده تکمیل بانک سؤال ${structureType === 'module' ? 'این پودمان' : 'این فصل'}.`,
      difficulty: idx < 2 ? 'easy' : idx < 4 ? 'medium' : 'hard',
      isPublished: true,
      questions: [],
    }));
    const record: SubjectEntity = {
      id,
      gradeId,
      category,
      structureType,
      title,
      description,
      accentColor,
      icon: (req.body?.icon as SubjectEntity['icon']) || (structureType === 'chapter' ? 'BookOpen' : 'MonitorCog'),
      imageUrl: null,
      defaultDurationMinutes,
      passScore: Math.max(40, Math.min(100, Number(req.body?.passScore) || 60)),
      isPublished: true,
      sortOrder: db.subjects.length + 1,
      units,
    };
    db.subjects.push(record);
    return record;
  });

  res.status(201).json({ subject });
});

app.put('/api/admin/subjects/:id', requireAdmin, (req, res) => {
  const updated = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.id);
    if (!subj) return null;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) subj.title = req.body.title.trim();
    if (typeof req.body?.description === 'string') subj.description = req.body.description.trim();
    if (typeof req.body?.gradeId === 'string' && db.grades.some((g) => g.id === req.body.gradeId)) {
      subj.gradeId = req.body.gradeId;
    }
    if (typeof req.body?.isPublished === 'boolean') subj.isPublished = req.body.isPublished;
    if (typeof req.body?.defaultDurationMinutes === 'number' && req.body.defaultDurationMinutes >= 3) {
      subj.defaultDurationMinutes = req.body.defaultDurationMinutes;
    }
    if (typeof req.body?.passScore === 'number' && req.body.passScore >= 40 && req.body.passScore <= 100) {
      subj.passScore = req.body.passScore;
    }
    if (typeof req.body?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accentColor)) {
      subj.accentColor = req.body.accentColor;
    }
    if (typeof req.body?.category === 'string' && db.subjectCategories.some((c) => c.id === req.body.category)) {
      subj.category = req.body.category;
    }
    if (req.body?.structureType === 'module' || req.body?.structureType === 'chapter') {
      subj.structureType = req.body.structureType;
    }
    return subj;
  });
  if (!updated) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }
  res.json({ subject: updated });
});

app.delete('/api/admin/subjects/:id', requireAdmin, (req, res) => {
  mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.id);
    if (subj) deleteCustomUploadFile(subj.imageUrl);
    db.subjects = db.subjects.filter((s) => s.id !== req.params.id);
    db.subjectImages = db.subjectImages.filter((i) => i.subjectId !== req.params.id);
    db.exams = db.exams.filter((e) => e.subjectId !== req.params.id);
  });
  res.json({ ok: true });
});

// Admin Subject Image Upload / Replace / Delete (strict MIME + magic bytes + 2MB limit)
app.post('/api/admin/subjects/:id/image', requireAdmin, (req: AuthenticatedRequest, res) => {
  const dataUrl = String(req.body?.dataUrl ?? '');
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'فرمت تصویر نامعتبر است. فقط PNG، JPG و WebP مجاز هستند.' });
    return;
  }
  const buffer = Buffer.from(match[2], 'base64');
  const detected = validateAndDetectImage(buffer);
  if (!detected) {
    res.status(400).json({ error: 'فایل تصویر معتبر نیست یا حجم آن بیش از ۲ مگابایت است.' });
    return;
  }

  const subjExists = getDb().subjects.some((s) => s.id === req.params.id);
  if (!subjExists) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }

  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const fileName = `subj-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${detected.ext}`;
  fs.writeFileSync(path.resolve(UPLOADS_DIR, fileName), buffer);
  const url = `/api/uploads/${fileName}`;

  const updated = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.id);
    if (!subj) return null;
    deleteCustomUploadFile(subj.imageUrl);
    subj.imageUrl = url;
    db.subjectImages = db.subjectImages.filter((i) => i.subjectId !== subj.id);
    const imgRecord: SubjectImageRecord = {
      id: `img-${Date.now()}`,
      subjectId: subj.id,
      url,
      fileName,
      mimeType: detected.mime,
      sizeBytes: buffer.length,
      isCustomUpload: true,
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.authUser?.id ?? null,
    };
    db.subjectImages.push(imgRecord);
    return { subject: subj, image: imgRecord };
  });

  if (!updated) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/admin/subjects/:id/image', requireAdmin, (req, res) => {
  const updated = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.id);
    if (!subj) return null;
    deleteCustomUploadFile(subj.imageUrl);
    subj.imageUrl = null;
    db.subjectImages = db.subjectImages.filter((i) => i.subjectId !== subj.id);
    return subj;
  });
  if (!updated) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }
  res.json({ subject: updated });
});

// Admin Units (Unlimited Modules / Chapters with Edit, Toggle, Reorder, Delete)
app.post('/api/admin/subjects/:subjectId/units', requireAdmin, (req, res) => {
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const difficulty: Difficulty =
    req.body?.difficulty === 'hard' || req.body?.difficulty === 'medium' ? req.body.difficulty : 'easy';
  if (!title) {
    res.status(400).json({ error: 'عنوان پودمان یا فصل الزامی است.' });
    return;
  }
  const unit = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    if (!subj) return null;
    const nextNum = subj.units.length + 1;
    const record: SubjectUnit = {
      id: `${subj.id}-${subj.structureType === 'module' ? 'm' : 'ch'}${Date.now()}`,
      number: nextNum,
      title,
      description,
      difficulty,
      isPublished: true,
      questions: [],
    };
    subj.units.push(record);
    return record;
  });
  if (!unit) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }
  res.status(201).json({ unit });
});

app.post('/api/admin/subjects/:subjectId/units/reorder', requireAdmin, (req, res) => {
  const unitIds = Array.isArray(req.body?.unitIds) ? req.body.unitIds.map(String) : [];
  const updated = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    if (!subj) return null;
    const map = new Map(subj.units.map((u) => [u.id, u]));
    const reordered: SubjectUnit[] = [];
    for (const id of unitIds) {
      const u = map.get(id);
      if (u) {
        reordered.push(u);
        map.delete(id);
      }
    }
    for (const rest of map.values()) reordered.push(rest);
    subj.units = reordered.map((u, idx) => ({ ...u, number: idx + 1 }));
    return subj.units;
  });
  if (!updated) {
    res.status(404).json({ error: 'درس یافت نشد.' });
    return;
  }
  res.json({ units: updated });
});

app.put('/api/admin/subjects/:subjectId/units/:unitId', requireAdmin, (req, res) => {
  const unit = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    const target = subj?.units.find((u) => u.id === req.params.unitId);
    if (!target) return null;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) target.title = req.body.title.trim();
    if (typeof req.body?.description === 'string') target.description = req.body.description.trim();
    if (typeof req.body?.isPublished === 'boolean') target.isPublished = req.body.isPublished;
    if (['easy', 'medium', 'hard'].includes(req.body?.difficulty)) target.difficulty = req.body.difficulty;
    return target;
  });
  if (!unit) {
    res.status(404).json({ error: 'پودمان یا فصل یافت نشد.' });
    return;
  }
  res.json({ unit });
});

app.delete('/api/admin/subjects/:subjectId/units/:unitId', requireAdmin, (req, res) => {
  mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    if (!subj) return;
    subj.units = subj.units
      .filter((u) => u.id !== req.params.unitId)
      .map((u, idx) => ({ ...u, number: idx + 1 }));
  });
  res.json({ ok: true });
});

// Admin Questions
app.post('/api/admin/subjects/:subjectId/units/:unitId/questions', requireAdmin, (req: AuthenticatedRequest, res) => {
  const acceptedAnswers = Array.isArray(req.body?.acceptedAnswers)
    ? req.body.acceptedAnswers.map((a: unknown) => String(a).trim()).filter(Boolean)
    : [];
  const input = {
    type: String(req.body?.type ?? 'mcq'),
    text: String(req.body?.text ?? '').trim(),
    options: Array.isArray(req.body?.options) ? req.body.options.map(String) : [],
    correct: Array.isArray(req.body?.correct) ? req.body.correct : [],
    acceptedAnswers,
    points: Number(req.body?.points) || 1,
  };
  const errs = validateQuestionShape(input);
  if (errs.length > 0) {
    res.status(400).json({ error: errs[0] });
    return;
  }
  const question = mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    const unit = subj?.units.find((u) => u.id === req.params.unitId);
    if (!unit) return null;
    const now = new Date().toISOString();
    const record: QuestionEntity = {
      id: `q-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type: input.type as QuestionEntity['type'],
      text: input.text,
      options: input.options,
      correct: input.correct,
      acceptedAnswers,
      explanation: String(req.body?.explanation ?? '').trim(),
      difficulty:
        req.body?.difficulty === 'hard' || req.body?.difficulty === 'medium' ? req.body.difficulty : 'easy',
      points: input.points,
      tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String).filter(Boolean) : [],
      examId: req.body?.examId ? String(req.body.examId) : null,
      isActive: typeof req.body?.isActive === 'boolean' ? req.body.isActive : true,
      revision: 1,
      updatedAt: now,
    };
    unit.questions.push(record);
    if (record.examId) {
      const ex = db.exams.find((e) => e.id === record.examId);
      if (ex && Array.isArray(ex.questionIds) && !ex.questionIds.includes(record.id)) {
        ex.questionIds.push(record.id);
        ex.questionCount = ex.questionIds.length;
      }
    }
    appendAuditLog(db, {
      action: 'question_create',
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.displayName ?? 'مدیر',
      targetType: 'question',
      targetId: record.id,
      summary: `افزودن سؤال جدید (${record.type}) در درس «${subj!.title}».`,
    });
    return record;
  });
  if (!question) {
    res.status(404).json({ error: 'پودمان یا فصل یافت نشد.' });
    return;
  }
  res.status(201).json({ question });
});

app.delete('/api/admin/subjects/:subjectId/units/:unitId/questions/:questionId', requireAdmin, (req: AuthenticatedRequest, res) => {
  mutateDb((db) => {
    const subj = db.subjects.find((s) => s.id === req.params.subjectId);
    const unit = subj?.units.find((u) => u.id === req.params.unitId);
    if (!unit) return;
    unit.questions = unit.questions.filter((q) => q.id !== req.params.questionId);
    appendAuditLog(db, {
      action: 'question_delete',
      actorUserId: req.authUser?.id ?? null,
      actorName: req.authUser?.displayName ?? 'مدیر',
      targetType: 'question',
      targetId: req.params.questionId,
      summary: `حذف سؤال در درس «${subj?.title ?? ''}».`,
    });
  });
  res.json({ ok: true });
});

// Admin Exams CRUD
app.post('/api/admin/exams', requireAdmin, (req, res) => {
  const subjectId = String(req.body?.subjectId ?? '');
  const title = String(req.body?.title ?? '').trim();
  const subj = getDb().subjects.find((s) => s.id === subjectId);
  if (!subj || !title) {
    res.status(400).json({ error: 'درس و عنوان آزمون الزامی است.' });
    return;
  }
  const exam = mutateDb((db) => {
    const record: ExamDefinition = {
      id: `exam-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      gradeId: subj.gradeId,
      subjectId: subj.id,
      unitId: req.body?.unitId ? String(req.body.unitId) : null,
      title,
      mode: req.body?.mode === 'practice' || req.body?.mode === 'adaptive' ? req.body.mode : 'simulator',
      scope: req.body?.unitId ? 'unit' : 'comprehensive',
      durationMinutes: Math.max(3, Number(req.body?.durationMinutes) || 12),
      questionCount: Math.max(1, Math.min(30, Number(req.body?.questionCount) || 10)),
      difficulty:
        req.body?.difficulty === 'easy' || req.body?.difficulty === 'medium' || req.body?.difficulty === 'hard'
          ? req.body.difficulty
          : 'mixed',
      isPublished: true,
      createdAt: new Date().toISOString(),
    };
    db.exams.unshift(record);
    return record;
  });
  res.status(201).json({ exam });
});

app.put('/api/admin/exams/:id', requireAdmin, (req, res) => {
  const updated = mutateDb((db) => {
    const ex = db.exams.find((e) => e.id === req.params.id);
    if (!ex) return null;
    if (typeof req.body?.isPublished === 'boolean') ex.isPublished = req.body.isPublished;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) ex.title = req.body.title.trim();
    if (typeof req.body?.durationMinutes === 'number' && req.body.durationMinutes >= 3) {
      ex.durationMinutes = req.body.durationMinutes;
    }
    return ex;
  });
  if (!updated) {
    res.status(404).json({ error: 'آزمون یافت نشد.' });
    return;
  }
  res.json({ exam: updated });
});

app.delete('/api/admin/exams/:id', requireAdmin, (req, res) => {
  mutateDb((db) => {
    db.exams = db.exams.filter((e) => e.id !== req.params.id);
  });
  res.json({ ok: true });
});

app.get('/api/admin/backup', requireAdmin, (_req, res) => {
  const db = getDb();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="pooyandegan-backup.json"');
  res.send(
    JSON.stringify(
      {
        version: db.version,
        exportedAt: new Date().toISOString(),
        grades: db.grades,
        subjectCategories: db.subjectCategories,
        subjects: db.subjects,
        subjectImages: db.subjectImages,
        exams: db.exams,
        users: db.users,
        attempts: db.attempts,
        wrongAnswers: db.wrongAnswers,
        pdfImportJobs: db.pdfImportJobs,
        auditLogs: db.auditLogs,
      },
      null,
      2,
    ),
  );
});

app.post('/api/admin/reset-seed', requireAdmin, (_req, res) => {
  resetCurriculumToSeed();
  res.json({ ok: true });
});

// Register v4 routes (Student Identity, Smart Review retry, PDF Import, Admin Question Edit & Student Controls)
registerV4Routes(app, { toPublicUser, mergeGuestDataIntoUser });

// Centralized Express error handler to avoid HTML stack trace leaks
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('API Error:', err.message);
  if (res.headersSent) return;
  res.status(500).json({ error: 'خطای داخلی سامانه رخ داد. لطفاً دوباره تلاش کنید.' });
});

// ==================== VITE / STATIC SERVING ====================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still emits WebSocket transport connect calls inside /@vite/client even when
    // hmr/ws are disabled. No-op only the socket connect so CSS helpers (updateStyle,
    // removeStyle, createHotContext) continue to work with zero WebSocket console errors.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'await wsTransport.connect(handlers);',
          'return;',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App not built');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pooyandegan Quiz Arena listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
