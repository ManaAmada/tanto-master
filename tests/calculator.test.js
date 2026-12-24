const test = require('node:test');
const assert = require('node:assert');
const { TantoCalculator } = require('../js/calculator.js');
const { TantoStorage } = require('../js/storage.js');
const { DEFAULT_QUESTIONS, TARGET_SUBJECTS } = require('../js/questions.js');

test('短答合格率計算 - 初期状態（履歴なし）', () => {
  const result = TantoCalculator.calculate([], DEFAULT_QUESTIONS);
  assert.strictEqual(result.totalAttempts, 0);
  assert.strictEqual(result.displayPassRate, '--%');
  assert.strictEqual(result.rank, '測定中');
});

test('司法試験・予備試験科目定義の検証', () => {
  const expectedSubjects = [
    "憲法", "民法", "刑法", "行政法", "商法・会社法", "民事訴訟法", "刑事訴訟法", "知的財産法", "労働法"
  ];
  assert.deepStrictEqual(TARGET_SUBJECTS, expectedSubjects);
  
  // 各科目の問題が含まれていることを確認
  expectedSubjects.forEach(sub => {
    const hasQ = DEFAULT_QUESTIONS.some(q => q.subject === sub);
    assert.ok(hasQ, `Subject ${sub} should have default questions`);
  });
});

test('短答合格率計算 - 予備試験7科目演習での合格判定（高正答率 A/S判定）', () => {
  const history = [];
  const subjects = ["憲法", "民法", "刑法", "行政法", "商法・会社法", "民事訴訟法", "刑事訴訟法"];
  
  // 各科目3問ずつ計21問、19問正解
  for (let i = 0; i < 21; i++) {
    const sub = subjects[i % subjects.length];
    const isCorrect = i < 19;
    history.push({
      questionId: `q_${i}`,
      subject: sub,
      isCorrect: isCorrect,
      timestamp: new Date().toISOString()
    });
  }

  const result = TantoCalculator.calculate(history, DEFAULT_QUESTIONS);
  assert.strictEqual(result.totalAttempts, 21);
  assert.strictEqual(result.correctCount, 19);
  assert.ok(result.passRate >= 70, `Pass rate should be >= 70% but got ${result.passRate}%`);
  assert.ok(['S', 'A'].includes(result.rank), `Rank should be S or A, got ${result.rank}`);
});

test('短答合格率計算 - 選択科目（知的財産法・労働法）を含む足切り検知', () => {
  const history = [
    { questionId: 'const_1', subject: '憲法', isCorrect: true },
    { questionId: 'civ_1', subject: '民法', isCorrect: true },
    { questionId: 'crim_1', subject: '刑法', isCorrect: true },
    { questionId: 'ip_sel_1', subject: '知的財産法', isCorrect: false },
    { questionId: 'ip_sel_2', subject: '知的財産法', isCorrect: false },
    { questionId: 'ip_sel_3', subject: '知的財産法', isCorrect: false }
  ];

  const result = TantoCalculator.calculate(history, DEFAULT_QUESTIONS);
  assert.strictEqual(result.hasCutoffRisk, true);
  assert.strictEqual(result.weakSubject, '知的財産法');
  assert.ok(result.advice.includes('足切りライン'));
});

test('ストレージ機能 - 履歴追加と誤答抽出', () => {
  TantoStorage.clearAllData();
  
  TantoStorage.addHistoryEntry({
    questionId: 'const_1',
    subject: '憲法',
    selectedAnswer: 0,
    correctAnswer: 1,
    isCorrect: false
  });

  TantoStorage.addHistoryEntry({
    questionId: 'civ_1',
    subject: '民法',
    selectedAnswer: 0,
    correctAnswer: 0,
    isCorrect: true
  });

  const history = TantoStorage.getHistory();
  assert.strictEqual(history.length, 2);

  const wrongIds = TantoStorage.getUnresolvedWrongQuestionIds();
  assert.deepStrictEqual(wrongIds, ['const_1']);
});
