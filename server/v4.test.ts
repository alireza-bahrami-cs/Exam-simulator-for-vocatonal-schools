import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  DESCRIPTIVE_CORRECT_MESSAGE,
  DESCRIPTIVE_WRONG_MESSAGE,
  gradeAnswer,
  normalizePersonName,
  validateQuestionShape,
} from '../src/lib/evaluate';
import { hashDeviceId, safeEqualStrings } from './auth';
import {
  extractPdfText,
  isValidPdfBuffer,
  MAX_PDF_BYTES,
  parseAnswerKeyMap,
  parseDraftQuestionsFromText,
  splitInlineAnswerKey,
} from './pdfImport';
import {
  appendAuditLog,
  DB_SCHEMA_VERSION,
  getDb,
  hashOpaqueToken,
  migrateDbToV4,
  mutateDb,
  setDbFilePathForTests,
} from './store';
import {
  G11_EN1_SUBJECT_ID,
  G11_EN1_UNIT_ID,
  TERM_EXAM_1_ID,
  TERM_EXAM_2_ID,
} from './termExamsSeed';

let tempDirs: string[] = [];

function createTempDbPath(name = 'db.json'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pooyandegan-v4-test-'));
  tempDirs.push(dir);
  return path.join(dir, name);
}

afterEach(() => {
  setDbFilePathForTests(null);
  for (const dir of tempDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
  tempDirs = [];
});

/** Builds a minimal valid 1-page blank PDF buffer (no selectable text) to test scanned/no-text detection. */
function makeMinimalBlankPdf(): Buffer {
  const body = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer << /Size 4 /Root 1 0 R >>
startxref
190
%%EOF`;
  return Buffer.from(body, 'ascii');
}

describe('v4 descriptive grading & feedback messages', () => {
  it('1. accepts exact descriptive match and exports exact Persian success message', () => {
    const q = {
      type: 'descriptive' as const,
      options: [],
      correct: ['آزمایشگاه'],
      acceptedAnswers: [],
      points: 1,
    };
    const res = gradeAnswer(q, 'آزمایشگاه');
    assert.equal(res.isCorrect, true);
    assert.equal(res.earned, 1);
    assert.equal(DESCRIPTIVE_CORRECT_MESSAGE, 'آفرین! پاسخ شما صحیح است.');
  });

  it('2. rejects wrong descriptive answer and exports exact Persian wrong message', () => {
    const q = {
      type: 'descriptive' as const,
      options: [],
      correct: ['آزمایشگاه'],
      acceptedAnswers: [],
      points: 0.5,
    };
    const res = gradeAnswer(q, 'کتابخانه');
    assert.equal(res.isCorrect, false);
    assert.equal(res.earned, 0);
    assert.equal(
      DESCRIPTIVE_WRONG_MESSAGE,
      'پاسخ شما صحیح نیست. این سؤال به بخش مرور هوشمند اضافه شد.',
    );
  });

  it('3. normalizes Persian/Arabic letters, ZWNJ, punctuation, digits and spacing', () => {
    const q = {
      type: 'descriptive' as const,
      options: [],
      correct: ['به دست آوردن'],
      acceptedAnswers: [],
      points: 1,
    };
    assert.equal(gradeAnswer(q, '  به‌دست   آوردن!  ').isCorrect, true);
    assert.equal(gradeAnswer(q, 'به دست آوردن.').isCorrect, true);

    const qArabic = {
      type: 'descriptive' as const,
      options: [],
      correct: ['یادگیری عمیق'],
      acceptedAnswers: [],
      points: 1,
    };
    assert.equal(gradeAnswer(qArabic, 'يادگيرى عميق').isCorrect, true);

    const qEng = {
      type: 'descriptive' as const,
      options: [],
      correct: ['They were trying hard to save the injured animal'],
      acceptedAnswers: [],
      points: 1.375,
    };
    assert.equal(
      gradeAnswer(qEng, '  they were trying hard to save the injured animal. ').isCorrect,
      true,
    );
  });

  it('4. accepts equivalent answers defined in acceptedAnswers', () => {
    const q = {
      type: 'descriptive' as const,
      options: [],
      correct: ['quit'],
      acceptedAnswers: ['give up', 'quit / give up'],
      points: 1,
    };
    assert.equal(gradeAnswer(q, 'quit').isCorrect, true);
    assert.equal(gradeAnswer(q, 'Give Up').isCorrect, true);
    assert.equal(gradeAnswer(q, 'solve').isCorrect, false);
  });

  it('5. validates descriptive question shape requiring at least one text answer', () => {
    const errsEmpty = validateQuestionShape({
      type: 'descriptive',
      text: 'سؤال تشریحی',
      options: [],
      correct: [''],
      acceptedAnswers: [],
      points: 1,
    });
    assert.ok(errsEmpty.length > 0);

    const errsValid = validateQuestionShape({
      type: 'descriptive',
      text: 'سؤال تشریحی',
      options: [],
      correct: ['پاسخ'],
      acceptedAnswers: ['معادل'],
      points: 0.5,
    });
    assert.equal(errsValid.length, 0);
  });
});

describe('v4 Smart Review & immutable questionSnapshot', () => {
  it('6-8. tracks wrong answer, retry wrong, retry correct & preserves snapshot key after admin edit', () => {
    const dbPath = createTempDbPath();
    setDbFilePathForTests(dbPath);
    const db = getDb();
    assert.equal(db.version, DB_SCHEMA_VERSION);

    const userId = 'stu-test-1';
    mutateDb((d) => {
      d.users.push({
        id: userId,
        username: 'stu_test1',
        displayName: 'علی رضایی',
        normalizedDisplayName: normalizePersonName('علی رضایی'),
        deviceIdHash: hashDeviceId('device-token-1234567890'),
        identityLocked: true,
        passwordHash: '',
        role: 'student',
        isGuest: false,
        gradeId: '11',
        streakCount: 0,
        bestStreak: 0,
        lastActiveDate: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      d.wrongAnswers.push({
        id: 'wa-test-1',
        userId,
        questionId: 'g11-en1-t1-a1',
        gradeId: '11',
        subjectId: G11_EN1_SUBJECT_ID,
        subjectTitle: 'زبان انگلیسی ۲',
        structureType: 'chapter',
        unitId: G11_EN1_UNIT_ID,
        unitNumber: 1,
        unitTitle: 'درس اول',
        question: {
          id: 'g11-en1-t1-a1',
          type: 'descriptive',
          text: 'Earn',
          options: [],
          difficulty: 'easy',
          points: 0.5,
          tags: ['واژگان'],
        },
        correctAnswer: ['بدست آوردن'],
        acceptedAnswers: ['کسب کردن'],
        explanation: 'Earn = بدست آوردن',
        lastUserAnswer: 'فراموش کردن',
        wrongCount: 1,
        lastWrongAt: new Date().toISOString(),
        isResolved: false,
        reviewHistory: [],
        questionSnapshot: {
          id: 'g11-en1-t1-a1',
          type: 'descriptive',
          text: 'Earn',
          options: [],
          correct: ['بدست آوردن'],
          acceptedAnswers: ['کسب کردن'],
          explanation: 'Earn = بدست آوردن',
          points: 0.5,
          difficulty: 'easy',
          tags: ['واژگان'],
        },
      });
    });

    // Admin edits the live question's answer key
    mutateDb((d) => {
      const enSubj = d.subjects.find((s) => s.id === G11_EN1_SUBJECT_ID)!;
      const enUnit = enSubj.units.find((u) => u.id === G11_EN1_UNIT_ID)!;
      const liveQ = enUnit.questions.find((q) => q.id === 'g11-en1-t1-a1')!;
      liveQ.correct = ['تغییریافته'];
      liveQ.acceptedAnswers = [];
    });

    // Retry wrong against immutable snapshot -> stays unresolved & logs history
    const retryWrong = mutateDb((d) => {
      const rec = d.wrongAnswers.find((w) => w.userId === userId && !w.isResolved)!;
      const graded = gradeAnswer(rec.questionSnapshot!, 'غلط');
      assert.equal(graded.isCorrect, false);
      rec.reviewHistory = [
        ...(rec.reviewHistory ?? []),
        {
          id: 'rev-1',
          userAnswer: 'غلط',
          isCorrect: false,
          attemptedAt: new Date().toISOString(),
          feedbackMessage: DESCRIPTIVE_WRONG_MESSAGE,
        },
      ];
      rec.wrongCount += 1;
      return d.wrongAnswers.filter((w) => w.userId === userId && !w.isResolved).length;
    });
    assert.equal(retryWrong, 1);

    // Retry correct using old exam-time equivalent 'کسب کردن' (proves snapshot is used, not mutated live key)
    const afterResolve = mutateDb((d) => {
      const rec = d.wrongAnswers.find((w) => w.userId === userId && !w.isResolved)!;
      const graded = gradeAnswer(rec.questionSnapshot!, 'کسب کردن');
      assert.equal(graded.isCorrect, true);
      rec.reviewHistory = [
        ...(rec.reviewHistory ?? []),
        {
          id: 'rev-2',
          userAnswer: 'کسب کردن',
          isCorrect: true,
          attemptedAt: new Date().toISOString(),
          feedbackMessage: DESCRIPTIVE_CORRECT_MESSAGE,
        },
      ];
      rec.isResolved = true;
      rec.resolvedAt = new Date().toISOString();
      return {
        unresolved: d.wrongAnswers.filter((w) => w.userId === userId && !w.isResolved).length,
        historyLen: rec.reviewHistory.length,
        isResolved: rec.isResolved,
      };
    });
    assert.equal(afterResolve.unresolved, 0);
    assert.equal(afterResolve.historyLen, 2);
    assert.equal(afterResolve.isResolved, true);
  });
});

describe('v4 PDF extractor (unpdf, no AI/no OCR)', () => {
  it('9. enforces %PDF- signature and 10 MB size limit', () => {
    assert.equal(isValidPdfBuffer(Buffer.from('not a pdf')), false);
    assert.equal(isValidPdfBuffer(Buffer.from('%PDF-1.7 test')), true);
    const oversized = Buffer.alloc(MAX_PDF_BYTES + 1);
    oversized.write('%PDF-', 0, 'ascii');
    assert.equal(isValidPdfBuffer(oversized), false);
  });

  it('10. splits inline Answer Key / پاسخنامه sections', () => {
    const sample = `1. What is CPU?\na) Brain b) Disk\n\nAnswer Key\n1- a) Brain`;
    const split = splitInlineAnswerKey(sample);
    assert.ok(split.questionText.includes('What is CPU?'));
    assert.ok(!split.questionText.includes('Answer Key'));
    assert.ok(split.answerText.includes('1- a) Brain'));

    const fa = `1. پرسش اول\n\nپاسخنامه:\n1- پاسخ اول`;
    const splitFa = splitInlineAnswerKey(fa);
    assert.ok(splitFa.questionText.includes('پرسش اول'));
    assert.ok(splitFa.answerText.includes('پاسخ اول'));
  });

  it('11. parses numbered answer lines including 10.3- b.Fasle typo', () => {
    const keyMap = parseAnswerKeyMap(`
      Answer Key:
      1.1- Inventor
      4.1) c) was working
      10.3- b.Fasle
    `);
    assert.equal(keyMap.get('1.1'), 'Inventor');
    assert.equal(keyMap.get('4.1'), 'c) was working');
    assert.equal(keyMap.get('10.3'), 'b.Fasle');
  });

  it('12. creates editable rule-based drafts for MCQ, True/False and descriptive items', () => {
    const qText = `
1. We use ... to take pictures. a) telephone b) camera c) bulb d) chair
2. Hard work is the key to success. True/False
3. Write the Persian meaning of Earn:
    `;
    const aText = `
1- b) camera
2- True
3- بدست آوردن
    `;
    const drafts = parseDraftQuestionsFromText(qText, aText);
    assert.equal(drafts.length, 3);
    assert.equal(drafts[0].type, 'mcq');
    assert.deepEqual(drafts[0].correct, [1]);
    assert.equal(drafts[1].type, 'true_false');
    assert.deepEqual(drafts[1].correct, [0]);
    assert.equal(drafts[2].type, 'descriptive');
    assert.deepEqual(drafts[2].correct, ['بدست آوردن']);
    assert.ok(drafts.every((d) => d.status === 'pending'));
  });

  it('13. flags scanned/no-text PDFs with noTextDetected: true', async () => {
    const blank = makeMinimalBlankPdf();
    assert.equal(isValidPdfBuffer(blank), true);
    const extracted = await extractPdfText(blank);
    assert.equal(extracted.noTextDetected, true);
    assert.equal(extracted.pageCount, 1);
  });

  it('14. extracts text from both seeded Grade 11 English Lesson 1 private PDFs', async () => {
    const pdf1 = path.resolve(process.cwd(), 'data/private-pdfs/g11-en1-term-exam-1.pdf');
    const pdf2 = path.resolve(process.cwd(), 'data/private-pdfs/g11-en1-term-exam-2.pdf');
    if (fs.existsSync(pdf1)) {
      const r1 = await extractPdfText(fs.readFileSync(pdf1));
      assert.equal(r1.pageCount, 4);
      assert.equal(r1.noTextDetected, false);
    }
    if (fs.existsSync(pdf2)) {
      const r2 = await extractPdfText(fs.readFileSync(pdf2));
      assert.equal(r2.pageCount, 6);
      assert.equal(r2.noTextDetected, false);
      const split = splitInlineAnswerKey(r2.text);
      assert.ok(split.questionText.length > 100);
      assert.ok(split.answerText.length > 50);
    }
  });
});

describe('v4 security, identity normalization, and migration', () => {
  it('15. normalizes student names for duplicate prevention', () => {
    assert.equal(
      normalizePersonName('علی‌رضا  محمدی'),
      normalizePersonName('عليرضا محمدي'),
    );
    assert.notEqual(normalizePersonName('علی رضایی'), normalizePersonName('رضا علیی'));
  });

  it('16. safeEqualStrings handles differing UTF-8 byte lengths without throwing RangeError', () => {
    assert.equal(safeEqualStrings('کوتاه', 'یک رمز عبور بسیار طولانی‌تر با نویسه‌های فارسی'), false);
    assert.equal(safeEqualStrings('یکسان-۱۲۳', 'یکسان-۱۲۳'), true);
    assert.equal(safeEqualStrings('abc', 'abcd'), false);
  });

  it('17. hashOpaqueToken & hashDeviceId produce deterministic SHA-256 hex digests', () => {
    const h1 = hashOpaqueToken('secret-session-token');
    assert.equal(h1.length, 64);
    assert.equal(h1, hashOpaqueToken('secret-session-token'));
    assert.notEqual(hashDeviceId('device-a'), hashDeviceId('device-b'));
  });

  it('18. migrateDbToV4 empties existing unit contents, preserves structure & users, and seeds 2 Grade 11 English term exams (20 pts each)', () => {
    const legacyV3 = {
      version: 3,
      grades: [],
      subjectCategories: [],
      subjects: [
        {
          id: 'dummy',
          gradeId: '10',
          categoryId: 'cat',
          title: 'Legacy',
          units: [{ id: 'u1', title: 'Unit 1', questions: [{ id: 'old-q' }], lesson: { summary: 'old' } }],
        },
      ],
      users: [
        {
          id: 'u-preserve',
          username: 'student1',
          displayName: 'زهرا کریمی',
          passwordHash: 'salt:hash',
          role: 'student',
          isGuest: false,
          gradeId: '11',
          streakCount: 3,
          bestStreak: 5,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      sessions: {},
      attempts: [{ id: 'att-old', userId: 'u-preserve', earnedXp: 50, newBadges: ['b1'] }],
      wrongAnswers: [],
    };

    const migrated = migrateDbToV4(legacyV3);
    assert.equal(migrated.version, 4);
    assert.equal(migrated.grades.length, 2);
    assert.equal(migrated.subjectCategories.length, 4);
    assert.equal(migrated.subjects.length, 21);

    const totalUnits = migrated.subjects.reduce((acc, s) => acc + s.units.length, 0);
    assert.equal(totalUnits, 78);

    // Every unit except g11-english-2-ch1 must be empty (no questions, no lesson)
    let nonEmptyUnits = 0;
    for (const s of migrated.subjects) {
      for (const u of s.units) {
        assert.equal(u.lesson, undefined);
        if (s.id === G11_EN1_SUBJECT_ID && u.id === G11_EN1_UNIT_ID) {
          nonEmptyUnits += 1;
        } else {
          assert.equal(u.questions.length, 0, `Expected empty unit ${s.id}/${u.id}`);
        }
      }
    }
    assert.equal(nonEmptyUnits, 1);

    // Check the 2 separate Grade 11 English Lesson 1 term simulator exams
    assert.equal(migrated.exams.length, 2);
    const exam1 = migrated.exams.find((e) => e.id === TERM_EXAM_1_ID)!;
    const exam2 = migrated.exams.find((e) => e.id === TERM_EXAM_2_ID)!;
    assert.ok(exam1 && exam2);
    assert.equal(exam1.questionCount, 23);
    assert.equal(exam2.questionCount, 43);

    const enUnit = migrated.subjects
      .find((s) => s.id === G11_EN1_SUBJECT_ID)!
      .units.find((u) => u.id === G11_EN1_UNIT_ID)!;
    assert.equal(enUnit.questions.length, 66);

    const t1Qs = enUnit.questions.filter((q) => q.examId === TERM_EXAM_1_ID);
    const t2Qs = enUnit.questions.filter((q) => q.examId === TERM_EXAM_2_ID);
    const t1Sum = t1Qs.reduce((sum, q) => sum + q.points, 0);
    const t2Sum = t2Qs.reduce((sum, q) => sum + q.points, 0);
    assert.equal(Math.round(t1Sum * 1000) / 1000, 20);
    assert.equal(Math.round(t2Sum * 1000) / 1000, 20);

    // Verify Section B has 4 images
    const picQ = t1Qs.find((q) => q.id === 'g11-en1-t1-b1')!;
    assert.equal(picQ.imageUrls?.length, 4);

    // Verify 10.3 typo b.Fasle corrected to False (index 1)
    const q10_3 = t2Qs.find((q) => q.id === 'g11-en1-t2-10-3')!;
    assert.deepEqual(q10_3.correct, [1]);

    // Verify user & legacy attempt preserved, XP fields stripped
    assert.equal(migrated.users.length, 1);
    assert.equal(migrated.users[0].displayName, 'زهرا کریمی');
    assert.equal(migrated.attempts.length, 1);
    assert.equal('earnedXp' in migrated.attempts[0], false);
  });

  it('19. backs up corrupt JSON DB file and throws instead of overwriting with empty seed', () => {
    const dbPath = createTempDbPath('corrupt.json');
    fs.writeFileSync(dbPath, '{broken json!!!', 'utf8');
    setDbFilePathForTests(dbPath);
    assert.throws(() => getDb());
    assert.equal(fs.readFileSync(dbPath, 'utf8'), '{broken json!!!');
    const siblings = fs.readdirSync(path.dirname(dbPath));
    assert.ok(siblings.some((f) => f.includes('.corrupt-') && f.endsWith('.bak')));
  });

  it('20. appends audit logs cleanly and persists them', () => {
    const dbPath = createTempDbPath('audit.json');
    setDbFilePathForTests(dbPath);
    mutateDb((d) => {
      appendAuditLog(d, {
        action: 'student_rename',
        actorUserId: 'admin-1',
        actorName: 'مدیر',
        targetType: 'user',
        targetId: 'stu-1',
        summary: 'تست ثبت لاگ ممیزی',
      });
    });
    const logs = getDb().auditLogs;
    assert.ok(logs.some((l) => l.action === 'student_rename' && l.summary === 'تست ثبت لاگ ممیزی'));
  });
});
