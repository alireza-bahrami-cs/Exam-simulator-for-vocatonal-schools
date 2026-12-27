import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveExamSession, UserState } from '../types/curriculum';
import {
  computeStreakDays,
  createEmptyFiveModules,
  finalizeExamSession,
  getCourseProgress,
  getGradeSummary,
  getLastSevenDaysActivity,
  validateImportedCurriculum,
} from './progress';

test('createEmptyFiveModules creates exactly 5 numbered modules', () => {
  const mods = createEmptyFiveModules('test-c', ['اول', 'دوم']);
  assert.equal(mods.length, 5);
  assert.deepEqual(
    mods.map((m) => m.number),
    [1, 2, 3, 4, 5],
  );
  assert.equal(mods[0].title, 'اول');
  assert.equal(mods[1].title, 'دوم');
  assert.equal(mods[4].id, 'test-c-m5');
});

test('computeStreakDays counts consecutive days including yesterday grace', () => {
  assert.equal(computeStreakDays({}, '2026-12-19'), 0);
  assert.equal(
    computeStreakDays({ '2026-12-19': 5, '2026-12-18': 3, '2026-12-17': 1 }, '2026-12-19'),
    3,
  );
  assert.equal(
    computeStreakDays({ '2026-12-18': 4, '2026-12-17': 2, '2026-12-15': 1 }, '2026-12-19'),
    2,
  );
  assert.equal(computeStreakDays({ '2026-12-17': 4 }, '2026-12-19'), 0);
});

test('getLastSevenDaysActivity returns 7 ordered points ending today', () => {
  const points = getLastSevenDaysActivity({ '2026-12-19': 7, '2026-12-13': 2 }, '2026-12-19');
  assert.equal(points.length, 7);
  assert.equal(points[0].dateKey, '2026-12-13');
  assert.equal(points[0].count, 2);
  assert.equal(points[6].dateKey, '2026-12-19');
  assert.equal(points[6].count, 7);
  assert.equal(points[6].isToday, true);
});

test('finalizeExamSession scores answers, updates daily count, and tracks/clears mistakes', () => {
  const q1 = {
    id: 'q1',
    type: 'mcq' as const,
    text: '1+1?',
    options: ['1', '2'],
    correct: [1],
    explanation: '2',
    difficulty: 'easy' as const,
    points: 1,
  };
  const q2 = {
    id: 'q2',
    type: 'true_false' as const,
    text: 'sky is blue',
    options: ['صحیح', 'غلط'],
    correct: [0],
    explanation: 'yes',
    difficulty: 'easy' as const,
    points: 1,
  };
  const session: ActiveExamSession = {
    id: 's1',
    courseId: 'c1',
    courseTitle: 'Course 1',
    grade: '10',
    category: 'specialized',
    moduleId: 'c1-m1',
    moduleNumber: 1,
    moduleTitle: 'Mod 1',
    mode: 'simulator',
    questions: [q1, q2],
    matchingChoices: {},
    answers: { q1: 1, q2: 1 }, // q1 correct, q2 wrong
    checkedPracticeIds: [],
    flaggedIds: [],
    currentIndex: 0,
    startedAt: '2026-12-19T10:00:00.000Z',
    durationSeconds: 300,
    passScore: 60,
  };
  const initialState: UserState = {
    selectedGrade: '10',
    dailyGoal: 10,
    dailyAnswers: {},
    attempts: [],
    mistakes: {},
    activeSession: session,
  };

  const { attempt, nextState } = finalizeExamSession(
    session,
    initialState,
    new Date('2026-12-19T10:02:00.000Z'),
  );
  assert.equal(attempt.score, 1);
  assert.equal(attempt.maxScore, 2);
  assert.equal(attempt.percent, 50);
  assert.equal(attempt.passed, false);
  assert.equal(nextState.activeSession, null);
  assert.ok(nextState.mistakes.q2);
  assert.equal(nextState.mistakes.q1, undefined);
  assert.equal(Object.values(nextState.dailyAnswers)[0], 2);

  // Now answer q2 correctly and verify it leaves mistakes bank
  const retry: ActiveExamSession = {
    ...session,
    id: 's2',
    mode: 'mistakes_review',
    questions: [q2],
    answers: { q2: 0 },
  };
  const res2 = finalizeExamSession(retry, nextState, new Date('2026-12-19T10:05:00.000Z'));
  assert.equal(res2.nextState.mistakes.q2, undefined);
});

test('validateImportedCurriculum ensures 5 modules for specialized courses and rejects invalid shapes', () => {
  const valid = validateImportedCurriculum([
    {
      id: 'spec-1',
      grade: '10',
      category: 'specialized',
      title: 'درس تستی',
      modules: [
        {
          number: 1,
          title: 'پودمان اول',
          questions: [
            {
              type: 'mcq',
              text: 'سؤال نمونه؟',
              options: ['الف', 'ب'],
              correct: [0],
              points: 1,
            },
          ],
        },
      ],
    },
  ]);
  assert.equal(valid.valid, true);
  assert.equal(valid.courses[0].modules.length, 5);
  assert.equal(valid.courses[0].modules[0].questions.length, 1);
  assert.equal(valid.courses[0].modules[4].questions.length, 0);

  const invalid = validateImportedCurriculum([{ grade: '9', category: 'specialized', title: '' }]);
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 2);
});

test('getCourseProgress and getGradeSummary compute readiness accurately', () => {
  const course = {
    id: 'c1',
    grade: '10' as const,
    category: 'specialized' as const,
    title: 'تستی',
    description: '',
    accentColor: '#2A6F7B',
    icon: 'Code2' as const,
    modules: createEmptyFiveModules('c1'),
    questions: [],
    defaultDurationMinutes: 10,
    passScore: 60,
  };
  course.modules[0].questions.push({
    id: 'q1',
    type: 'true_false',
    text: 'تست',
    options: ['صحیح', 'غلط'],
    correct: [0],
    explanation: '',
    difficulty: 'easy',
    points: 1,
  });

  const cp = getCourseProgress(course, []);
  assert.equal(cp.totalModules, 5);
  assert.equal(cp.populatedModules, 1);
  assert.equal(cp.progressPercent, 0);

  const gs = getGradeSummary('10', [course], []);
  assert.equal(gs.specializedCount, 1);
  assert.equal(gs.generalCount, 0);
  assert.equal(gs.totalQuestions, 1);
});
