import assert from 'node:assert/strict';
import test from 'node:test';
import { gradeAnswer, normalizeText, validateQuestionShape } from './evaluate';

test('normalizeText handles Persian/Arabic letters, digits, ZWNJ, and whitespace', () => {
  assert.equal(normalizeText('يَـك  ۱۲۳'), 'یک 123');
  assert.equal(normalizeText('أحمد\u200cپور'), 'احمد پور');
  assert.equal(normalizeText('  [1, 3, 5] '), '[1, 3, 5]');
});

test('gradeAnswer grades mcq and true_false accurately', () => {
  const mcq = { type: 'mcq' as const, options: ['a', 'b', 'c'], correct: [1], points: 2 };
  assert.deepEqual(gradeAnswer(mcq, 1), { isCorrect: true, earned: 2, correctAnswer: [1] });
  assert.equal(gradeAnswer(mcq, 0).isCorrect, false);
  assert.equal(gradeAnswer(mcq, null).isCorrect, false);

  const tf = { type: 'true_false' as const, options: ['صحیح', 'غلط'], correct: [0], points: 1 };
  assert.equal(gradeAnswer(tf, 0).isCorrect, true);
  assert.equal(gradeAnswer(tf, 1).isCorrect, false);
});

test('gradeAnswer grades multi-select regardless of order', () => {
  const multi = { type: 'multi' as const, options: ['a', 'b', 'c', 'd'], correct: [0, 2], points: 3 };
  assert.equal(gradeAnswer(multi, [2, 0]).isCorrect, true);
  assert.equal(gradeAnswer(multi, [2, 0]).earned, 3);
  assert.equal(gradeAnswer(multi, [0]).isCorrect, false);
  assert.equal(gradeAnswer(multi, [0, 2, 3]).isCorrect, false);
});

test('gradeAnswer grades fill_blank and short_answer with compact fallback', () => {
  const short = { type: 'short_answer' as const, options: [], correct: ['[1, 3, 5]'], points: 1 };
  assert.equal(gradeAnswer(short, '[1,3,5]').isCorrect, true);
  assert.equal(gradeAnswer(short, '[۱, ۳, ۵]').isCorrect, true);
  assert.equal(gradeAnswer(short, '[1, 2, 5]').isCorrect, false);

  const blank = { type: 'fill_blank' as const, options: [], correct: ['تورفتگی', 'indentation'], points: 2 };
  assert.equal(gradeAnswer(blank, '  تورفتگي  ').isCorrect, true);
  assert.equal(gradeAnswer(blank, 'Indentation').isCorrect, true);
});

test('gradeAnswer grades matching questions', () => {
  const match = {
    type: 'matching' as const,
    options: ['int', 'str'],
    correct: ['عدد صحیح', 'رشته متنی'],
    points: 2,
  };
  assert.equal(gradeAnswer(match, ['عدد صحیح', 'رشته متنی']).isCorrect, true);
  assert.equal(gradeAnswer(match, ['رشته متنی', 'عدد صحیح']).isCorrect, false);
  assert.equal(gradeAnswer(match, ['عدد صحیح']).isCorrect, false);
});

test('validateQuestionShape catches invalid inputs', () => {
  const badMcq = validateQuestionShape({
    type: 'mcq',
    text: '',
    options: ['only one'],
    correct: [5],
    points: 0,
  });
  assert.ok(badMcq.length >= 3);

  const goodMatch = validateQuestionShape({
    type: 'matching',
    text: 'تطبیق دهید',
    options: ['A', 'B'],
    correct: ['1', '2'],
    points: 1,
  });
  assert.equal(goodMatch.length, 0);
});
