const test = require('node:test');
const assert = require('node:assert');
const { TantoCalculator } = require('../js/calculator.js');
const { TantoStorage } = require('../js/storage.js');
const { DEFAULT_QUESTIONS } = require('../js/questions.js');

test('短答合格率計算 - 初期状態（履歴なし）', () => {
  const result = TantoCalculator.calculate([], DEFAULT_QUESTIONS);
  assert.strictEqual(result.totalAttempts, 0);
  assert.strictEqual(result.displayPassRate, '--%');
  assert.strictEqual(result.rank, '測定中');
});

test('短答合格率計算 - 高正答率（合格圏A/S判定）', () => {
  // 20問中18問正解のテスト履歴
  const history = [];
  for (let i = 0; i < 20; i++) {
    const isCorrect = i < 18; // 90% 正解
    history.push({
      questionId: `q${(i % 10) + 1}`,
      subject: i < 10 ? '特許法・実用新案法' : '意匠法',
      isCorrect: isCorrect,
      timestamp: new Date().toISOString()
    });
  }

  const result = TantoCalculator.calculate(history, DEFAULT_QUESTIONS);
  assert.strictEqual(result.totalAttempts, 20);
  assert.strictEqual(result.correctCount, 18);
  assert.strictEqual(result.overallAccuracy, 90);
  assert.ok(result.passRate >= 70, `Pass rate should be >= 70% but got ${result.passRate}%`);
  assert.ok(['S', 'A'].includes(result.rank), `Rank should be S or A, got ${result.rank}`);
  assert.ok(result.advice.length > 0);
});

test('短答合格率計算 - 足切りリスク警告の検知', () => {
  // 特許法は5問全正解、商標法は4問全不正解
  const history = [
    { questionId: 'q1', subject: '特許法・実用新案法', isCorrect: true },
    { questionId: 'q2', subject: '特許法・実用新案法', isCorrect: true },
    { questionId: 'q3', subject: '特許法・実用新案法', isCorrect: true },
    { questionId: 'q4', subject: '特許法・実用新案法', isCorrect: true },
    { questionId: 'q5', subject: '特許法・実用新案法', isCorrect: true },
    { questionId: 'q9', subject: '商標法', isCorrect: false },
    { questionId: 'q10', subject: '商標法', isCorrect: false },
    { questionId: 'q11', subject: '商標法', isCorrect: false },
    { questionId: 'q19', subject: '商標法', isCorrect: false }
  ];

  const result = TantoCalculator.calculate(history, DEFAULT_QUESTIONS);
  assert.strictEqual(result.hasCutoffRisk, true);
  assert.strictEqual(result.weakSubject, '商標法');
  assert.ok(result.advice.includes('足切りライン'));
});

test('ストレージ機能 - 履歴追加と誤答抽出', () => {
  TantoStorage.clearAllData();
  
  TantoStorage.addHistoryEntry({
    questionId: 'q1',
    subject: '特許法・実用新案法',
    selectedAnswer: 1,
    correctAnswer: 3,
    isCorrect: false
  });

  TantoStorage.addHistoryEntry({
    questionId: 'q2',
    subject: '特許法・実用新案法',
    selectedAnswer: 1,
    correctAnswer: 1,
    isCorrect: true
  });

  const history = TantoStorage.getHistory();
  assert.strictEqual(history.length, 2);

  const wrongIds = TantoStorage.getUnresolvedWrongQuestionIds();
  assert.deepStrictEqual(wrongIds, ['q1']);
});

test('ストレージ機能 - エクスポート & インポート', () => {
  TantoStorage.clearAllData();
  TantoStorage.addHistoryEntry({ questionId: 'q1', subject: '特許法', isCorrect: true });
  TantoStorage.toggleBookmark('q1');

  const exported = TantoStorage.exportAllData();
  assert.strictEqual(exported.history.length, 1);
  assert.deepStrictEqual(exported.bookmarks, ['q1']);

  TantoStorage.clearAllData();
  assert.strictEqual(TantoStorage.getHistory().length, 0);

  TantoStorage.importAllData(exported);
  assert.strictEqual(TantoStorage.getHistory().length, 1);
  assert.strictEqual(TantoStorage.isBookmarked('q1'), true);
});
