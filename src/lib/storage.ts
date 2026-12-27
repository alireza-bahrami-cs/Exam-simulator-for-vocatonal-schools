import { SEED_COURSES } from '../data/seedCourses';
import type { CourseItem, UserState } from '../types/curriculum';
import { DEFAULT_DAILY_GOAL } from './progress';

const COURSES_STORAGE_KEY = 'honarestan_exam_courses_v1';
const USER_STORAGE_KEY = 'honarestan_exam_user_v1';

export const DEFAULT_USER_STATE: UserState = {
  selectedGrade: null,
  dailyGoal: DEFAULT_DAILY_GOAL,
  dailyAnswers: {},
  attempts: [],
  mistakes: {},
  activeSession: null,
};

export function loadCourses(): CourseItem[] {
  try {
    const raw = window.localStorage.getItem(COURSES_STORAGE_KEY);
    if (!raw) return SEED_COURSES;
    const parsed = JSON.parse(raw) as CourseItem[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return SEED_COURSES;
  } catch {
    return SEED_COURSES;
  }
}

export function saveCourses(courses: CourseItem[]): void {
  try {
    window.localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(courses));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetCoursesToSeed(): CourseItem[] {
  try {
    window.localStorage.removeItem(COURSES_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return SEED_COURSES;
}

export function loadUserState(): UserState {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_STATE;
    const parsed = JSON.parse(raw) as Partial<UserState>;
    return {
      selectedGrade: parsed.selectedGrade === '10' || parsed.selectedGrade === '11' ? parsed.selectedGrade : null,
      dailyGoal: typeof parsed.dailyGoal === 'number' && parsed.dailyGoal > 0 ? parsed.dailyGoal : DEFAULT_DAILY_GOAL,
      dailyAnswers: parsed.dailyAnswers && typeof parsed.dailyAnswers === 'object' ? parsed.dailyAnswers : {},
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      mistakes: parsed.mistakes && typeof parsed.mistakes === 'object' ? parsed.mistakes : {},
      activeSession: parsed.activeSession ?? null,
    };
  } catch {
    return DEFAULT_USER_STATE;
  }
}

export function saveUserState(state: UserState): void {
  try {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
