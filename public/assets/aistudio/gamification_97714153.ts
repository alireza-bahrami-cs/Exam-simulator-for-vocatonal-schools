import type { BadgeDefinition } from './types';

const LEVEL_TITLES = [
  'تازه‌کار پرانگیزه',
  'کاوشگر کنجکاو',
  'برنامه‌نویس نوپا',
  'حل‌کننده مسئله',
  'مهندس داده',
  'معمار دیجیتال',
  'استاد کد',
  'افسانه پویندگان',
];

export const LEVEL_STEP = 100;

/** Total XP required to enter a level (1-based). */
export function xpThresholdForLevel(level: number): number {
  const l = Math.max(1, level);
  return (LEVEL_STEP * (l - 1) * l) / 2;
}

export interface LevelInfo {
  level: number;
  levelTitle: string;
  xpIntoLevel: number;
  xpForLevel: number;
  levelProgress: number; // 0..100 within current level
  xpToNextLevel: number;
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  while (xpThresholdForLevel(level + 1) <= safeXp) level += 1;
  const start = xpThresholdForLevel(level);
  const next = xpThresholdForLevel(level + 1);
  const xpForLevel = next - start;
  const xpIntoLevel = safeXp - start;
  return {
    level,
    levelTitle: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    xpIntoLevel,
    xpForLevel,
    levelProgress: xpForLevel > 0 ? Math.round((xpIntoLevel / xpForLevel) * 100) : 0,
    xpToNextLevel: Math.max(0, next - safeXp),
  };
}

export const XP_RULES = {
  perCorrectAnswer: 10,
  perfectBonus: 25,
  challengeBonus: 8,
  simulatorBonus: 12,
  coinsPerCorrect: 2,
  coinsPassBonus: 5,
  dailyGoalTarget: 10,
};

export const BADGE_DEFINITIONS: (BadgeDefinition & { sortOrder: number })[] = [
  {
    code: 'first_step',
    title: 'اولین قدم',
    description: 'اولین آزمون خود را کامل کن',
    icon: 'Footprints',
    color: '#2563EB',
    sortOrder: 1,
  },
  {
    code: 'questions_25',
    title: 'بیست‌وپنج سؤالی',
    description: 'در مجموع به ۲۵ سؤال پاسخ بده',
    icon: 'Target',
    color: '#0EA5E9',
    sortOrder: 2,
  },
  {
    code: 'questions_100',
    title: 'صد سؤالی',
    description: 'در مجموع به ۱۰۰ سؤال پاسخ بده',
    icon: 'Zap',
    color: '#F59E0B',
    sortOrder: 3,
  },
  {
    code: 'perfect_score',
    title: 'نمره کامل',
    description: 'در یک آزمون نمره ۱۰۰٪ بگیر',
    icon: 'Crown',
    color: '#F59E0B',
    sortOrder: 4,
  },
  {
    code: 'streak_3',
    title: 'سه‌روزه داغ',
    description: '۳ روز پیاپی در سامانه تمرین کن',
    icon: 'Flame',
    color: '#F97316',
    sortOrder: 5,
  },
  {
    code: 'streak_7',
    title: 'هفته بی‌نقص',
    description: '۷ روز پیاپی در سامانه تمرین کن',
    icon: 'CalendarCheck',
    color: '#EF4444',
    sortOrder: 6,
  },
  {
    code: 'challenger',
    title: 'چالش‌پذیر',
    description: '۳ آزمون چالشی را با قبولی تمام کن',
    icon: 'Swords',
    color: '#7C3AED',
    sortOrder: 7,
  },
  {
    code: 'simulator_pass',
    title: 'خلبان شبیه‌ساز',
    description: 'یک آزمون شبیه‌ساز را با قبولی پشت سر بگذار',
    icon: 'Gauge',
    color: '#06B6D4',
    sortOrder: 8,
  },
  {
    code: 'unit_master',
    title: 'استاد پودمان',
    description: 'یک پودمان یا درس مستقل را ۱۰۰٪ مسلط شو',
    icon: 'Medal',
    color: '#10B981',
    sortOrder: 9,
  },
];

export function xpForAttempt(kind: 'practice' | 'challenge' | 'simulator', correctCount: number, percent: number): number {
  const base = correctCount * XP_RULES.perCorrectAnswer;
  const perfect = percent === 100 ? XP_RULES.perfectBonus : 0;
  const bonus = kind === 'challenge' ? XP_RULES.challengeBonus : kind === 'simulator' ? XP_RULES.simulatorBonus : 0;
  return base + perfect + bonus;
}
