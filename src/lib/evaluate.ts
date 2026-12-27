import type { AnswerValue, Question } from '../types/curriculum';

export const DESCRIPTIVE_CORRECT_MESSAGE = 'آفرین! پاسخ شما صحیح است.';
export const DESCRIPTIVE_WRONG_MESSAGE = 'پاسخ شما صحیح نیست. این سؤال به بخش مرور هوشمند اضافه شد.';

/** Normalizes Persian/Arabic text, digits and spacing for fair auto-grading. */
export function normalizeText(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/[\u200c\u200f\u200e\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ة]/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[،؛]/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Strict normalization for Persian/English student names when preventing duplicates. */
export function normalizePersonName(input: unknown): string {
  if (input === null || input === undefined) return '';
  return normalizeText(String(input).replace(/\u200c/g, ''))
    .replace(/[.،,:;'"`!؟?\-_()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compact(input: unknown): string {
  return normalizeText(input).replace(/[\s,.\-_'’`!؟?]+/g, '');
}

function normalizeAnswerPhrase(input: unknown): string {
  return normalizeText(input)
    .replace(/[.,!؟?'"’`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface GradeOutcome {
  isCorrect: boolean;
  earned: number;
  correctAnswer: AnswerValue;
}

type GradableQuestion = {
  type: Question['type'] | 'descriptive';
  options: string[];
  correct: (number | string)[];
  acceptedAnswers?: string[];
  points: number;
};

export function isAnswered(answer: AnswerValue | undefined): boolean {
  if (answer === null || answer === undefined) return false;
  if (typeof answer === 'string') return answer.trim().length > 0;
  if (Array.isArray(answer)) {
    return (
      answer.length > 0 &&
      answer.some((a) => (typeof a === 'string' ? a.trim().length > 0 : a !== null && a !== undefined))
    );
  }
  return true;
}

export function gradeAnswer(question: GradableQuestion, rawAnswer: AnswerValue | undefined): GradeOutcome {
  const points = Number(question.points) || 1;
  const correct = question.correct;
  const wrong: GradeOutcome = { isCorrect: false, earned: 0, correctAnswer: correct as AnswerValue };
  if (!isAnswered(rawAnswer)) return wrong;

  switch (question.type) {
    case 'mcq':
    case 'true_false': {
      const expected = Number(correct[0]);
      let given = rawAnswer;
      if (Array.isArray(given)) given = given[0] ?? null;
      const num = typeof given === 'number' ? given : Number(String(given).trim());
      const ok = Number.isInteger(num) && num === expected;
      return { isCorrect: ok, earned: ok ? points : 0, correctAnswer: correct as AnswerValue };
    }
    case 'multi': {
      const expected = correct.map((v) => Number(v)).sort((a, b) => a - b);
      let givenArr: number[] = [];
      if (Array.isArray(rawAnswer)) {
        givenArr = rawAnswer.map((v) => Number(v)).filter((n) => Number.isInteger(n));
      } else {
        givenArr = String(rawAnswer)
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n));
      }
      const uniqueGiven = [...new Set(givenArr)].sort((a, b) => a - b);
      const ok = uniqueGiven.length === expected.length && uniqueGiven.every((v, i) => v === expected[i]);
      return { isCorrect: ok, earned: ok ? points : 0, correctAnswer: correct as AnswerValue };
    }
    case 'fill_blank':
    case 'short_answer':
    case 'descriptive': {
      const allAcceptable = [...correct, ...(question.acceptedAnswers ?? [])];
      const acceptedNorm = allAcceptable.map((c) => normalizeAnswerPhrase(c)).filter(Boolean);
      const givenNorm = normalizeAnswerPhrase(rawAnswer);
      if (!givenNorm) return wrong;
      let ok = acceptedNorm.includes(givenNorm);
      if (!ok) {
        const givenCompact = compact(rawAnswer);
        ok = givenCompact.length > 0 && allAcceptable.some((a) => compact(a) === givenCompact);
      }
      return { isCorrect: ok, earned: ok ? points : 0, correctAnswer: correct as AnswerValue };
    }
    case 'matching': {
      const expected = correct.map((c) => normalizeText(c));
      if (!Array.isArray(rawAnswer)) return wrong;
      if (rawAnswer.length !== expected.length) return wrong;
      const ok = expected.every((exp, i) => normalizeText(rawAnswer[i]) === exp);
      return { isCorrect: ok, earned: ok ? points : 0, correctAnswer: correct as AnswerValue };
    }
    default:
      return wrong;
  }
}

export function formatAnswerForDisplay(
  question: { type: Question['type'] | 'descriptive'; options: string[] },
  answer: AnswerValue | undefined,
): string {
  if (!isAnswered(answer)) return 'پاسخ داده نشده';

  switch (question.type) {
    case 'mcq': {
      const idx = Array.isArray(answer) ? Number(answer[0]) : Number(answer);
      return question.options[idx] ?? 'نامشخص';
    }
    case 'true_false': {
      const idx = Array.isArray(answer) ? Number(answer[0]) : Number(answer);
      return idx === 0 ? 'صحیح' : idx === 1 ? 'غلط' : 'نامشخص';
    }
    case 'multi': {
      const indices = Array.isArray(answer)
        ? answer.map(Number)
        : String(answer)
            .split(',')
            .map((v) => Number(v.trim()));
      const labels = indices
        .filter((i) => Number.isInteger(i) && question.options[i] !== undefined)
        .map((i) => question.options[i]);
      return labels.length > 0 ? labels.join('، ') : 'نامشخص';
    }
    case 'fill_blank':
    case 'short_answer':
    case 'descriptive': {
      if (Array.isArray(answer)) return answer.map(String).join(' / ');
      return String(answer);
    }
    case 'matching': {
      if (!Array.isArray(answer)) return String(answer);
      return question.options
        .map((left, idx) => `${left} ← ${answer[idx] ? String(answer[idx]) : '؟'}`)
        .join('  |  ');
    }
    default:
      return String(answer);
  }
}

export function validateQuestionShape(input: {
  type: string;
  text: string;
  options: string[];
  correct: (number | string)[];
  acceptedAnswers?: string[];
  points: number;
}): string[] {
  const errors: string[] = [];
  if (!input.text || !input.text.trim()) errors.push('متن سؤال نمی‌تواند خالی باشد.');
  if (!(input.points > 0)) errors.push('بارم سؤال باید بزرگ‌تر از صفر باشد.');
  const options = Array.isArray(input.options) ? input.options : [];
  const correct = Array.isArray(input.correct) ? input.correct : [];
  const accepted = Array.isArray(input.acceptedAnswers) ? input.acceptedAnswers : [];

  if (input.type === 'mcq') {
    if (options.filter((o) => String(o).trim()).length < 2) errors.push('سؤال چهارگزینه‌ای حداقل به دو گزینه نیاز دارد.');
    if (correct.length !== 1 || !Number.isInteger(Number(correct[0]))) {
      errors.push('برای سؤال چهارگزینه‌ای باید یک گزینه صحیح انتخاب شود.');
    } else if (Number(correct[0]) < 0 || Number(correct[0]) >= options.length) {
      errors.push('گزینه صحیح خارج از محدوده گزینه‌هاست.');
    }
    if (options.some((o) => !String(o).trim())) errors.push('متن گزینه‌ها نمی‌تواند خالی باشد.');
  } else if (input.type === 'true_false') {
    if (correct.length !== 1 || ![0, 1].includes(Number(correct[0]))) {
      errors.push('پاسخ صحیح/غلط باید یکی از گزینه‌های صحیح یا غلط باشد.');
    }
  } else if (input.type === 'multi') {
    if (options.filter((o) => String(o).trim()).length < 2) errors.push('سؤال چندپاسخی حداقل به دو گزینه نیاز دارد.');
    const idx = correct.map((c) => Number(c));
    if (idx.length < 1 || idx.some((i) => !Number.isInteger(i) || i < 0 || i >= options.length)) {
      errors.push('حداقل یک گزینه صحیح معتبر انتخاب کنید.');
    }
    if (new Set(idx).size !== idx.length) errors.push('گزینه‌های صحیح نباید تکراری باشند.');
  } else if (input.type === 'fill_blank' || input.type === 'short_answer' || input.type === 'descriptive') {
    const combined = [...correct, ...accepted].map((c) => String(c).trim()).filter(Boolean);
    if (combined.length < 1) {
      errors.push('حداقل یک پاسخ صحیح متنی وارد کنید.');
    }
  } else if (input.type === 'matching') {
    const lefts = options;
    const rights = correct.map((c) => String(c));
    if (lefts.length < 2) errors.push('سؤال تطبیقی حداقل به دو زوج نیاز دارد.');
    if (lefts.length !== rights.length) errors.push('تعداد ستون‌های چپ و راست باید برابر باشد.');
    if ([...lefts, ...rights].some((v) => !String(v).trim())) errors.push('هیچ‌یک از زوج‌های تطبیقی نمی‌تواند خالی باشد.');
    if (new Set(lefts.map(normalizeText)).size !== lefts.length) errors.push('موارد ستون چپ نباید تکراری باشند.');
    if (new Set(rights.map(normalizeText)).size !== rights.length) errors.push('موارد ستون راست نباید تکراری باشند.');
  } else {
    errors.push('نوع سؤال نامعتبر است.');
  }
  return errors;
}

/** Deterministic-capable shuffle using provided random fn (defaults to Math.random). */
export function shuffleStrings(items: string[], rng: () => number = Math.random): string[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
