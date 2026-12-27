import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAnalyticsOverview, computeStreakDays, pickAdaptiveQuestion, selectNextAdaptiveDifficulty } from './smart';
import { migrateDbToV3 } from './store';
import type { ExamAttemptRecord, QuestionEntity, SubjectCategoryEntity, SubjectEntity } from '../src/types/arena';

function makeAttempt(overrides: Partial<ExamAttemptRecord> = {}): ExamAttemptRecord {
  return {
    id: 'att-1',
    userId: 'u-1',
    gradeId: '10',
    subjectId: 'g10-math-1',
    subjectTitle: 'ریاضی ۱',
    category: 'basic',
    structureType: 'module',
    unitId: 'u-m1',
    unitNumber: 1,
    unitTitle: 'پودمان اول',
    title: 'تمرین پودمان اول',
    mode: 'practice',
    scope: 'unit',
    status: 'submitted',
    questionIds: ['q1', 'q2', 'q3'],
    answers: {},
    checkedPractice: {},
    flaggedIds: [],
    currentIndex: 0,
    matchingChoices: {},
    startedAt: '2026-12-19T10:00:00.000Z',
    submittedAt: '2026-12-19T10:05:00.000Z',
    submittedDate: '2026-12-19',
    durationLimitSeconds: null,
    durationSeconds: 300,
    passScore: 60,
    score: 3,
    maxScore: 3,
    percent: 100,
    correctCount: 3,
    wrongCount: 0,
    unansweredCount: 0,
    totalCount: 3,
    passed: true,
    details: [],
    ...overrides,
  };
}

const sampleCategories: SubjectCategoryEntity[] = [
  { id: 'specialized', title: 'دروس تخصصی کامپیوتر', defaultStructureType: 'module', sortOrder: 1, isPublished: true },
  { id: 'basic', title: 'دروس پایه', defaultStructureType: 'module', sortOrder: 2, isPublished: true },
  { id: 'non_technical', title: 'دروس غیرفنی', defaultStructureType: 'module', sortOrder: 3, isPublished: true },
  { id: 'general', title: 'دروس عمومی', defaultStructureType: 'chapter', sortOrder: 4, isPublished: true },
];

test('computeStreakDays tracks consecutive active days including yesterday grace', () => {
  const counts = {
    '2026-12-19': 5,
    '2026-12-18': 10,
    '2026-12-17': 3,
    '2026-12-15': 4,
  };
  assert.equal(computeStreakDays(counts, '2026-12-19'), 3);
  assert.equal(computeStreakDays({ '2026-12-18': 5, '2026-12-17': 2 }, '2026-12-19'), 2);
  assert.equal(computeStreakDays({ '2026-12-16': 5 }, '2026-12-19'), 0);
});

test('adaptive difficulty selection and question picking work deterministically', () => {
  assert.equal(selectNextAdaptiveDifficulty('easy', true, 1), 'medium');
  assert.equal(selectNextAdaptiveDifficulty('medium', true, 0.8), 'hard');
  assert.equal(selectNextAdaptiveDifficulty('hard', false, 0.4), 'medium');
  assert.equal(selectNextAdaptiveDifficulty('medium', false, 0.5), 'easy');

  const pool: QuestionEntity[] = [
    { id: 'q-e', type: 'mcq', text: 'e', options: ['a', 'b'], correct: [0], explanation: '', difficulty: 'easy', points: 1, tags: [] },
    { id: 'q-m', type: 'mcq', text: 'm', options: ['a', 'b'], correct: [0], explanation: '', difficulty: 'medium', points: 1, tags: [] },
    { id: 'q-h', type: 'mcq', text: 'h', options: ['a', 'b'], correct: [0], explanation: '', difficulty: 'hard', points: 1, tags: [] },
  ];
  assert.equal(pickAdaptiveQuestion(pool, new Set(['q-e']), 'easy')?.id, 'q-m');
  assert.equal(pickAdaptiveQuestion(pool, new Set(['q-e', 'q-m', 'q-h']), 'hard'), null);
});

test('buildAnalyticsOverview computes honest KPIs, correct/wrong, recentAttempts, and averagePercent <= bestPercent', () => {
  const subjects: SubjectEntity[] = [
    {
      id: 's1',
      gradeId: '10',
      category: 'basic',
      structureType: 'module',
      title: 'ریاضی ۱',
      description: '',
      accentColor: '#2878C8',
      icon: 'Sigma',
      imageUrl: '/assets/subjects/g10-math-1.svg',
      defaultDurationMinutes: 10,
      passScore: 60,
      isPublished: true,
      sortOrder: 1,
      units: [
        {
          id: 'u1',
          number: 1,
          title: 'پودمان اول',
          description: '',
          difficulty: 'easy',
          isPublished: true,
          questions: [
            { id: 'q1', type: 'mcq', text: 't', options: ['a', 'b'], correct: [0], explanation: '', difficulty: 'easy', points: 1, tags: [] },
          ],
        },
      ],
    },
  ];
  const overview = buildAnalyticsOverview({
    gradeId: '10',
    categories: sampleCategories,
    subjects,
    attempts: [
      makeAttempt({ id: 'a1', subjectId: 's1', unitId: 'u1', correctCount: 1, wrongCount: 3, percent: 25, passed: false }),
      makeAttempt({ id: 'a2', subjectId: 's1', unitId: 'u1', correctCount: 1, wrongCount: 0, percent: 20, passed: false }),
    ],
    wrongAnswers: [],
    bestStreak: 1,
    todayKey: '2026-12-19',
  });
  assert.equal(overview.totalAttempts, 2);
  assert.equal(overview.totalQuestionsAnswered, 5);
  assert.equal(overview.totalCorrect, 2);
  assert.equal(overview.totalWrong, 3);
  assert.equal(overview.averagePercent, 23);
  assert.ok(overview.averagePercent <= overview.bestPercent);
  assert.equal(overview.recentAttempts.length, 2);
  assert.equal(overview.weakSpots.length, 1);
  assert.equal(overview.weakSpots[0].unitId, 'u1');
  assert.ok(overview.recommendations.some((r) => r.kind === 'weak_spot'));
});

test('migrateDbToV3 safely removes all XP fields while preserving users, attempts, and official curriculum', () => {
  const legacyDb = {
    version: 2,
    grades: [],
    subjects: [],
    exams: [],
    users: [
      {
        id: 'u-legacy',
        username: 'ali',
        displayName: 'علی',
        passwordHash: 'hash',
        role: 'student',
        isGuest: false,
        gradeId: '10',
        xp: 450,
        unlockedBadges: ['first_step'],
        streakCount: 3,
        bestStreak: 5,
        lastActiveDate: '2026-12-19',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-19T00:00:00.000Z',
      },
    ],
    sessions: [],
    attempts: [
      {
        ...makeAttempt({ id: 'att-legacy', userId: 'u-legacy' }),
        earnedXp: 85,
        newBadges: [{ code: 'first_step' }],
      },
    ],
    wrongAnswers: [],
    xpTransactions: [{ id: 'xp1', amount: 85 }],
    claimedChallengeKeys: ['daily:2026-12-19:solve_15'],
  };

  const migrated = migrateDbToV3(legacyDb);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.subjects.length, 21);
  assert.equal(migrated.subjects.filter((s) => s.gradeId === '10').length, 10);
  assert.equal(migrated.subjects.filter((s) => s.gradeId === '11').length, 11);
  assert.equal(migrated.subjectCategories.length, 4);

  // Preserved records
  assert.equal(migrated.users.length, 1);
  assert.equal(migrated.users[0].username, 'ali');
  assert.equal(migrated.attempts.length, 1);
  assert.equal(migrated.attempts[0].id, 'att-legacy');

  // Stripped XP fields
  assert.equal('xp' in migrated.users[0], false);
  assert.equal('unlockedBadges' in migrated.users[0], false);
  assert.equal('earnedXp' in migrated.attempts[0], false);
  assert.equal('newBadges' in migrated.attempts[0], false);
  assert.equal('xpTransactions' in migrated, false);
  assert.equal('claimedChallengeKeys' in migrated, false);
});
