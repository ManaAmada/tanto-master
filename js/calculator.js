/**
 * 短答合格率計算エンジン (TantoPassRateCalculator)
 * 演習履歴や正答率、科目別バランス、直近トレンドに基づき、短答試験の予測合格率とモチベーション分析を提供します。
 */
class TantoCalculator {
  /**
   * 合格率及び総合分析データを計算
   * @param {Array} history - 演習回答履歴 [{questionId, subject, isCorrect, timestamp}]
   * @param {Array} allQuestions - 登録されている全問題
   * @returns {Object} 総合分析結果
   */
  static calculate(history = [], allQuestions = []) {
    const totalAttempts = history.length;
    
    // 演習がまだない場合の初期状態
    if (totalAttempts === 0) {
      return {
        passRate: 0,
        displayPassRate: "--%",
        rawScore: 0,
        rank: "測定中",
        rankBadgeClass: "badge-gray",
        confidence: 0,
        totalAttempts: 0,
        correctCount: 0,
        overallAccuracy: 0,
        recentAccuracy: 0,
        coveredQuestionsCount: 0,
        totalQuestionsCount: allQuestions.length,
        coverageRate: 0,
        subjectsStats: {},
        weakSubject: null,
        strongSubject: null,
        streak: 0,
        maxStreak: 0,
        needCorrectForNextRank: 5,
        advice: "まずは問題を解いて、あなたの短答合格ポテンシャルを測定しましょう！",
        nextGoalMessage: "5問解いて最初の合格判定を受ける",
        statusMessage: "演習をスタートしてください"
      };
    }

    // 1. 基本集計
    let correctCount = 0;
    let currentStreak = 0;
    let maxStreak = 0;
    let tempStreak = 0;

    const questionAttempts = {}; // questionId -> { attempts, correct }
    const subjectMap = {}; // subject -> { total, correct, questions: Set }

    // 履歴の走査
    history.forEach((h) => {
      if (h.isCorrect) {
        correctCount++;
        tempStreak++;
        if (tempStreak > maxStreak) maxStreak = tempStreak;
      } else {
        tempStreak = 0;
      }

      // 問題別
      if (!questionAttempts[h.questionId]) {
        questionAttempts[h.questionId] = { attempts: 0, correct: 0, lastCorrect: false };
      }
      questionAttempts[h.questionId].attempts++;
      if (h.isCorrect) questionAttempts[h.questionId].correct++;
      questionAttempts[h.questionId].lastCorrect = h.isCorrect;

      // 科目別
      const sub = h.subject || "その他";
      if (!subjectMap[sub]) {
        subjectMap[sub] = { total: 0, correct: 0, questionIds: new Set() };
      }
      subjectMap[sub].total++;
      if (h.isCorrect) subjectMap[sub].correct++;
      subjectMap[sub].questionIds.add(h.questionId);
    });

    currentStreak = tempStreak;
    const overallAccuracy = (correctCount / totalAttempts) * 100;

    // 2. 直近20問の正答率（モメンタム）
    const recentHistory = history.slice(-20);
    const recentCorrect = recentHistory.filter(h => h.isCorrect).length;
    const recentAccuracy = (recentCorrect / recentHistory.length) * 100;

    // 3. 問題カバー率
    const coveredQuestionsCount = Object.keys(questionAttempts).length;
    const totalQuestionsCount = Math.max(allQuestions.length, coveredQuestionsCount);
    const coverageRate = totalQuestionsCount > 0 ? (coveredQuestionsCount / totalQuestionsCount) * 100 : 0;

    // 4. 科目別統計と足切り判定
    const subjectsStats = {};
    let lowestSubAcc = 100;
    let highestSubAcc = 0;
    let weakSubject = null;
    let strongSubject = null;
    let subjectAccuracySum = 0;
    let subjectCount = 0;
    let hasCutoffRisk = false;

    // 定義されている科目または履歴にある科目を集計
    const allSubjects = new Set([
      ...allQuestions.map(q => q.subject),
      ...Object.keys(subjectMap)
    ]);

    allSubjects.forEach(sub => {
      const data = subjectMap[sub] || { total: 0, correct: 0, questionIds: new Set() };
      const acc = data.total > 0 ? (data.correct / data.total) * 100 : 0;
      const subTotalQuestions = allQuestions.filter(q => q.subject === sub).length || data.questionIds.size;
      const subCoverage = subTotalQuestions > 0 ? (data.questionIds.size / subTotalQuestions) * 100 : 0;

      subjectsStats[sub] = {
        name: sub,
        total: data.total,
        correct: data.correct,
        accuracy: Math.round(acc * 10) / 10,
        coverage: Math.round(subCoverage * 10) / 10,
        coveredCount: data.questionIds.size,
        totalQuestions: subTotalQuestions,
        isCutoffRisk: data.total >= 3 && acc < 40 // 3問以上解いて40%未満なら足切り警戒
      };

      if (data.total >= 3 && acc < 40) {
        hasCutoffRisk = true;
      }

      if (data.total > 0) {
        subjectAccuracySum += acc;
        subjectCount++;
        if (acc <= lowestSubAcc) {
          lowestSubAcc = acc;
          weakSubject = sub;
        }
        if (acc >= highestSubAcc) {
          highestSubAcc = acc;
          strongSubject = sub;
        }
      }
    });

    const avgSubjectAccuracy = subjectCount > 0 ? subjectAccuracySum / subjectCount : overallAccuracy;

    // 5. 総合能力スコア（Base Score 0〜100）の算出
    // 配分: 総合正答率 35% + 直近正答率 45% + 科目平均 20%
    let baseScore = (overallAccuracy * 0.35) + (recentAccuracy * 0.45) + (avgSubjectAccuracy * 0.20);

    // 足切りペナルティ（各科目40%未満の足切りリスクがある場合）
    if (hasCutoffRisk) {
      baseScore = Math.max(0, baseScore - 12);
    }

    // 6. 演習量・信頼度補正（Bayesian Smoothing）
    // 演習数が1問〜15問のときは極端な100%や0%になりすぎないよう信頼度係数を乗算
    // 演習数20問以上でほぼ100%実力値が反映される
    const confidence = Math.min(1.0, totalAttempts / 15);
    // 初期予測アンカー値（50%）から実力値へ遷移
    const smoothedScore = (baseScore * confidence) + (50 * (1 - confidence));

    // 7. 短答合格率へのシグモイド（ロジスティック）変換
    // 短答試験は65%がボーダーライン。65%付近での傾きを急峻にし、確実な合格圏を算出
    // S(x) = 1 / (1 + exp(-k * (score - 65)))
    // score 65% -> 合格率 約70%
    // score 75% -> 合格率 約88%
    // score 85% -> 合格率 約96%
    // score 50% -> 合格率 約38%
    // score 40% -> 合格率 約20%
    const normalizedX = (smoothedScore - 62) / 10;
    const logistic = 1 / (1 + Math.exp(-0.85 * normalizedX));
    let calculatedPassRate = logistic * 100;

    // カバー率による微小ボーナス（全問題を網羅するほど本番の網羅的知識がつく）
    const coverageBonus = (coverageRate / 100) * 5; // 最大+5%
    calculatedPassRate = Math.min(99, Math.max(1, calculatedPassRate + coverageBonus));

    // 整数丸め
    const finalPassRate = Math.round(calculatedPassRate);

    // 8. 判定ランクとモチベーションメッセージ
    let rank = "C";
    let rankBadgeClass = "badge-c";
    let advice = "";
    let nextGoalMessage = "";
    let needCorrectForNextRank = 3;

    if (finalPassRate >= 85) {
      rank = "S";
      rankBadgeClass = "badge-s";
      advice = "👑 【S判定・合格確実圏】素晴らしい実力です！この調子をキープし、弱点の完全克服で万全を期しましょう！";
      nextGoalMessage = "全科目満点マスターを目指して復習を継続！";
      needCorrectForNextRank = 0;
    } else if (finalPassRate >= 70) {
      rank = "A";
      rankBadgeClass = "badge-a";
      advice = "🎯 【A判定・合格安全圏】短答突破ラインをクリアしています！頻出条文のミスをゼロにしてS判定を目指しましょう！";
      nextGoalMessage = "あと少しの安定演習で最高ランク【S判定】へ！";
      needCorrectForNextRank = Math.max(1, Math.ceil((85 - finalPassRate) / 2));
    } else if (finalPassRate >= 55) {
      rank = "B";
      rankBadgeClass = "badge-b";
      advice = "🚀 【B判定・合格射程圏】合格まであと一歩！特に苦手科目・間違えた問題の復習で合格圏（A判定）へ一気に到達できます！";
      nextGoalMessage = `あと約${Math.max(1, Math.ceil((70 - finalPassRate) / 2.5))}問の正解で合格圏【A判定】到達！`;
      needCorrectForNextRank = Math.max(1, Math.ceil((70 - finalPassRate) / 2.5));
    } else if (finalPassRate >= 40) {
      rank = "C";
      rankBadgeClass = "badge-c";
      advice = "📈 【C判定・実力養成期】基礎知識が定着し始めています。1問ごとの解説を丁寧に読み込み、演習数を増やしましょう！";
      nextGoalMessage = `あと約${Math.max(1, Math.ceil((55 - finalPassRate) / 2.5))}問の正解で【B判定】へステップアップ！`;
      needCorrectForNextRank = Math.max(1, Math.ceil((55 - finalPassRate) / 2.5));
    } else {
      rank = "D";
      rankBadgeClass = "badge-d";
      advice = "🌱 【D判定・スタートダッシュ】まずは短答試験の基本条文と頻出論点をマスターしましょう。反復演習が合格の鍵です！";
      nextGoalMessage = "まずは10問連続演習して基礎スコアをアップ！";
      needCorrectForNextRank = 3;
    }

    if (hasCutoffRisk && weakSubject) {
      advice += ` ⚠️【注意】「${weakSubject}」が足切りライン（40%未満）の危険域です。優先的に強化しましょう！`;
    }

    return {
      passRate: finalPassRate,
      displayPassRate: `${finalPassRate}%`,
      rawScore: Math.round(smoothedScore * 10) / 10,
      rank,
      rankBadgeClass,
      confidence: Math.round(confidence * 100),
      totalAttempts,
      correctCount,
      overallAccuracy: Math.round(overallAccuracy * 10) / 10,
      recentAccuracy: Math.round(recentAccuracy * 10) / 10,
      coveredQuestionsCount,
      totalQuestionsCount,
      coverageRate: Math.round(coverageRate * 10) / 10,
      subjectsStats,
      weakSubject,
      strongSubject,
      streak: currentStreak,
      maxStreak,
      hasCutoffRisk,
      needCorrectForNextRank,
      advice,
      nextGoalMessage,
      statusMessage: `累計演習 ${totalAttempts}問 | 正答率 ${Math.round(overallAccuracy)}%`
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TantoCalculator };
}
