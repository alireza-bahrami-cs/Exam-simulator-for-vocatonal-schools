import type { ContentBlock, Difficulty, Grade, QuestionType } from '../shared/types';

export type SeedBlock = Omit<ContentBlock, 'id'>;

export function h(text: string): SeedBlock {
  return { type: 'heading', text };
}
export function sh(text: string): SeedBlock {
  return { type: 'subheading', text };
}
export function p(text: string): SeedBlock {
  return { type: 'paragraph', text };
}
export function ul(items: string[], ordered = false): SeedBlock {
  return { type: 'list', items, ordered };
}
export function table(rows: string[][]): SeedBlock {
  return { type: 'table', rows };
}
export function code(language: string, text: string): SeedBlock {
  return { type: 'code', language, text };
}
export function tip(text: string, title = 'نکته طلایی'): SeedBlock {
  return { type: 'callout', tone: 'tip', title, text };
}
export function warn(text: string, title = 'مراقب باش!'): SeedBlock {
  return { type: 'callout', tone: 'warning', title, text };
}
export function example(text: string, title = 'مثال'): SeedBlock {
  return { type: 'callout', tone: 'example', title, text };
}
export function summary(text: string, title = 'جمع‌بندی'): SeedBlock {
  return { type: 'callout', tone: 'summary', title, text };
}
export function math(text: string): SeedBlock {
  return { type: 'math', text };
}
export function image(src: string, alt: string, caption?: string): SeedBlock {
  return { type: 'image', src, alt, caption };
}
export function quote(text: string): SeedBlock {
  return { type: 'quote', text };
}

export interface SeedQuestion {
  type: QuestionType;
  text: string;
  options?: string[];
  correct: (string | number)[];
  explanation: string;
  difficulty: Difficulty;
  points?: number;
  tags?: string[];
  image?: string;
}

export interface SeedContent {
  title: string;
  subtitle: string;
  description: string;
  status?: 'draft' | 'published';
  blocks: SeedBlock[];
}

export interface SeedModule {
  title: string;
  description: string;
  icon?: string;
  questions: SeedQuestion[];
  content: SeedContent;
}

export interface SeedSubject {
  grade: Grade;
  title: string;
  description: string;
  image?: string;
  icon: string;
  color: string;
  hasModules: boolean;
  hasSimulator: boolean;
  simulatorQuestionCount?: number;
  modules?: SeedModule[];
  questions?: SeedQuestion[];
  content?: SeedContent[];
  draftContent?: SeedContent;
}

/** Helper to keep question definitions terse. */
export function q(
  type: QuestionType,
  text: string,
  options: string[],
  correct: (string | number)[],
  explanation: string,
  difficulty: Difficulty = 'easy',
  tags: string[] = [],
  points = 1,
): SeedQuestion {
  return { type, text, options, correct, explanation, difficulty, tags, points };
}
