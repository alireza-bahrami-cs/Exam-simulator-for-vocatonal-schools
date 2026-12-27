import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Response } from 'express';
import type {
  AnswerValue,
  Difficulty,
  ExamDefinition,
  PdfImportDraftQuestion,
  PdfImportJob,
  QuestionEntity,
  QuestionType,
  ReviewAttemptHistoryItem,
  UserPublicProfile,
} from '../src/types/arena';
import {
  DESCRIPTIVE_CORRECT_MESSAGE,
  DESCRIPTIVE_WRONG_MESSAGE,
  gradeAnswer,
  isAnswered,
  normalizePersonName,
  validateQuestionShape,
} from '../src/lib/evaluate';
import {
  createRateLimiter,
  createSessionToken,
  hashDeviceId,
  requireAdmin,
  requireAuth,
  setDeviceCookie,
  setSessionCookie,
  type AuthenticatedRequest,
} from './auth';
import {
  extractPdfText,
  isValidPdfBuffer,
  MAX_PDF_BYTES,
  parseDraftQuestionsFromText,
  splitInlineAnswerKey,
} from './pdfImport';
import {
  appendAuditLog,
  findQuestionLocation,
  getDb,
  mutateDb,
  PRIVATE_PDFS_DIR,
  type UserRecord,
} from './store';

interface RegisterV4Options {
  toPublicUser: (u: UserRecord) => UserPublicProfile;
  mergeGuestDataIntoUser: (db: ReturnType<typeof getDb>, guestId: string, target: UserRecord) => void;
}

function parseBase64Pdf(dataUrlOrBase64: string): Buffer | null {
  const cleaned = String(dataUrlOrBase64 ?? '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^data:application\/pdf;base64,([A-Za-z0-9+/=\s]+)$/);
  const base64Part = match ? match[1].replace(/\s+/g, '') : cleaned.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Part)) return null;
  try {
    const buf = Buffer.from(base64Part, 'base64');
    return isValidPdfBuffer(buf) ? buf : null;
  } catch {
    return null;
  }
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(String(raw || 'document.pdf')).replace(/[^\w.\-\u0600-\u06FF ]+/g, '_');
  return base.slice(0, 120) || 'document.pdf';
}

function sendJsonError(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}

export function registerV4Routes(app: Express, opts: RegisterV4Options) {
  const identityLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'identity' });
  const pdfLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 20, keyPrefix: 'pdf' });
  const retryLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, keyPrefix: 'retry' });
  const largePdfJson = express.json({ limit: '16mb' });

  // ==================== STUDENT IDENTITY (Device ID + Duplicate Name Lock) ====================
  app.get('/api/student/identity', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const deviceId = req.deviceId ?? null;
    if (req.authUser && !req.authUser.isGuest && req.authUser.role === 'student') {
      res.json({
        registered: true,
        user: opts.toPublicUser(req.authUser),
        deviceBound: Boolean(req.authUser.deviceIdHash),
      });
      return;
    }
    if (deviceId) {
      const dHash = hashDeviceId(deviceId);
      const bound = db.users.find((u) => u.role === 'student' && !u.isGuest && u.deviceIdHash === dHash);
      if (bound) {
        const token = createSessionToken(bound.id);
        setSessionCookie(req, res, token);
        res.json({
          registered: true,
          token,
          user: opts.toPublicUser(bound),
          deviceBound: true,
        });
        return;
      }
    }
    res.json({ registered: false, user: null, deviceBound: false });
  });

  app.post('/api/student/identity', identityLimiter, (req: AuthenticatedRequest, res) => {
    const displayName = String(req.body?.displayName ?? '').trim().replace(/\s+/g, ' ');
    const gradeId = String(req.body?.gradeId ?? '').trim();
    const bodyDeviceId =
      typeof req.body?.deviceId === 'string' && /^[a-zA-Z0-9_-]{16,128}$/.test(req.body.deviceId.trim())
        ? req.body.deviceId.trim()
        : null;
    const rawDeviceId = req.deviceId || bodyDeviceId || `dev_${crypto.randomBytes(18).toString('hex')}`;

    const db = getDb();
    const grade = db.grades.find((g) => g.id === gradeId && g.isPublished);
    if (!grade) {
      sendJsonError(res, 400, 'ابتدا پایه تحصیلی معتبر را انتخاب کنید.');
      return;
    }
    if (displayName.length < 3 || displayName.length > 60) {
      sendJsonError(res, 400, 'لطفاً نام و نام خانوادگی کامل (حداقل ۳ کاراکتر) وارد کنید.');
      return;
    }

    const normName = normalizePersonName(displayName);
    if (normName.length < 3) {
      sendJsonError(res, 400, 'نام و نام خانوادگی واردشده معتبر نیست.');
      return;
    }

    const dHash = hashDeviceId(rawDeviceId);

    // Block registering a second identity from the same device
    const existingOnDevice = db.users.find(
      (u) => u.role === 'student' && !u.isGuest && u.deviceIdHash === dHash,
    );
    if (existingOnDevice) {
      sendJsonError(
        res,
        409,
        `این دستگاه قبلاً با نام «${existingOnDevice.displayName}» ثبت شده است و امکان ثبت یا تغییر نام جدید وجود ندارد.`,
      );
      return;
    }

    // Block self-rename if currently signed in as locked student
    if (req.authUser && !req.authUser.isGuest && req.authUser.role === 'student' && req.authUser.identityLocked) {
      sendJsonError(
        res,
        403,
        'امکان تغییر نام و نام خانوادگی از رابط کاربری هنرجو وجود ندارد. در صورت نیاز با مدیر سامانه تماس بگیرید.',
      );
      return;
    }

    // Backend duplicate name check (normalized Persian/Arabic letters, ZWNJ, spaces)
    const duplicate = db.users.find((u) => {
      if (u.isGuest || u.role !== 'student') return false;
      const uNorm = u.normalizedDisplayName || normalizePersonName(u.displayName);
      return uNorm === normName;
    });
    if (duplicate) {
      sendJsonError(
        res,
        409,
        'این نام و نام خانوادگی قبلاً ثبت شده است. ثبت نام تکراری مجاز نیست.',
      );
      return;
    }

    const guestId = req.authUser?.isGuest ? req.authUser.id : null;
    const now = new Date().toISOString();
    const shortSlug = crypto.randomBytes(4).toString('hex');
    const created = mutateDb((d) => {
      const newUser: UserRecord = {
        id: `stu-${Date.now()}-${shortSlug}`,
        username: `stu_${shortSlug}`,
        displayName,
        normalizedDisplayName: normName,
        deviceIdHash: dHash,
        identityLocked: true,
        passwordHash: '',
        role: 'student',
        isGuest: false,
        gradeId,
        streakCount: 0,
        bestStreak: 0,
        lastActiveDate: null,
        createdAt: now,
        updatedAt: now,
      };
      d.users.push(newUser);
      if (guestId) {
        opts.mergeGuestDataIntoUser(d, guestId, newUser);
      }
      appendAuditLog(d, {
        action: 'student_register',
        actorUserId: newUser.id,
        actorName: displayName,
        targetType: 'user',
        targetId: newUser.id,
        summary: `ثبت هویت هنرجو «${displayName}» در پایه ${grade.title} و اتصال به شناسه دستگاه.`,
        after: { displayName, gradeId },
      });
      return newUser;
    });

    const token = createSessionToken(created.id);
    setDeviceCookie(req, res, rawDeviceId);
    setSessionCookie(req, res, token);
    res.status(201).json({
      user: opts.toPublicUser(created),
      token,
      deviceId: rawDeviceId,
    });
  });

  // Explicitly block student self-rename attempts
  app.patch('/api/student/identity', requireAuth, (_req, res) => {
    sendJsonError(
      res,
      403,
      'تغییر نام و نام خانوادگی توسط هنرجو مجاز نیست. فقط مدیر سامانه می‌تواند نام را اصلاح کند.',
    );
  });

  // ==================== SMART REVIEW RETRY (Uses snapshot to preserve exam-time key) ====================
  app.post('/api/mistakes/:questionId/retry', requireAuth, retryLimiter, (req: AuthenticatedRequest, res) => {
    const questionId = String(req.params.questionId ?? '');
    const answer: AnswerValue = req.body?.answer ?? null;

    if (!isAnswered(answer)) {
      sendJsonError(res, 400, 'لطفاً ابتدا پاسخ خود را وارد یا انتخاب کنید.');
      return;
    }
    if (typeof answer === 'string' && answer.length > 4000) {
      sendJsonError(res, 400, 'طول پاسخ بیش از حد مجاز است.');
      return;
    }

    const outcome = mutateDb((db) => {
      const idx = db.wrongAnswers.findIndex(
        (w) => w.userId === req.authUser!.id && w.questionId === questionId && !w.isResolved,
      );
      if (idx === -1) {
        return { error: 'این سؤال در فهرست مرور هوشمند شما وجود ندارد.', status: 404 as const };
      }
      const record = db.wrongAnswers[idx];

      // Always prefer the immutable questionSnapshot taken during the exam
      const snapshot = record.questionSnapshot;
      const liveLoc = findQuestionLocation(db, questionId);
      const gradable = snapshot ?? liveLoc?.question;
      if (!gradable) {
        return { error: 'اطلاعات سؤال برای بررسی یافت نشد.', status: 404 as const };
      }

      const graded = gradeAnswer(gradable, answer);
      const now = new Date().toISOString();
      const message = graded.isCorrect ? DESCRIPTIVE_CORRECT_MESSAGE : DESCRIPTIVE_WRONG_MESSAGE;

      const histItem: ReviewAttemptHistoryItem = {
        id: `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userAnswer: answer,
        isCorrect: graded.isCorrect,
        attemptedAt: now,
        feedbackMessage: message,
      };
      record.reviewHistory = [...(record.reviewHistory ?? []), histItem];
      record.lastUserAnswer = answer;

      if (graded.isCorrect) {
        // Mark resolved so it leaves the active review queue while preserving review history
        record.isResolved = true;
        record.resolvedAt = now;
      } else {
        record.wrongCount += 1;
        record.lastWrongAt = now;
      }

      return {
        status: 200 as const,
        isCorrect: graded.isCorrect,
        message,
        correctAnswer: graded.correctAnswer,
        acceptedAnswers: gradable.acceptedAnswers ?? [],
        explanation: gradable.explanation ?? record.explanation,
        removedFromReview: graded.isCorrect,
        remainingCount: db.wrongAnswers.filter((w) => w.userId === req.authUser!.id && !w.isResolved).length,
        reviewHistory: record.reviewHistory,
      };
    });

    if ('error' in outcome && typeof outcome.error === 'string') {
      sendJsonError(res, outcome.status, outcome.error);
      return;
    }
    res.json(outcome);
  });

  // Return resolved history optionally for Smart Review history view
  app.get('/api/smart-review/history', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const items = db.wrongAnswers
      .filter((w) => w.userId === req.authUser!.id && (w.reviewHistory?.length || w.isResolved))
      .sort((a, b) => (b.resolvedAt ?? b.lastWrongAt).localeCompare(a.resolvedAt ?? a.lastWrongAt));
    res.json({ history: items });
  });

  // ==================== ADMIN: EDIT / TOGGLE QUESTIONS (Preserves old attempts via snapshots) ====================
  app.put(
    '/api/admin/subjects/:subjectId/units/:unitId/questions/:questionId',
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const outcome = mutateDb((db) => {
        const subj = db.subjects.find((s) => s.id === req.params.subjectId);
        const unit = subj?.units.find((u) => u.id === req.params.unitId);
        const target = unit?.questions.find((q) => q.id === req.params.questionId);
        if (!target) return { error: 'سؤال مورد نظر یافت نشد.', status: 404 as const };

        const before = {
          text: target.text,
          type: target.type,
          correct: target.correct,
          acceptedAnswers: target.acceptedAnswers ?? [],
          isActive: target.isActive !== false,
        };

        const nextType = (req.body?.type ? String(req.body.type) : target.type) as QuestionType;
        const nextText = typeof req.body?.text === 'string' ? req.body.text.trim() : target.text;
        const nextOptions = Array.isArray(req.body?.options)
          ? req.body.options.map((o: unknown) => String(o))
          : target.options;
        const nextCorrect = Array.isArray(req.body?.correct) ? req.body.correct : target.correct;
        const nextAccepted = Array.isArray(req.body?.acceptedAnswers)
          ? req.body.acceptedAnswers.map((a: unknown) => String(a).trim()).filter(Boolean)
          : (target.acceptedAnswers ?? []);
        const nextPoints = req.body?.points !== undefined ? Number(req.body.points) : target.points;

        const errs = validateQuestionShape({
          type: nextType,
          text: nextText,
          options: nextOptions,
          correct: nextCorrect,
          acceptedAnswers: nextAccepted,
          points: nextPoints,
        });
        if (errs.length > 0) return { error: errs[0], status: 400 as const };

        const answerChanged =
          JSON.stringify(before.correct) !== JSON.stringify(nextCorrect) ||
          JSON.stringify(before.acceptedAnswers) !== JSON.stringify(nextAccepted);

        target.type = nextType;
        target.text = nextText;
        target.options = nextOptions;
        target.correct = nextCorrect;
        target.acceptedAnswers = nextAccepted;
        target.points = nextPoints;
        if (typeof req.body?.explanation === 'string') target.explanation = req.body.explanation.trim();
        if (['easy', 'medium', 'hard'].includes(req.body?.difficulty)) {
          target.difficulty = req.body.difficulty as Difficulty;
        }
        if (typeof req.body?.isActive === 'boolean') target.isActive = req.body.isActive;
        if (req.body?.examId !== undefined) target.examId = req.body.examId ? String(req.body.examId) : null;
        if (Array.isArray(req.body?.tags)) {
          target.tags = req.body.tags.map(String).map((t: string) => t.trim()).filter(Boolean);
        }
        target.revision = (target.revision ?? 1) + 1;
        target.updatedAt = new Date().toISOString();

        appendAuditLog(db, {
          action: answerChanged ? 'answer_key_update' : 'question_update',
          actorUserId: req.authUser?.id ?? null,
          actorName: req.authUser?.displayName ?? 'مدیر',
          targetType: 'question',
          targetId: target.id,
          summary: answerChanged
            ? `ویرایش پاسخنامه سؤال در درس «${subj!.title}» (سوابق آزمون‌های قبلی تغییر نکرد).`
            : `ویرایش سؤال در درس «${subj!.title}».`,
          before,
          after: {
            text: target.text,
            type: target.type,
            correct: target.correct,
            acceptedAnswers: target.acceptedAnswers,
            isActive: target.isActive !== false,
          },
        });

        return { status: 200 as const, question: target };
      });

      if ('error' in outcome && typeof outcome.error === 'string') {
        sendJsonError(res, outcome.status, outcome.error);
        return;
      }
      res.json({ question: outcome.question });
    },
  );

  // ==================== ADMIN: STUDENT RENAME, RESET DEVICE & ACTIVITY HISTORY ====================
  app.put('/api/admin/students/:id/rename', requireAdmin, (req: AuthenticatedRequest, res) => {
    const newName = String(req.body?.displayName ?? '').trim().replace(/\s+/g, ' ');
    if (newName.length < 3 || newName.length > 60) {
      sendJsonError(res, 400, 'نام و نام خانوادگی جدید باید بین ۳ تا ۶۰ کاراکتر باشد.');
      return;
    }
    const normNew = normalizePersonName(newName);
    const outcome = mutateDb((db) => {
      const target = db.users.find((u) => u.id === req.params.id && u.role === 'student');
      if (!target) return { error: 'هنرجو یافت نشد.', status: 404 as const };
      const dup = db.users.find(
        (u) =>
          u.id !== target.id &&
          !u.isGuest &&
          u.role === 'student' &&
          (u.normalizedDisplayName || normalizePersonName(u.displayName)) === normNew,
      );
      if (dup) {
        return { error: 'نام جدید با یک هنرجوی دیگر تکراری است.', status: 409 as const };
      }
      const oldName = target.displayName;
      target.displayName = newName;
      target.normalizedDisplayName = normNew;
      target.updatedAt = new Date().toISOString();

      appendAuditLog(db, {
        action: 'student_rename',
        actorUserId: req.authUser?.id ?? null,
        actorName: req.authUser?.displayName ?? 'مدیر',
        targetType: 'user',
        targetId: target.id,
        summary: `تغییر نام هنرجو از «${oldName}» به «${newName}».`,
        before: { displayName: oldName },
        after: { displayName: newName },
      });
      return { status: 200 as const, user: opts.toPublicUser(target) };
    });

    if ('error' in outcome && typeof outcome.error === 'string') {
      sendJsonError(res, outcome.status, outcome.error);
      return;
    }
    res.json({ user: outcome.user });
  });

  app.post('/api/admin/students/:id/reset-device', requireAdmin, (req: AuthenticatedRequest, res) => {
    const outcome = mutateDb((db) => {
      const target = db.users.find((u) => u.id === req.params.id && u.role === 'student');
      if (!target) return { error: 'هنرجو یافت نشد.', status: 404 as const };
      target.deviceIdHash = null;
      target.updatedAt = new Date().toISOString();
      appendAuditLog(db, {
        action: 'student_reset_device',
        actorUserId: req.authUser?.id ?? null,
        actorName: req.authUser?.displayName ?? 'مدیر',
        targetType: 'user',
        targetId: target.id,
        summary: `آزادسازی اتصال دستگاه برای هنرجو «${target.displayName}».`,
      });
      return { status: 200 as const, user: opts.toPublicUser(target) };
    });
    if ('error' in outcome && typeof outcome.error === 'string') {
      sendJsonError(res, outcome.status, outcome.error);
      return;
    }
    res.json({ user: outcome.user });
  });

  app.get('/api/admin/students/:id/history', requireAdmin, (req, res) => {
    const db = getDb();
    const student = db.users.find((u) => u.id === req.params.id && u.role === 'student');
    if (!student) {
      sendJsonError(res, 404, 'هنرجو یافت نشد.');
      return;
    }
    const attempts = db.attempts
      .filter((a) => a.userId === student.id)
      .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
    const wrongAnswers = db.wrongAnswers
      .filter((w) => w.userId === student.id)
      .sort((a, b) => (b.lastWrongAt || '').localeCompare(a.lastWrongAt || ''));
    const auditLogs = db.auditLogs
      .filter((l) => l.targetId === student.id || l.actorUserId === student.id)
      .slice(0, 50);

    res.json({
      student: opts.toPublicUser(student),
      attempts,
      wrongAnswers,
      auditLogs,
    });
  });

  app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
    res.json({ logs: getDb().auditLogs.slice(0, 200) });
  });

  // ==================== ADMIN: PDF QUESTION & ANSWER IMPORT (NO AI, PRIVATE STORAGE) ====================
  app.get('/api/admin/pdf-imports', requireAdmin, (_req, res) => {
    const jobs = [...getDb().pdfImportJobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ jobs });
  });

  app.post('/api/admin/pdf-imports', requireAdmin, pdfLimiter, largePdfJson, async (req: AuthenticatedRequest, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const questionFileName = sanitizeFileName(req.body?.questionFileName ?? 'questions.pdf');
      const questionPdfBuf = parseBase64Pdf(req.body?.questionPdfBase64);
      if (!questionPdfBuf) {
        sendJsonError(res, 400, 'فایل PDF سؤالات نامعتبر است یا حجم آن بیش از ۱۰ مگابایت است.');
        return;
      }

      let answerPdfBuf: Buffer | null = null;
      let answerFileName: string | null = null;
      if (req.body?.answerPdfBase64) {
        answerPdfBuf = parseBase64Pdf(req.body.answerPdfBase64);
        if (!answerPdfBuf) {
          sendJsonError(res, 400, 'فایل PDF پاسخنامه نامعتبر است یا حجم آن بیش از ۱۰ مگابایت است.');
          return;
        }
        answerFileName = sanitizeFileName(req.body?.answerFileName ?? 'answers.pdf');
      }

      if (!fs.existsSync(PRIVATE_PDFS_DIR)) {
        fs.mkdirSync(PRIVATE_PDFS_DIR, { recursive: true });
      }
      const stamp = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
      const qStored = `q-${stamp}.pdf`;
      fs.writeFileSync(path.resolve(PRIVATE_PDFS_DIR, qStored), questionPdfBuf);

      let aStored: string | null = null;
      if (answerPdfBuf) {
        aStored = `a-${stamp}.pdf`;
        fs.writeFileSync(path.resolve(PRIVATE_PDFS_DIR, aStored), answerPdfBuf);
      }

      const qExtract = await extractPdfText(questionPdfBuf);
      let extractedQuestionText = qExtract.text;
      let extractedAnswerText = '';
      let answerNoTextDetected = false;

      if (answerPdfBuf) {
        const aExtract = await extractPdfText(answerPdfBuf);
        extractedAnswerText = aExtract.text;
        answerNoTextDetected = aExtract.noTextDetected;
      } else {
        const split = splitInlineAnswerKey(qExtract.text);
        extractedQuestionText = split.questionText;
        extractedAnswerText = split.answerText;
      }

      let warningMessage: string | null = null;
      if (qExtract.noTextDetected) {
        warningMessage =
          'این فایل PDF فاقد متن قابل استخراج است (احتمالاً اسکن‌شده یا تصویری است). لطفاً سؤالات را به‌صورت دستی وارد کنید.';
      } else if (answerPdfBuf && answerNoTextDetected) {
        warningMessage =
          'فایل PDF پاسخنامه فاقد متن قابل استخراج است. لطفاً پاسخ‌های صحیح را دستی در جدول زیر وارد کنید.';
      }

      const draftQuestions: PdfImportDraftQuestion[] = qExtract.noTextDetected
        ? []
        : parseDraftQuestionsFromText(extractedQuestionText, extractedAnswerText);

      const now = new Date().toISOString();
      const job: PdfImportJob = {
        id: `pdfjob-${stamp}`,
        title: title || questionFileName.replace(/\.pdf$/i, ''),
        questionFileName,
        questionFileStoredName: qStored,
        questionFileSizeBytes: questionPdfBuf.length,
        answerFileName,
        answerFileStoredName: aStored,
        answerFileSizeBytes: answerPdfBuf ? answerPdfBuf.length : null,
        extractedQuestionText,
        extractedAnswerText,
        pageCount: qExtract.pageCount,
        noTextDetected: qExtract.noTextDetected,
        answerNoTextDetected,
        warningMessage,
        draftQuestions,
        gradeId: req.body?.gradeId ? String(req.body.gradeId) : null,
        subjectId: req.body?.subjectId ? String(req.body.subjectId) : null,
        unitId: req.body?.unitId ? String(req.body.unitId) : null,
        examId: req.body?.examId ? String(req.body.examId) : null,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
        uploadedBy: req.authUser?.id ?? null,
        approvedCount: 0,
      };

      mutateDb((db) => {
        db.pdfImportJobs.unshift(job);
        appendAuditLog(db, {
          action: 'pdf_import_upload',
          actorUserId: req.authUser?.id ?? null,
          actorName: req.authUser?.displayName ?? 'مدیر',
          targetType: 'pdf_job',
          targetId: job.id,
          summary: `بارگذاری PDF «${job.title}» (${qExtract.pageCount} صفحه، ${draftQuestions.length} پیش‌نویس سؤال استخراج‌شده).`,
        });
      });

      res.status(201).json({ job });
    } catch (err) {
      sendJsonError(
        res,
        400,
        `استخراج متن PDF انجام نشد: فایل ممکن است آسیب‌دیده یا رمزگذاری‌شده باشد. (${err instanceof Error ? err.message.slice(0, 80) : 'خطای ناشناخته'})`,
      );
    }
  });

  // Upload optional separate answer-key PDF onto an existing draft job
  app.post(
    '/api/admin/pdf-imports/:id/answer-pdf',
    requireAdmin,
    pdfLimiter,
    largePdfJson,
    async (req: AuthenticatedRequest, res) => {
      try {
        const answerPdfBuf = parseBase64Pdf(req.body?.answerPdfBase64);
        if (!answerPdfBuf) {
          sendJsonError(res, 400, 'فایل PDF پاسخنامه نامعتبر است یا حجم آن بیش از ۱۰ مگابایت است.');
          return;
        }
        const answerFileName = sanitizeFileName(req.body?.answerFileName ?? 'answers.pdf');
        const exists = getDb().pdfImportJobs.some((j) => j.id === req.params.id);
        if (!exists) {
          sendJsonError(res, 404, 'رکورد PDF یافت نشد.');
          return;
        }
        if (!fs.existsSync(PRIVATE_PDFS_DIR)) fs.mkdirSync(PRIVATE_PDFS_DIR, { recursive: true });
        const storedName = `a-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.pdf`;
        fs.writeFileSync(path.resolve(PRIVATE_PDFS_DIR, storedName), answerPdfBuf);
        const extracted = await extractPdfText(answerPdfBuf);

        const updated = mutateDb((db) => {
          const job = db.pdfImportJobs.find((j) => j.id === req.params.id);
          if (!job) return null;
          job.answerFileName = answerFileName;
          job.answerFileStoredName = storedName;
          job.answerFileSizeBytes = answerPdfBuf.length;
          job.extractedAnswerText = extracted.text;
          job.answerNoTextDetected = extracted.noTextDetected;
          if (extracted.noTextDetected) {
            job.warningMessage =
              'فایل پاسخنامه فاقد متن قابل استخراج است (احتمالاً اسکن‌شده). لطفاً پاسخ‌ها را دستی وارد کنید.';
          } else {
            // Re-match drafts with the new answer key (do NOT touch already approved ones)
            const reparsed = parseDraftQuestionsFromText(job.extractedQuestionText, extracted.text);
            const approvedOnly = job.draftQuestions.filter((d) => d.status === 'approved');
            job.draftQuestions = [...approvedOnly, ...reparsed];
          }
          job.updatedAt = new Date().toISOString();
          return job;
        });

        res.json({ job: updated });
      } catch {
        sendJsonError(res, 400, 'استخراج متن فایل پاسخنامه ناموفق بود.');
      }
    },
  );

  // Save manual edits to extracted draft questions before approval
  app.put('/api/admin/pdf-imports/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const updated = mutateDb((db) => {
      const job = db.pdfImportJobs.find((j) => j.id === req.params.id);
      if (!job) return null;
      if (typeof req.body?.title === 'string' && req.body.title.trim()) job.title = req.body.title.trim();
      if (req.body?.gradeId !== undefined) job.gradeId = req.body.gradeId ? String(req.body.gradeId) : null;
      if (req.body?.subjectId !== undefined) job.subjectId = req.body.subjectId ? String(req.body.subjectId) : null;
      if (req.body?.unitId !== undefined) job.unitId = req.body.unitId ? String(req.body.unitId) : null;
      if (req.body?.examId !== undefined) job.examId = req.body.examId ? String(req.body.examId) : null;
      if (Array.isArray(req.body?.draftQuestions)) {
        job.draftQuestions = req.body.draftQuestions.map((d: Record<string, unknown>) => ({
          id: String(d.id || `draft-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`),
          numberLabel: String(d.numberLabel ?? ''),
          type: (['mcq', 'true_false', 'multi', 'fill_blank', 'matching', 'short_answer', 'descriptive'].includes(
            String(d.type),
          )
            ? String(d.type)
            : 'descriptive') as QuestionType,
          text: String(d.text ?? '').trim(),
          options: Array.isArray(d.options) ? d.options.map(String) : [],
          correct: Array.isArray(d.correct) ? d.correct : [],
          acceptedAnswers: Array.isArray(d.acceptedAnswers)
            ? d.acceptedAnswers.map(String).map((x) => x.trim()).filter(Boolean)
            : [],
          explanation: String(d.explanation ?? '').trim(),
          difficulty: (['easy', 'medium', 'hard'].includes(String(d.difficulty))
            ? String(d.difficulty)
            : 'medium') as Difficulty,
          points: Math.max(0.25, Number(d.points) || 1),
          status: (['pending', 'approved', 'rejected'].includes(String(d.status))
            ? String(d.status)
            : 'pending') as PdfImportDraftQuestion['status'],
        }));
      }
      job.updatedAt = new Date().toISOString();
      return job;
    });

    if (!updated) {
      sendJsonError(res, 404, 'رکورد استخراج PDF یافت نشد.');
      return;
    }
    res.json({ job: updated });
  });

  // Final admin approval: commits ONLY approved drafts into the live question bank & optional exam
  app.post('/api/admin/pdf-imports/:id/approve', requireAdmin, (req: AuthenticatedRequest, res) => {
    const subjectId = String(req.body?.subjectId ?? '').trim();
    const unitId = String(req.body?.unitId ?? '').trim();
    const createExamTitle = typeof req.body?.createExamTitle === 'string' ? req.body.createExamTitle.trim() : '';
    const examDurationMinutes = Math.max(3, Number(req.body?.durationMinutes) || 30);
    const approvedIds: string[] | null = Array.isArray(req.body?.approvedDraftIds)
      ? req.body.approvedDraftIds.map(String)
      : null;

    const outcome = mutateDb((db) => {
      const job = db.pdfImportJobs.find((j) => j.id === req.params.id);
      if (!job) return { error: 'رکورد PDF یافت نشد.', status: 404 as const };

      const targetSubject = db.subjects.find((s) => s.id === (subjectId || job.subjectId));
      const targetUnit = targetSubject?.units.find((u) => u.id === (unitId || job.unitId));
      if (!targetSubject || !targetUnit) {
        return { error: 'لطفاً پایه، درس و فصل/پودمان مقصد را انتخاب کنید.', status: 400 as const };
      }

      const candidates = job.draftQuestions.filter((d) => {
        if (d.status === 'approved') return false;
        if (d.status === 'rejected') return false;
        if (approvedIds) return approvedIds.includes(d.id);
        return true;
      });
      if (candidates.length === 0) {
        return { error: 'هیچ سؤال تأییدنشده‌ای برای افزودن به بانک سؤالات انتخاب نشده است.', status: 400 as const };
      }

      // Validate all chosen drafts before committing any
      for (const c of candidates) {
        const errs = validateQuestionShape({
          type: c.type,
          text: c.text,
          options: c.options,
          correct: c.correct,
          acceptedAnswers: c.acceptedAnswers,
          points: c.points,
        });
        if (errs.length > 0) {
          return {
            error: `سؤال «${c.numberLabel || c.text.slice(0, 25)}» ناقص است: ${errs[0]}`,
            status: 400 as const,
          };
        }
      }

      let linkedExam: ExamDefinition | null = null;
      if (createExamTitle) {
        linkedExam = {
          id: `exam-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          gradeId: targetSubject.gradeId,
          subjectId: targetSubject.id,
          unitId: targetUnit.id,
          title: createExamTitle,
          description: `ساخته‌شده از فایل PDF: ${job.title}`,
          mode: 'simulator',
          scope: 'unit',
          durationMinutes: examDurationMinutes,
          questionCount: candidates.length,
          difficulty: 'mixed',
          isPublished: true,
          questionIds: [],
          sourcePdfJobId: job.id,
          createdAt: new Date().toISOString(),
        };
        db.exams.unshift(linkedExam);
      } else if (req.body?.examId || job.examId) {
        linkedExam = db.exams.find((e) => e.id === String(req.body?.examId || job.examId)) ?? null;
      }

      const addedQuestions: QuestionEntity[] = [];
      const now = new Date().toISOString();
      for (const c of candidates) {
        const qRecord: QuestionEntity = {
          id: `q-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          type: c.type,
          text: c.text,
          options: c.options,
          correct: c.correct,
          acceptedAnswers: c.acceptedAnswers ?? [],
          explanation: c.explanation ?? '',
          difficulty: c.difficulty,
          points: c.points,
          tags: ['PDF'],
          examId: linkedExam?.id ?? null,
          isActive: true,
          sourcePdfJobId: job.id,
          revision: 1,
          updatedAt: now,
        };
        targetUnit.questions.push(qRecord);
        addedQuestions.push(qRecord);
        c.status = 'approved';
        if (linkedExam) {
          linkedExam.questionIds = [...(linkedExam.questionIds ?? []), qRecord.id];
          linkedExam.questionCount = linkedExam.questionIds.length;
        }
      }

      job.subjectId = targetSubject.id;
      job.unitId = targetUnit.id;
      job.gradeId = targetSubject.gradeId;
      if (linkedExam) job.examId = linkedExam.id;
      job.approvedCount += addedQuestions.length;
      const hasPending = job.draftQuestions.some((d) => d.status === 'pending');
      job.status = hasPending ? 'partial' : 'approved';
      job.updatedAt = now;

      appendAuditLog(db, {
        action: 'pdf_import_approve',
        actorUserId: req.authUser?.id ?? null,
        actorName: req.authUser?.displayName ?? 'مدیر',
        targetType: 'pdf_job',
        targetId: job.id,
        summary: `تأیید و افزودن ${addedQuestions.length} سؤال از PDF «${job.title}» به درس «${targetSubject.title}».`,
      });

      return {
        status: 200 as const,
        addedCount: addedQuestions.length,
        exam: linkedExam,
        job,
      };
    });

    if ('error' in outcome && typeof outcome.error === 'string') {
      sendJsonError(res, outcome.status, outcome.error);
      return;
    }
    res.json(outcome);
  });

  // Admin-only download of privately stored source PDFs (no public URL exposure)
  app.get('/api/admin/pdf-imports/:id/file/:kind', requireAdmin, (req, res) => {
    const job = getDb().pdfImportJobs.find((j) => j.id === req.params.id);
    if (!job) {
      sendJsonError(res, 404, 'رکورد PDF یافت نشد.');
      return;
    }
    const kind = req.params.kind === 'answer' ? 'answer' : 'question';
    const storedName = kind === 'answer' ? job.answerFileStoredName : job.questionFileStoredName;
    const downloadName = kind === 'answer' ? job.answerFileName : job.questionFileName;
    if (!storedName || !/^[a-zA-Z0-9_.-]+\.pdf$/.test(storedName)) {
      sendJsonError(res, 404, 'فایل PDF مورد نظر یافت نشد.');
      return;
    }
    const safePath = path.resolve(PRIVATE_PDFS_DIR, storedName);
    if (!safePath.startsWith(PRIVATE_PDFS_DIR + path.sep) || !fs.existsSync(safePath)) {
      sendJsonError(res, 404, 'فایل PDF روی سرور موجود نیست.');
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFileName(downloadName || storedName)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    fs.createReadStream(safePath).pipe(res);
  });

  app.get('/api/exams-catalog', (req, res) => {
    const db = getDb();
    const gradeId = req.query.gradeId ? String(req.query.gradeId) : null;
    const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
    const list = db.exams.filter(
      (e) =>
        e.isPublished &&
        (!gradeId || e.gradeId === gradeId) &&
        (!subjectId || e.subjectId === subjectId),
    );
    res.json({ exams: list });
  });

  // Ensure MAX_PDF_BYTES is referenced cleanly
  void MAX_PDF_BYTES;
}
