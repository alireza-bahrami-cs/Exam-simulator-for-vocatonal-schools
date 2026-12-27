import type {
  ActiveExamSession,
  AttemptAnswerDetail,
  AttemptRecord,
  CourseCategory,
  CourseItem,
  Grade,
  MistakeRecord,
  ModuleItem,
  UserState,
} from '../types/curriculum';
import { gradeAnswer, isAnswered, validateQuestionShape } from './evaluate';
import { getTehranDateKey, shiftDateKey } from './format';

export const DEFAULT_DAILY_GOAL = 10;

export function createEmptyFiveModules(courseId: string, titles?: string[]): ModuleItem[] {
  const defaultTitles = [
    'پودمان اول',
    'پودمان دوم',
    'پودمان سوم',
    'پودمان چهارم',
    'پودمان پنجم',
  ];
  return ([1, 2, 3, 4, 5] as const).map((num, idx) => ({
    id: `${courseId}-m${num}`,
    number: num,
    title: titles?.[idx]?.trim() || defaultTitles[idx],
    description: 'آماده تکمیل درس‌نامه و پرسش‌های این پودمان',
    questions: [],
  }));
}

export function getCourseQuestionCount(course: CourseItem): number {
  if (course.category === 'specialized') {
    return course.modules.reduce((acc, m) => acc + m.questions.length, 0);
  }
  return course.questions.length;
}

export function getCoursePopulatedModuleCount(course: CourseItem): number {
  if (course.category !== 'specialized') return 0;
  return course.modules.filter((m) => m.questions.length > 0).length;
}

export interface ModuleProgress {
  moduleId: string;
  attemptsCount: number;
  bestPercent: number | null;
  lastPercent: number | null;
  status: 'empty' | 'not_started' | 'in_progress' | 'completed';
}

export function getModuleProgress(
  course: CourseItem,
  mod: ModuleItem,
  attempts: AttemptRecord[],
): ModuleProgress {
  if (mod.questions.length === 0) {
    return {
      moduleId: mod.id,
      attemptsCount: 0,
      bestPercent: null,
      lastPercent: null,
      status: 'empty',
    };
  }
  const relevant = attempts.filter(
    (a) => a.courseId === course.id && a.moduleId === mod.id && a.mode !== 'mistakes_review',
  );
  if (relevant.length === 0) {
    return {
      moduleId: mod.id,
      attemptsCount: 0,
      bestPercent: null,
      lastPercent: null,
      status: 'not_started',
    };
  }
  const bestPercent = Math.max(...relevant.map((a) => a.percent));
  const lastPercent = relevant[0]?.percent ?? null;
  const passed = relevant.some((a) => a.passed);
  return {
    moduleId: mod.id,
    attemptsCount: relevant.length,
    bestPercent,
    lastPercent,
    status: passed ? 'completed' : 'in_progress',
  };
}

export interface CourseProgress {
  courseId: string;
  questionCount: number;
  totalModules: number;
  populatedModules: number;
  completedModules: number;
  attemptsCount: number;
  bestPercent: number | null;
  /** 0..100 readiness based on best scores across populated modules or course attempts */
  progressPercent: number;
  isCompleted: boolean;
}

export function getCourseProgress(course: CourseItem, attempts: AttemptRecord[]): CourseProgress {
  const questionCount = getCourseQuestionCount(course);
  const courseAttempts = attempts.filter(
    (a) => a.courseId === course.id && a.mode !== 'mistakes_review',
  );

  if (course.category === 'specialized') {
    const populated = course.modules.filter((m) => m.questions.length > 0);
    const modProgresses = course.modules.map((m) => getModuleProgress(course, m, attempts));
    const completedModules = modProgresses.filter((p) => p.status === 'completed').length;
    const scoreValues = populated.map((m) => {
      const mp = modProgresses.find((x) => x.moduleId === m.id);
      return mp?.bestPercent ?? 0;
    });
    const progressPercent =
      populated.length > 0
        ? Math.round(scoreValues.reduce((s, v) => s + v, 0) / populated.length)
        : 0;
    const nonNullScores = modProgresses
      .map((m) => m.bestPercent)
      .filter((v): v is number => v !== null);
    const bestPercent = nonNullScores.length > 0 ? Math.max(...nonNullScores) : null;
    return {
      courseId: course.id,
      questionCount,
      totalModules: course.modules.length,
      populatedModules: populated.length,
      completedModules,
      attemptsCount: courseAttempts.length,
      bestPercent,
      progressPercent,
      isCompleted: populated.length > 0 && completedModules === populated.length,
    };
  }

  const bestPercent =
    courseAttempts.length > 0 ? Math.max(...courseAttempts.map((a) => a.percent)) : null;
  const isCompleted = courseAttempts.some((a) => a.passed);
  return {
    courseId: course.id,
    questionCount,
    totalModules: 0,
    populatedModules: 0,
    completedModules: 0,
    attemptsCount: courseAttempts.length,
    bestPercent,
    progressPercent: bestPercent ?? 0,
    isCompleted,
  };
}

export interface GradeSummary {
  grade: Grade;
  totalCourses: number;
  specializedCount: number;
  generalCount: number;
  totalQuestions: number;
  completedCourses: number;
  completedModules: number;
  totalPopulatedModules: number;
  overallProgress: number;
  attemptsCount: number;
}

export function getGradeSummary(
  grade: Grade,
  courses: CourseItem[],
  attempts: AttemptRecord[],
): GradeSummary {
  const gradeCourses = courses.filter((c) => c.grade === grade);
  const specialized = gradeCourses.filter((c) => c.category === 'specialized');
  const general = gradeCourses.filter((c) => c.category === 'general');
  const progresses = gradeCourses.map((c) => getCourseProgress(c, attempts));
  const readyCourses = progresses.filter((p) => p.questionCount > 0);
  const overallProgress =
    readyCourses.length > 0
      ? Math.round(
          readyCourses.reduce((acc, p) => acc + p.progressPercent, 0) / readyCourses.length,
        )
      : 0;
  return {
    grade,
    totalCourses: gradeCourses.length,
    specializedCount: specialized.length,
    generalCount: general.length,
    totalQuestions: progresses.reduce((acc, p) => acc + p.questionCount, 0),
    completedCourses: progresses.filter((p) => p.isCompleted).length,
    completedModules: progresses.reduce((acc, p) => acc + p.completedModules, 0),
    totalPopulatedModules: progresses.reduce((acc, p) => acc + p.populatedModules, 0),
    overallProgress,
    attemptsCount: attempts.filter((a) => a.grade === grade && a.mode !== 'mistakes_review').length,
  };
}

export function computeStreakDays(
  dailyAnswers: Record<string, number>,
  todayKey: string = getTehranDateKey(),
): number {
  const todayCount = dailyAnswers[todayKey] ?? 0;
  let cursor = todayCount > 0 ? todayKey : shiftDateKey(todayKey, -1);
  if ((dailyAnswers[cursor] ?? 0) <= 0) return 0;

  let streak = 0;
  while ((dailyAnswers[cursor] ?? 0) > 0 && streak < 365) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export interface DailyActivityPoint {
  dateKey: string;
  count: number;
  isToday: boolean;
}

export function getLastSevenDaysActivity(
  dailyAnswers: Record<string, number>,
  todayKey: string = getTehranDateKey(),
): DailyActivityPoint[] {
  const points: DailyActivityPoint[] = [];
  for (let i = -6; i <= 0; i += 1) {
    const key = shiftDateKey(todayKey, i);
    points.push({
      dateKey: key,
      count: dailyAnswers[key] ?? 0,
      isToday: i === 0,
    });
  }
  return points;
}

export function finalizeExamSession(
  session: ActiveExamSession,
  prevState: UserState,
  now: Date = new Date(),
): { attempt: AttemptRecord; nextState: UserState } {
  const submittedAt = now.toISOString();
  const submittedDate = getTehranDateKey(now);
  const startedMs = new Date(session.startedAt).getTime();
  const durationSeconds = Math.max(1, Math.round((now.getTime() - startedMs) / 1000));

  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  let answeredCount = 0;

  const details: AttemptAnswerDetail[] = session.questions.map((q) => {
    const userAnswer = session.answers[q.id] ?? null;
    if (isAnswered(userAnswer)) answeredCount += 1;
    const outcome = gradeAnswer(q, userAnswer);
    const pts = Number(q.points) || 1;
    maxScore += pts;
    score += outcome.earned;
    if (outcome.isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      userAnswer,
      correctAnswer: outcome.correctAnswer,
      isCorrect: outcome.isCorrect,
      earned: outcome.earned,
      maxPoints: pts,
    };
  });

  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const passed = percent >= session.passScore;

  const attempt: AttemptRecord = {
    id: `att-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    courseId: session.courseId,
    courseTitle: session.courseTitle,
    grade: session.grade,
    category: session.category,
    moduleId: session.moduleId,
    moduleNumber: session.moduleNumber,
    moduleTitle: session.moduleTitle,
    mode: session.mode,
    score: Math.round(score * 10) / 10,
    maxScore: Math.round(maxScore * 10) / 10,
    percent,
    correctCount,
    totalCount: session.questions.length,
    passed,
    durationSeconds,
    submittedAt,
    submittedDate,
    answers: details,
    questionSnapshots: session.questions,
  };

  // Update daily answered count
  const prevToday = prevState.dailyAnswers[submittedDate] ?? 0;
  const nextDailyAnswers = {
    ...prevState.dailyAnswers,
    [submittedDate]: prevToday + answeredCount,
  };

  // Update mistakes map
  const nextMistakes: Record<string, MistakeRecord> = { ...prevState.mistakes };
  details.forEach((detail, idx) => {
    const q = session.questions[idx];
    if (detail.isCorrect) {
      if (nextMistakes[q.id]) {
        delete nextMistakes[q.id];
      }
    } else if (isAnswered(detail.userAnswer) || session.mode !== 'practice') {
      const existing = nextMistakes[q.id];
      nextMistakes[q.id] = {
        questionId: q.id,
        courseId: session.courseId,
        courseTitle: session.courseTitle,
        grade: session.grade,
        moduleId: session.moduleId,
        moduleNumber: session.moduleNumber,
        moduleTitle: session.moduleTitle,
        question: q,
        lastUserAnswer: detail.userAnswer,
        wrongCount: existing ? existing.wrongCount + 1 : 1,
        lastWrongAt: submittedAt,
      };
    }
  });

  const nextState: UserState = {
    ...prevState,
    dailyAnswers: nextDailyAnswers,
    attempts: [attempt, ...prevState.attempts].slice(0, 100),
    mistakes: nextMistakes,
    activeSession: null,
  };

  return { attempt, nextState };
}

export interface CurriculumValidationResult {
  valid: boolean;
  courses: CourseItem[];
  errors: string[];
}

export function validateImportedCurriculum(raw: unknown): CurriculumValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(raw)) {
    return { valid: false, courses: [], errors: ['ساختار فایل باید یک آرایه از دروس باشد.'] };
  }
  const courses: CourseItem[] = [];
  raw.forEach((item, cIdx) => {
    const label = `درس شماره ${cIdx + 1}`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label} معتبر نیست.`);
      return;
    }
    const obj = item as Partial<CourseItem>;
    const grade = obj.grade === '10' || obj.grade === '11' ? obj.grade : null;
    const category: CourseCategory | null =
      obj.category === 'specialized' || obj.category === 'general' ? obj.category : null;
    if (!grade) errors.push(`${label}: پایه باید '10' یا '11' باشد.`);
    if (!category) errors.push(`${label}: نوع درس باید 'specialized' یا 'general' باشد.`);
    if (!obj.title || !String(obj.title).trim()) errors.push(`${label}: عنوان درس خالی است.`);
    if (!grade || !category || !obj.title) return;

    const courseId = String(obj.id || `imp-${Date.now()}-${cIdx}`).trim();
    const rawModules = Array.isArray(obj.modules) ? obj.modules : [];
    const normalizedModules: ModuleItem[] = [];

    if (category === 'specialized') {
      for (let num = 1; num <= 5; num += 1) {
        const found = rawModules.find((m) => Number(m?.number) === num) ?? rawModules[num - 1];
        const mQuestions = Array.isArray(found?.questions) ? found.questions : [];
        mQuestions.forEach((q, qIdx) => {
          const qErrs = validateQuestionShape({
            type: String(q?.type ?? ''),
            text: String(q?.text ?? ''),
            options: Array.isArray(q?.options) ? q.options : [],
            correct: Array.isArray(q?.correct) ? q.correct : [],
            points: Number(q?.points ?? 1),
          });
          if (qErrs.length > 0) {
            errors.push(`${obj.title} / پودمان ${num} / سؤال ${qIdx + 1}: ${qErrs[0]}`);
          }
        });
        normalizedModules.push({
          id: found?.id ? String(found.id) : `${courseId}-m${num}`,
          number: num as 1 | 2 | 3 | 4 | 5,
          title: found?.title ? String(found.title).trim() : `پودمان ${num}`,
          description: found?.description ? String(found.description).trim() : '',
          questions: mQuestions.map((q, qIdx) => ({
            id: q.id ? String(q.id) : `${courseId}-m${num}-q${qIdx + 1}`,
            type: q.type,
            text: String(q.text),
            options: Array.isArray(q.options) ? q.options.map(String) : [],
            correct: Array.isArray(q.correct) ? q.correct : [],
            explanation: q.explanation ? String(q.explanation) : '',
            difficulty: q.difficulty === 'medium' || q.difficulty === 'hard' ? q.difficulty : 'easy',
            points: Number(q.points) > 0 ? Number(q.points) : 1,
            tags: Array.isArray(q.tags) ? q.tags.map(String) : [],
          })),
          lesson: found?.lesson,
        });
      }
    }

    const directQuestions = Array.isArray(obj.questions) ? obj.questions : [];
    directQuestions.forEach((q, qIdx) => {
      const qErrs = validateQuestionShape({
        type: String(q?.type ?? ''),
        text: String(q?.text ?? ''),
        options: Array.isArray(q?.options) ? q.options : [],
        correct: Array.isArray(q?.correct) ? q.correct : [],
        points: Number(q?.points ?? 1),
      });
      if (qErrs.length > 0) {
        errors.push(`${obj.title} / سؤال ${qIdx + 1}: ${qErrs[0]}`);
      }
    });

    courses.push({
      id: courseId,
      grade,
      category,
      title: String(obj.title).trim(),
      description: obj.description ? String(obj.description).trim() : '',
      accentColor: obj.accentColor ? String(obj.accentColor) : '#2A6F7B',
      icon: (obj.icon as CourseItem['icon']) || 'BookOpen',
      modules: normalizedModules,
      questions:
        category === 'general'
          ? directQuestions.map((q, qIdx) => ({
              id: q.id ? String(q.id) : `${courseId}-q${qIdx + 1}`,
              type: q.type,
              text: String(q.text),
              options: Array.isArray(q.options) ? q.options.map(String) : [],
              correct: Array.isArray(q.correct) ? q.correct : [],
              explanation: q.explanation ? String(q.explanation) : '',
              difficulty: q.difficulty === 'medium' || q.difficulty === 'hard' ? q.difficulty : 'easy',
              points: Number(q.points) > 0 ? Number(q.points) : 1,
              tags: Array.isArray(q.tags) ? q.tags.map(String) : [],
            }))
          : [],
      lesson: obj.lesson,
      defaultDurationMinutes: Number(obj.defaultDurationMinutes) > 0 ? Number(obj.defaultDurationMinutes) : 10,
      passScore: Number(obj.passScore) > 0 && Number(obj.passScore) <= 100 ? Number(obj.passScore) : 60,
    });
  });

  if (errors.length > 0) {
    return { valid: false, courses: [], errors };
  }
  return { valid: true, courses, errors: [] };
}
