import type {
  AnalyticsOverview,
  Difficulty,
  ExamAttemptRecord,
  GradeId,
  QuestionEntity,
  SmartInsight,
  SubjectCategoryEntity,
  SubjectEntity,
  WrongAnswerRecord,
} from '../src/types/arena';
import { getTehranDateKey, shiftDateKey, toFaDigits } from '../src/lib/format';

/** Computes consecutive active study days ending today (or yesterday grace period). */
export function computeStreakDays(
  dailyAnsweredCounts: Record<string, number>,
  todayKey: string = getTehranDateKey(),
): number {
  const todayCount = dailyAnsweredCounts[todayKey] ?? 0;
  let cursor = todayCount > 0 ? todayKey : shiftDateKey(todayKey, -1);
  if ((dailyAnsweredCounts[cursor] ?? 0) <= 0) return 0;
  let streak = 0;
  while ((dailyAnsweredCounts[cursor] ?? 0) > 0 && streak < 365) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

/** Picks the next question difficulty adaptively based on rolling correctness. */
export function selectNextAdaptiveDifficulty(
  current: Difficulty,
  lastIsCorrect: boolean,
  recentAccuracy: number,
): Difficulty {
  if (lastIsCorrect && recentAccuracy >= 0.66) {
    return current === 'easy' ? 'medium' : 'hard';
  }
  if (!lastIsCorrect && recentAccuracy <= 0.5) {
    return current === 'hard' ? 'medium' : 'easy';
  }
  return current;
}

/** Picks an unseen question closest to the requested adaptive difficulty. */
export function pickAdaptiveQuestion(
  pool: QuestionEntity[],
  usedIds: Set<string>,
  targetDifficulty: Difficulty,
): QuestionEntity | null {
  const remaining = pool.filter((q) => !usedIds.has(q.id));
  if (remaining.length === 0) return null;

  const priorityOrder: Record<Difficulty, Difficulty[]> = {
    easy: ['easy', 'medium', 'hard'],
    medium: ['medium', 'easy', 'hard'],
    hard: ['hard', 'medium', 'easy'],
  };

  for (const diff of priorityOrder[targetDifficulty]) {
    const candidates = remaining.filter((q) => q.difficulty === diff);
    if (candidates.length > 0) {
      return candidates[0];
    }
  }
  return remaining[0];
}

export function buildAnalyticsOverview(params: {
  gradeId: GradeId | null;
  categories: SubjectCategoryEntity[];
  subjects: SubjectEntity[];
  attempts: ExamAttemptRecord[];
  wrongAnswers: WrongAnswerRecord[];
  bestStreak: number;
  todayKey?: string;
}): AnalyticsOverview {
  const todayKey = params.todayKey ?? getTehranDateKey();
  const publishedSubjects = params.subjects.filter(
    (s) => s.isPublished && (!params.gradeId || s.gradeId === params.gradeId),
  );
  const submitted = params.attempts
    .filter((a) => a.status === 'submitted' && (!params.gradeId || a.gradeId === params.gradeId))
    .sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''));

  const totalCorrect = submitted.reduce((s, a) => s + a.correctCount, 0);
  const totalWrong = submitted.reduce((s, a) => s + a.wrongCount, 0);
  const totalQuestionsAnswered = totalCorrect + totalWrong;
  const totalAttempts = submitted.length;
  // Average actual exam scores so it never contradicts bestPercent when questions are left blank
  const averagePercent =
    totalAttempts > 0 ? Math.round(submitted.reduce((s, a) => s + a.percent, 0) / totalAttempts) : 0;
  const bestPercent = totalAttempts > 0 ? Math.max(...submitted.map((a) => a.percent)) : 0;
  const totalPracticeSeconds = submitted.reduce((s, a) => s + (a.durationSeconds || 0), 0);
  const totalPracticeMinutes = Math.round(totalPracticeSeconds / 60);

  // Build daily answered counts across ALL grades for accurate study consistency
  const allDailyCounts: Record<string, number> = {};
  for (const a of params.attempts) {
    if (a.status !== 'submitted' || !a.submittedDate) continue;
    allDailyCounts[a.submittedDate] = (allDailyCounts[a.submittedDate] ?? 0) + a.correctCount + a.wrongCount;
  }
  const streakCount = computeStreakDays(allDailyCounts, todayKey);
  const bestStreak = Math.max(params.bestStreak, streakCount);

  const gradeDailyCounts: Record<string, number> = {};
  for (const a of submitted) {
    if (!a.submittedDate) continue;
    gradeDailyCounts[a.submittedDate] = (gradeDailyCounts[a.submittedDate] ?? 0) + a.correctCount + a.wrongCount;
  }

  const sevenDays = Array.from({ length: 7 }, (_, i) => {
    const key = shiftDateKey(todayKey, i - 6);
    return {
      dateKey: key,
      count: gradeDailyCounts[key] ?? 0,
      isToday: i === 6,
    };
  });

  const scoreTrend = submitted
    .slice(0, 10)
    .reverse()
    .map((a, idx) => ({
      attemptId: a.id,
      label: `#${idx + 1}`,
      percent: a.percent,
      dateKey: a.submittedDate ?? todayKey,
    }));

  const recentAttempts = submitted.slice(0, 5).map((a) => ({
    id: a.id,
    title: a.title,
    subjectTitle: a.subjectTitle,
    mode: a.mode,
    percent: a.percent,
    correctCount: a.correctCount,
    wrongCount: a.wrongCount,
    submittedAt: a.submittedAt,
  }));

  // Per-subject and per-unit mastery
  const subjectPerformance = publishedSubjects.map((subject) => {
    const subjAttempts = submitted.filter((a) => a.subjectId === subject.id && a.mode !== 'mistakes_review');
    const unitStats = subject.units
      .filter((u) => u.isPublished)
      .map((u) => {
        const uAttempts = subjAttempts.filter((a) => a.unitId === u.id);
        const best = uAttempts.length > 0 ? Math.max(...uAttempts.map((a) => a.percent)) : 0;
        const avg =
          uAttempts.length > 0
            ? Math.round(uAttempts.reduce((sum, a) => sum + a.percent, 0) / uAttempts.length)
            : 0;
        const activeQCount = u.questions.filter((q) => q.isActive !== false).length;
        const status: 'empty' | 'not_started' | 'in_progress' | 'mastered' =
          activeQCount === 0
            ? 'empty'
            : uAttempts.length === 0
              ? 'not_started'
              : best >= 80
                ? 'mastered'
                : 'in_progress';
        return {
          unitId: u.id,
          number: u.number,
          title: u.title,
          masteryPercent: uAttempts.length > 0 ? Math.round(best * 0.65 + avg * 0.35) : 0,
          attemptsCount: uAttempts.length,
          status,
        };
      });

    const populatedUnits = unitStats.filter((u) => u.status !== 'empty');
    const compAttempts = subjAttempts.filter((a) => a.scope === 'comprehensive');
    let masteryPercent = 0;
    if (populatedUnits.length > 0) {
      const avgUnits = Math.round(
        populatedUnits.reduce((s, u) => s + u.masteryPercent, 0) / populatedUnits.length,
      );
      masteryPercent =
        compAttempts.length > 0
          ? Math.max(avgUnits, Math.round(Math.max(...compAttempts.map((a) => a.percent))))
          : avgUnits;
    }

    return {
      subjectId: subject.id,
      title: subject.title,
      category: subject.category,
      structureType: subject.structureType,
      masteryPercent,
      attemptsCount: subjAttempts.length,
      questionCount: subject.units.reduce(
        (s, u) => s + (u.isPublished ? u.questions.filter((q) => q.isActive !== false).length : 0),
        0,
      ),
      units: unitStats,
    };
  });

  const sortedCategories = [...params.categories]
    .filter((c) => c.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const byCategory = sortedCategories.map((cat) => {
    const items = subjectPerformance.filter((s) => s.category === cat.id);
    const ready = items.filter((s) => s.questionCount > 0);
    return {
      category: cat.id,
      label: cat.title,
      subjectCount: items.length,
      masteryPercent:
        ready.length > 0 ? Math.round(ready.reduce((s, x) => s + x.masteryPercent, 0) / ready.length) : 0,
      attemptsCount: items.reduce((s, x) => s + x.attemptsCount, 0),
    };
  });

  const gradeWrong = params.wrongAnswers.filter(
    (w) => !w.isResolved && (!params.gradeId || w.gradeId === params.gradeId),
  );

  // Detect real weak spots from attempted units or repeated wrong answers
  const weakSpots: AnalyticsOverview['weakSpots'] = [];
  for (const sp of subjectPerformance) {
    for (const u of sp.units) {
      const wrongInUnit = gradeWrong.filter((w) => w.subjectId === sp.subjectId && w.unitId === u.unitId).length;
      if ((u.attemptsCount > 0 && u.masteryPercent < 70) || wrongInUnit >= 2) {
        weakSpots.push({
          subjectId: sp.subjectId,
          subjectTitle: sp.title,
          unitId: u.unitId,
          unitTitle: u.title,
          masteryPercent: u.masteryPercent,
          attemptsCount: u.attemptsCount,
          wrongCount: wrongInUnit,
        });
      }
    }
  }
  weakSpots.sort((a, b) => a.masteryPercent - b.masteryPercent || b.wrongCount - a.wrongCount);

  // Data-driven recommendations (pure statistical logic, no paid AI APIs)
  const recommendations: SmartInsight[] = [];

  if (gradeWrong.length > 0) {
    recommendations.push({
      id: 'rec-mistakes',
      kind: 'mistakes',
      title: `${toFaDigits(gradeWrong.length)} سؤال در انتظار مرور هوشمند`,
      message: `در ${toFaDigits(gradeWrong.length)} سؤال پاسخ اشتباه ثبت شده است. در بخش مرور هوشمند دوباره پاسخ بدهید تا پس از پاسخ صحیح از صف حذف شوند.`,
      actionLabel: 'مرور هوشمند',
      subjectId: null,
      unitId: null,
      mode: 'mistakes_review',
      scope: 'mistakes',
    });
  }

  if (weakSpots.length > 0) {
    const topWeak = weakSpots[0];
    recommendations.push({
      id: `rec-weak-${topWeak.unitId}`,
      kind: 'weak_spot',
      title: `پیشنهاد تقویت: ${topWeak.unitTitle}`,
      message: `در ${topWeak.unitTitle} درس «${topWeak.subjectTitle}»، تسلط فعلی ${toFaDigits(topWeak.masteryPercent)}٪ است و نیاز به مرور بیشتر دارد.`,
      actionLabel: 'تمرین این بخش',
      subjectId: topWeak.subjectId,
      unitId: topWeak.unitId,
      mode: 'practice',
      scope: 'unit',
    });
  }

  const unstartedSubject = subjectPerformance.find(
    (sp) => sp.questionCount > 0 && sp.units.some((u) => u.status === 'not_started'),
  );
  if (unstartedSubject) {
    const nextUnit = unstartedSubject.units.find((u) => u.status === 'not_started');
    if (nextUnit) {
      recommendations.push({
        id: `rec-start-${nextUnit.unitId}`,
        kind: totalAttempts === 0 ? 'getting_started' : 'challenge_up',
        title: `شروع «${unstartedSubject.title}» · ${nextUnit.title}`,
        message:
          totalAttempts === 0
            ? `برای ثبت اولین ارزیابی و شناسایی نقاط قوت و ضعف، یک آزمون تمرینی از «${unstartedSubject.title}» شروع کن.`
            : `هنوز آزمونی در «${nextUnit.title}» ثبت نکرده‌ای. با یک آزمون کوتاه خودت را بسنج.`,
        actionLabel: totalAttempts === 0 ? 'شروع اولین تمرین' : 'شروع آزمون',
        subjectId: unstartedSubject.subjectId,
        unitId: nextUnit.unitId,
        mode: totalAttempts === 0 ? 'practice' : 'simulator',
        scope: 'unit',
      });
    }
  }

  const readyForComp = subjectPerformance.find(
    (sp) => sp.questionCount >= 6 && sp.masteryPercent >= 65 && sp.attemptsCount >= 1,
  );
  if (readyForComp) {
    recommendations.push({
      id: `rec-comp-${readyForComp.subjectId}`,
      kind: 'comprehensive',
      title: `آماده آزمون جامع «${readyForComp.title}»`,
      message: `با میانگین تسلط ${toFaDigits(readyForComp.masteryPercent)}٪ در این درس، زمان خوبی برای ارزیابی جامع و زمان‌دار است.`,
      actionLabel: 'آزمون جامع درس',
      subjectId: readyForComp.subjectId,
      unitId: null,
      mode: 'simulator',
      scope: 'comprehensive',
    });
  }

  let summaryText =
    'هنوز آزمونی در این پایه ثبت نکرده‌ای. پس از شرکت در اولین آزمون، وضعیت پاسخ‌های صحیح و غلط و نقاط نیازمند مرور اینجا نمایش داده می‌شود.';
  if (totalAttempts > 0) {
    if (weakSpots.length > 0) {
      const w = weakSpots[0];
      summaryText = `در ${toFaDigits(totalAttempts)} آزمون این پایه، به ${toFaDigits(totalCorrect)} سؤال پاسخ صحیح و به ${toFaDigits(totalWrong)} سؤال پاسخ غلط داده‌ای (میانگین نمرات ${toFaDigits(averagePercent)}٪). پیشنهاد کمکیار: مرور «${w.unitTitle}» از درس «${w.subjectTitle}».`;
    } else {
      summaryText = `در ${toFaDigits(totalAttempts)} آزمون این پایه، به ${toFaDigits(totalCorrect)} سؤال پاسخ صحیح و به ${toFaDigits(totalWrong)} سؤال پاسخ غلط داده‌ای (میانگین نمرات ${toFaDigits(averagePercent)}٪). عملکرد تو متعادل است؛ می‌توانی سراغ آزمون‌های جامع بروی.`;
    }
  }

  return {
    gradeId: params.gradeId,
    totalQuestionsAnswered,
    totalCorrect,
    totalWrong,
    totalAttempts,
    averagePercent,
    bestPercent,
    totalPracticeMinutes,
    streakCount,
    bestStreak,
    wrongCount: gradeWrong.length,
    sevenDays,
    scoreTrend,
    recentAttempts,
    byCategory,
    subjectPerformance,
    weakSpots,
    recommendations: recommendations.slice(0, 3),
    summaryText,
  };
}
