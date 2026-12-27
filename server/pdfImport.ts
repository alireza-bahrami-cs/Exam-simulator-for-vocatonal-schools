import crypto from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import type { PdfImportDraftQuestion, QuestionType } from '../src/types/arena';

export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB limit

export function isValidPdfBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 5 || buffer.length > MAX_PDF_BYTES) return false;
  // Standard PDF header signature: %PDF-
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

export interface PdfExtractResult {
  text: string;
  pageCount: number;
  noTextDetected: boolean;
}

/** Extracts selectable text from a PDF buffer using lightweight unpdf (no AI, no OCR). */
export async function extractPdfText(buffer: Buffer): Promise<PdfExtractResult> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const result = await extractText(pdf, { mergePages: true });
  const raw = typeof result.text === 'string' ? result.text : '';
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const nonWsLen = cleaned.replace(/\s+/g, '').length;
  return {
    text: cleaned,
    pageCount: result.totalPages || 0,
    noTextDetected: nonWsLen < 40,
  };
}

/** Splits an extracted PDF text into question section + inline answer key section if present. */
export function splitInlineAnswerKey(fullText: string): {
  questionText: string;
  answerText: string;
} {
  if (!fullText) return { questionText: '', answerText: '' };
  const marker = /(?:^|\n)\s*(?:answer\s*key|پاسخ\s*نامه|کلید\s*آزمون)\s*[:：]?/i;
  const match = marker.exec(fullText);
  if (!match) {
    return { questionText: fullText, answerText: '' };
  }
  const idx = match.index;
  return {
    questionText: fullText.slice(0, idx).trim(),
    answerText: fullText.slice(idx).trim(),
  };
}

/** Parses simple numbered answer lines (e.g. "1.1- Inventor", "4.1) c) was working", "10.3- b.False") into a map. */
export function parseAnswerKeyMap(answerText: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!answerText.trim()) return map;

  const lines = answerText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Match e.g. "1.1- Inventor", "2.3 - belief", "5) ...", "10.3- b.False"
  const lineRe = /^(\d+(?:\.\d+)?)\s*[-–.)\s:]\s*(.+)$/;
  let currentKey: string | null = null;
  for (const line of lines) {
    if (/^(answer\s*key|پاسخ\s*نامه|کلید\s*آزمون)\s*[:：]?$/i.test(line)) continue;
    const m = lineRe.exec(line);
    if (m) {
      currentKey = m[1].trim();
      map.set(currentKey, m[2].trim());
    } else if (currentKey && !/^\d+$/.test(line)) {
      const prev = map.get(currentKey) ?? '';
      map.set(currentKey, `${prev} ${line}`.trim());
    }
  }
  return map;
}

function detectOptions(block: string): { stem: string; options: string[] } {
  // Detect inline or multiline options a) ... b) ... c) ... d) ...
  const optRe = /(?:^|\s)[aA-dD1-4]\s*[).]\s*([^]*?)(?=(?:\s+[aA-dD1-4]\s*[).]\s)|$)/g;
  const labels = block.match(/(?:^|\s)([aA][).]|[bB][).]|[cC][).]|[dD][).])/g);
  if (!labels || labels.length < 2) {
    return { stem: block.trim(), options: [] };
  }
  const firstOptIdx = block.search(/(?:^|\s)[aA][).]\s/);
  if (firstOptIdx === -1) return { stem: block.trim(), options: [] };
  const stem = block.slice(0, firstOptIdx).trim();
  const rest = block.slice(firstOptIdx).trim();
  const options: string[] = [];
  let m: RegExpExecArray | null;
  const localRe = /[aA-dD]\s*[).]\s*([\s\S]*?)(?=(?:\s+[aA-dD]\s*[).]\s)|$)/g;
  while ((m = localRe.exec(rest)) !== null) {
    const val = m[1].trim();
    if (val) options.push(val);
  }
  void optRe;
  return { stem: stem || block.trim(), options: options.length >= 2 ? options : [] };
}

function guessCorrectFromAnswerText(
  type: QuestionType,
  options: string[],
  rawAnswer: string,
): { correct: (number | string)[]; acceptedAnswers: string[] } {
  const ans = rawAnswer.trim();
  if (!ans) return { correct: type === 'mcq' || type === 'true_false' ? [0] : [''], acceptedAnswers: [] };

  if (type === 'true_false') {
    const lower = ans.toLowerCase();
    const isFalse = /\b(false|fasle|f|غلط|نادرست)\b/.test(lower);
    const isTrue = /\b(true|t|صحیح|درست)\b/.test(lower);
    if (isFalse && !isTrue) return { correct: [1], acceptedAnswers: [] };
    return { correct: [0], acceptedAnswers: [] };
  }

  if (type === 'mcq' && options.length >= 2) {
    const letterMatch = /^([a-dA-D])\s*[).]?/.exec(ans);
    if (letterMatch) {
      const idx = letterMatch[1].toLowerCase().charCodeAt(0) - 97;
      if (idx >= 0 && idx < options.length) {
        return { correct: [idx], acceptedAnswers: [] };
      }
    }
    const lower = ans.toLowerCase();
    const byText = options.findIndex((o) => lower.includes(o.toLowerCase()) || o.toLowerCase() === lower);
    if (byText !== -1) return { correct: [byText], acceptedAnswers: [] };
    return { correct: [0], acceptedAnswers: [] };
  }

  return { correct: [ans], acceptedAnswers: [] };
}

/** Rule-based question parser producing editable draft items (never auto-inserted into live bank). */
export function parseDraftQuestionsFromText(
  questionText: string,
  answerText = '',
): PdfImportDraftQuestion[] {
  if (!questionText.trim()) return [];
  const answerMap = parseAnswerKeyMap(answerText);

  const lines = questionText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Start a new draft question when a line begins with e.g. "1. ", "1.1 - ", "2) ", "سؤال 1:"
  const qStartRe = /^(?:سؤال\s*)?(\d+(?:\.\d+)?)\s*[-–.)]\s+(.+)$/;
  const rawItems: { num: string; lines: string[] }[] = [];
  let active: { num: string; lines: string[] } | null = null;

  for (const line of lines) {
    // Ignore isolated page numbers
    if (/^\d{1,2}$/.test(line)) continue;
    const m = qStartRe.exec(line);
    if (m) {
      if (active) rawItems.push(active);
      active = { num: m[1].trim(), lines: [m[2].trim()] };
    } else if (active) {
      active.lines.push(line);
    }
  }
  if (active) rawItems.push(active);

  return rawItems.map((item) => {
    const joined = item.lines.join(' ').replace(/\s+/g, ' ').trim();
    const { stem, options } = detectOptions(joined);
    const rawAns = answerMap.get(item.num) ?? '';
    const isTf =
      /\btrue\s*[/\\-]\s*false\b|صحیح\s*[/\\-]\s*غلط/i.test(joined) ||
      (options.length === 2 &&
        options.every((o) => /^(true|false|صحیح|غلط)$/i.test(o.trim())));

    let type: QuestionType = 'descriptive';
    if (isTf) type = 'true_false';
    else if (options.length >= 2) type = 'mcq';

    const { correct, acceptedAnswers } = guessCorrectFromAnswerText(
      type,
      type === 'true_false' ? ['True (صحیح)', 'False (غلط)'] : options,
      rawAns,
    );

    return {
      id: `draft-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      numberLabel: item.num,
      type,
      text: stem,
      options: type === 'true_false' ? ['صحیح', 'غلط'] : options,
      correct,
      acceptedAnswers,
      explanation: '',
      difficulty: 'medium',
      points: 1,
      status: 'pending',
    };
  });
}
