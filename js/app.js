/**
 * 短答Master 司法試験・予備試験 専用メインコントローラー
 * 【基本7科目】憲法、民法、刑法、行政法、商法・会社法、民事訴訟法、刑事訴訟法
 * 【選択科目】知的財産法、労働法
 */
document.addEventListener("DOMContentLoaded", () => {
  // アプリケーション状態
  const state = {
    allQuestions: [],
    currentQuizList: [],
    currentIndex: 0,
    currentSessionCorrect: 0,
    currentSelectedOption: null,
    isAnswerSubmitted: false,
    currentMode: "random",
    currentSubjectFilter: "all",
    quizLimit: 10,
    activeTab: "quiz-tab"
  };

  // 全問題のロード（プリセット + カスタム）
  function loadQuestions() {
    const custom = TantoStorage.getCustomQuestions();
    state.allQuestions = [...DEFAULT_QUESTIONS, ...custom];
    updateSubjectDropdowns();
  }

  // 科目選択ドロップダウンの更新
  function updateSubjectDropdowns() {
    const questions = state.allQuestions;
    const subSelect = document.getElementById("select-quiz-subject");
    if (!subSelect) return;

    const baseSubjects = ["憲法", "民法", "刑法", "行政法", "商法・会社法", "民事訴訟法", "刑事訴訟法"];
    const electiveSubjects = ["知的財産法", "労働法"];
    
    // カスタム科目があれば追加
    const otherSubjects = Array.from(new Set(questions.map(q => q.subject)))
      .filter(s => !baseSubjects.includes(s) && !electiveSubjects.includes(s) && s);

    let html = `<option value="all">全法律科目横断（全${questions.length}問）</option>`;
    
    html += `<optgroup label="【基本7科目】">`;
    baseSubjects.forEach(sub => {
      const count = questions.filter(q => q.subject === sub).length;
      html += `<option value="${sub}">${sub} (${count}問)</option>`;
    });
    html += `</optgroup>`;

    html += `<optgroup label="【選択科目】">`;
    electiveSubjects.forEach(sub => {
      const count = questions.filter(q => q.subject === sub).length;
      html += `<option value="${sub}">${sub} (${count}問)</option>`;
    });
    html += `</optgroup>`;

    if (otherSubjects.length > 0) {
      html += `<optgroup label="【追加科目】">`;
      otherSubjects.forEach(sub => {
        const count = questions.filter(q => q.subject === sub).length;
        html += `<option value="${sub}">${sub} (${count}問)</option>`;
      });
      html += `</optgroup>`;
    }

    const currentVal = subSelect.value;
    subSelect.innerHTML = html;
    if (currentVal && Array.from(subSelect.options).some(o => o.value === currentVal)) {
      subSelect.value = currentVal;
    }
  }

  // --- トップ常時合格率 & ダッシュボードの更新 ---
  function updatePassRateDashboard() {
    const history = TantoStorage.getHistory();
    const stats = TantoCalculator.calculate(history, state.allQuestions);
    const consecutiveDays = TantoStorage.getConsecutiveDays();

    // 1. ヒーローセクション円形ゲージと数値
    const gaugeFill = document.getElementById("hero-gauge-fill");
    const gaugeText = document.getElementById("hero-gauge-text");
    const heroRankBadge = document.getElementById("hero-rank-badge");
    const heroStreakText = document.getElementById("hero-streak-text");
    const heroAdvice = document.getElementById("hero-advice");
    const heroNextGoal = document.getElementById("hero-next-goal");

    // ヘッダー固定ミニバッジ
    const headerPassRate = document.getElementById("header-passrate");
    const headerRankTag = document.getElementById("header-rank-tag");

    const passRateVal = stats.totalAttempts > 0 ? stats.passRate : 0;
    const displayText = stats.displayPassRate;

    // SVG円形ゲージの計算 (円周 = 2 * PI * r = 2 * 3.14159 * 52 ≈ 326.7)
    const circumference = 2 * Math.PI * 52;
    if (gaugeFill) {
      gaugeFill.style.strokeDasharray = `${circumference}`;
      const offset = circumference - (circumference * passRateVal / 100);
      gaugeFill.style.strokeDashoffset = stats.totalAttempts > 0 ? offset : circumference;

      // ランクに応じたカラー
      if (stats.rank === "S") gaugeFill.style.stroke = "#fbbf24";
      else if (stats.rank === "A") gaugeFill.style.stroke = "#34d399";
      else if (stats.rank === "B") gaugeFill.style.stroke = "#60a5fa";
      else if (stats.rank === "C") gaugeFill.style.stroke = "#fb923c";
      else gaugeFill.style.stroke = "#38bdf8";
    }

    if (gaugeText) {
      gaugeText.textContent = displayText;
    }

    if (heroRankBadge) {
      heroRankBadge.className = `rank-badge ${stats.rankBadgeClass}`;
      heroRankBadge.innerHTML = stats.totalAttempts > 0 ? `<span>判定:</span> <strong>${stats.rank}</strong>` : "<span>未判定</span>";
    }

    if (heroStreakText) {
      heroStreakText.innerHTML = `🔥 正解連勝: <strong>${stats.streak}</strong>問 | 📅 連続学習: <strong>${consecutiveDays}</strong>日`;
    }

    if (heroAdvice) {
      heroAdvice.textContent = stats.advice;
    }

    if (heroNextGoal) {
      heroNextGoal.innerHTML = `🎯 <strong>次の目標:</strong> ${stats.nextGoalMessage}`;
    }

    // ヘッダー側
    if (headerPassRate) headerPassRate.textContent = displayText;
    if (headerRankTag) {
      headerRankTag.className = `header-rank-tag ${stats.rankBadgeClass}`;
      headerRankTag.textContent = stats.rank;
    }

    // サマリー数値
    const statAttempts = document.getElementById("stat-total-attempts");
    const statAccuracy = document.getElementById("stat-accuracy");
    const statRecent = document.getElementById("stat-recent-acc");
    const statCoverage = document.getElementById("stat-coverage");

    if (statAttempts) statAttempts.textContent = `${stats.totalAttempts} 問`;
    if (statAccuracy) statAccuracy.textContent = stats.totalAttempts > 0 ? `${stats.overallAccuracy}%` : "--%";
    if (statRecent) statRecent.textContent = stats.totalAttempts > 0 ? `${stats.recentAccuracy}%` : "--%";
    if (statCoverage) statCoverage.textContent = `${stats.coveredQuestionsCount} / ${stats.totalQuestionsCount} (${stats.coverageRate}%)`;

    // 弱点復習バッジの更新
    updateReviewBadges();
  }

  // 復習バッジ数
  function updateReviewBadges() {
    const wrongIds = TantoStorage.getUnresolvedWrongQuestionIds();
    const bookmarks = TantoStorage.getBookmarks();
    
    const wrongBadge = document.getElementById("badge-wrong-count");
    const bmBadge = document.getElementById("badge-bookmark-count");
    const tabWrongBadge = document.getElementById("tab-wrong-badge");

    if (wrongBadge) wrongBadge.textContent = `${wrongIds.length}問`;
    if (bmBadge) bmBadge.textContent = `${bookmarks.length}問`;
    if (tabWrongBadge) {
      tabWrongBadge.textContent = wrongIds.length;
      tabWrongBadge.style.display = wrongIds.length > 0 ? "inline-block" : "none";
    }
  }

  // --- 演習の開始 ---
  function startQuiz(mode, subjectFilter = "all", limit = 10) {
    state.currentMode = mode;
    state.currentSubjectFilter = subjectFilter;
    state.currentIndex = 0;
    state.currentSessionCorrect = 0;
    state.isAnswerSubmitted = false;
    state.currentSelectedOption = null;

    let pool = [...state.allQuestions];

    // モード別フィルタリング
    if (mode === "subject" && subjectFilter !== "all") {
      pool = pool.filter(q => q.subject === subjectFilter);
    } else if (mode === "wrong") {
      const wrongIds = TantoStorage.getUnresolvedWrongQuestionIds();
      pool = pool.filter(q => wrongIds.includes(q.id));
      if (pool.length === 0) {
        showToast("復習対象の間違えた問題はありません！素晴らしいです！", "info");
        return;
      }
    } else if (mode === "bookmark") {
      const bookmarks = TantoStorage.getBookmarks();
      pool = pool.filter(q => bookmarks.includes(q.id));
      if (pool.length === 0) {
        showToast("ブックマークされた問題がありません。", "info");
        return;
      }
    }

    // シャッフル
    pool = pool.sort(() => Math.random() - 0.5);

    // 件数制限
    if (limit > 0 && limit < pool.length) {
      pool = pool.slice(0, limit);
    }

    state.currentQuizList = pool;

    if (state.currentQuizList.length === 0) {
      showToast("該当する問題がありません。", "warning");
      return;
    }

    // 画面切り替え
    document.getElementById("quiz-setup-view").style.display = "none";
    document.getElementById("quiz-session-view").style.display = "block";
    document.getElementById("quiz-result-view").style.display = "none";

    renderQuestion();
  }

  // --- 問題の描画 ---
  function renderQuestion() {
    const q = state.currentQuizList[state.currentIndex];
    if (!q) return;

    state.isAnswerSubmitted = false;
    state.currentSelectedOption = null;

    // ヘッダー情報
    document.getElementById("quiz-progress-text").textContent = `第 ${state.currentIndex + 1} 問 / 全 ${state.currentQuizList.length} 問`;
    const progressPercent = ((state.currentIndex + 1) / state.currentQuizList.length) * 100;
    document.getElementById("quiz-progress-fill").style.width = `${progressPercent}%`;

    // 科目・分野
    document.getElementById("quiz-subject-tag").textContent = q.subject;
    document.getElementById("quiz-category-tag").textContent = q.category || "";

    // ブックマークボタン
    const isBm = TantoStorage.isBookmarked(q.id);
    const bmBtn = document.getElementById("btn-quiz-bookmark");
    bmBtn.innerHTML = isBm ? "★ ブックマーク中" : "☆ ブックマーク";
    bmBtn.style.color = isBm ? "var(--warning)" : "inherit";

    // 問題文
    document.getElementById("quiz-question-text").textContent = q.question;

    // 選択肢
    const optionsContainer = document.getElementById("quiz-options-container");
    optionsContainer.innerHTML = "";

    q.options.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.className = "option-btn";
      btn.innerHTML = `<span class="option-num">${idx + 1}</span> <span>${optText}</span>`;
      btn.addEventListener("click", () => handleSelectOption(idx));
      optionsContainer.appendChild(btn);
    });

    // 解説ボックス非表示
    document.getElementById("quiz-explanation-box").style.display = "none";
    document.getElementById("btn-submit-answer").style.display = "inline-flex";
    document.getElementById("btn-submit-answer").disabled = true;
    document.getElementById("btn-next-question").style.display = "none";
  }

  // 選択肢選択ハンドラ
  function handleSelectOption(idx) {
    if (state.isAnswerSubmitted) return;
    state.currentSelectedOption = idx;

    const btns = document.querySelectorAll("#quiz-options-container .option-btn");
    btns.forEach((btn, i) => {
      if (i === idx) {
        btn.classList.add("selected");
        btn.style.borderColor = "var(--primary)";
        btn.style.background = "var(--primary-light)";
      } else {
        btn.classList.remove("selected");
        btn.style.borderColor = "";
        btn.style.background = "";
      }
    });

    document.getElementById("btn-submit-answer").disabled = false;
  }

  // 解答確定
  function submitAnswer() {
    if (state.currentSelectedOption === null || state.isAnswerSubmitted) return;
    state.isAnswerSubmitted = true;

    const q = state.currentQuizList[state.currentIndex];
    const isCorrect = state.currentSelectedOption === q.correctAnswer;

    if (isCorrect) {
      state.currentSessionCorrect++;
    }

    // 履歴に保存（即座に永続化）
    TantoStorage.addHistoryEntry({
      questionId: q.id,
      subject: q.subject,
      selectedAnswer: state.currentSelectedOption,
      correctAnswer: q.correctAnswer,
      isCorrect: isCorrect
    });

    // 選択肢の色付け
    const btns = document.querySelectorAll("#quiz-options-container .option-btn");
    btns.forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.correctAnswer) {
        btn.classList.add("correct");
      } else if (i === state.currentSelectedOption) {
        btn.classList.add("incorrect");
      }
    });

    // 解説の表示
    const expBox = document.getElementById("quiz-explanation-box");
    const expTitle = document.getElementById("exp-result-title");
    const expRef = document.getElementById("exp-reference");
    const expOptionsList = document.getElementById("exp-options-list");
    const expCaseCard = document.getElementById("exp-case-card");
    const expCaseName = document.getElementById("exp-case-name");
    const expCaseBody = document.getElementById("exp-case-body");
    const expArgCard = document.getElementById("exp-arg-card");
    const expArgTitle = document.getElementById("exp-arg-title");
    const expArgBody = document.getElementById("exp-arg-body");
    const expBody = document.getElementById("exp-text");

    expTitle.innerHTML = isCorrect
      ? "🎉 <span style='color:var(--success)'>正解！</span>"
      : `❌ <span style='color:var(--danger)'>不正解...（正解は 肢${q.correctAnswer + 1}）</span>`;
    
    expRef.textContent = q.reference ? `【根拠条文・判例】 ${q.reference}` : "";

    // 1. 各肢の個別解説
    expOptionsList.innerHTML = "";
    if (q.optionExplanations && Array.isArray(q.optionExplanations)) {
      q.optionExplanations.forEach((text, i) => {
        const item = document.createElement("div");
        item.className = "opt-exp-item";
        if (i === q.correctAnswer) item.classList.add("correct-choice");
        if (i === state.currentSelectedOption && !isCorrect) item.classList.add("user-wrong-choice");

        item.innerHTML = `<strong>肢 ${i + 1}:</strong> ${text}`;
        expOptionsList.appendChild(item);
      });
      expOptionsList.style.display = "flex";
      expBody.style.display = "none";
    } else {
      expOptionsList.style.display = "none";
      expBody.style.display = "block";
      expBody.textContent = q.explanation || "解説はありません。";
    }

    // 2. 関連重要判例カード
    if (q.cases && q.cases.summary) {
      expCaseName.textContent = q.cases.name ? `（${q.cases.name}）` : "";
      expCaseBody.textContent = q.cases.summary;
      expCaseCard.style.display = "block";
    } else {
      expCaseCard.style.display = "none";
    }

    // 3. 論文重要論証カード
    if (q.arguments && q.arguments.body) {
      expArgTitle.textContent = q.arguments.title || "【論文直結！重要論証パターン】";
      expArgBody.textContent = q.arguments.body;
      expArgCard.style.display = "block";
    } else {
      expArgCard.style.display = "none";
    }

    expBox.style.display = "block";

    // ボタン切り替え
    document.getElementById("btn-submit-answer").style.display = "none";
    const nextBtn = document.getElementById("btn-next-question");
    nextBtn.style.display = "inline-flex";
    nextBtn.textContent = state.currentIndex + 1 >= state.currentQuizList.length ? "結果を見る ➔" : "次の問題へ ➔";

    // トップ常時合格率を即座に再計算・更新
    updatePassRateDashboard();
  }

  // 次の問題へ
  function nextQuestion() {
    state.currentIndex++;
    if (state.currentIndex < state.currentQuizList.length) {
      renderQuestion();
    } else {
      finishQuizSession();
    }
  }

  // --- 演習セッション終了・結果画面 ---
  function finishQuizSession() {
    const total = state.currentQuizList.length;
    const correct = state.currentSessionCorrect;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    // セッションの保存
    TantoStorage.saveSession({
      mode: state.currentMode,
      subject: state.currentSubjectFilter === "all" ? "全科目" : state.currentSubjectFilter,
      total: total,
      correct: correct
    });

    // 画面切り替え
    document.getElementById("quiz-session-view").style.display = "none";
    document.getElementById("quiz-result-view").style.display = "block";

    // 結果表示
    document.getElementById("result-score-text").textContent = `${total} 問中 ${correct} 問正解 (${accuracy}%)`;
    
    const iconEl = document.getElementById("result-icon");
    const msgEl = document.getElementById("result-message");

    if (accuracy >= 80) {
      iconEl.textContent = "🏆";
      msgEl.textContent = "素晴らしい正答率です！短答試験突破へ向けて着実に前進しています！";
    } else if (accuracy >= 60) {
      iconEl.textContent = "👏";
      msgEl.textContent = "合格ライン付近の実力です！間違えた問題を復習して盤石にしましょう！";
    } else {
      iconEl.textContent = "💪";
      msgEl.textContent = "お疲れ様でした！間違えた問題の条文と解説をしっかり復習しましょう！";
    }

    // 合格率の最新状態
    const stats = TantoCalculator.calculate(TantoStorage.getHistory(), state.allQuestions);
    document.getElementById("result-passrate-badge").textContent = `予測合格率: ${stats.displayPassRate} (判定: ${stats.rank})`;

    updatePassRateDashboard();
    renderAnalysisTab();
  }

  // --- 分析・履歴タブの描画 ---
  function renderAnalysisTab() {
    const history = TantoStorage.getHistory();
    const sessions = TantoStorage.getSessions();
    const stats = TantoCalculator.calculate(history, state.allQuestions);

    // 科目別プログレスバー
    const subjectListContainer = document.getElementById("subject-stats-list");
    if (!subjectListContainer) return;
    subjectListContainer.innerHTML = "";

    const subjects = Object.values(stats.subjectsStats);
    if (subjects.length === 0) {
      subjectListContainer.innerHTML = "<p style='color:var(--text-muted);'>演習履歴がありません。問題を解くと科目別分析が表示されます。</p>";
    } else {
      subjects.forEach(sub => {
        const row = document.createElement("div");
        row.className = "subject-item-row";

        let color = "var(--primary)";
        if (sub.accuracy >= 75) color = "var(--success)";
        else if (sub.isCutoffRisk) color = "var(--danger)";
        else if (sub.accuracy < 55) color = "var(--warning)";

        const cutoffAlert = sub.isCutoffRisk ? "<span style='color:var(--danger); font-size:0.75rem; font-weight:700;'>⚠️足切り警戒</span>" : "";

        row.innerHTML = `
          <div>
            <div style="font-weight:700; font-size:0.9rem;">${sub.name}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${sub.coveredCount}/${sub.totalQuestions}問演習 ${cutoffAlert}</div>
          </div>
          <div>
            <div class="subject-bar-track">
              <div class="subject-bar-fill" style="width: ${sub.accuracy}%; background: ${color};"></div>
            </div>
          </div>
          <div style="text-align:right; font-weight:700; font-size:0.95rem; color: ${color};">
            ${sub.total > 0 ? sub.accuracy + "%" : "--%"}
            <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">(${sub.correct}/${sub.total})</span>
          </div>
        `;
        subjectListContainer.appendChild(row);
      });
    }

    // 演習履歴タイムライン
    const historyListContainer = document.getElementById("session-history-list");
    if (!historyListContainer) return;
    historyListContainer.innerHTML = "";

    if (sessions.length === 0) {
      historyListContainer.innerHTML = "<p style='color:var(--text-muted);'>まだ演習履歴がありません。</p>";
    } else {
      sessions.slice(0, 15).forEach(s => {
        const date = new Date(s.timestamp);
        const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
        const item = document.createElement("div");
        item.className = "history-card";
        item.innerHTML = `
          <div>
            <span style="font-weight:700;">${s.subject}</span>
            <span style="font-size:0.78rem; color:var(--text-muted); margin-left:8px;">${dateStr}</span>
          </div>
          <div style="font-weight:700; color: ${s.accuracy >= 70 ? 'var(--success)' : (s.accuracy < 50 ? 'var(--danger)' : 'var(--warning)')}">
            ${s.correct} / ${s.total} 問 (${s.accuracy}%)
          </div>
        `;
        historyListContainer.appendChild(item);
      });
    }

    // 間違えた問題一覧
    renderWrongQuestionsList();
  }

  // 間違えた問題一覧の描画
  function renderWrongQuestionsList() {
    const wrongListContainer = document.getElementById("wrong-questions-list");
    if (!wrongListContainer) return;
    wrongListContainer.innerHTML = "";

    const wrongIds = TantoStorage.getUnresolvedWrongQuestionIds();
    const wrongQuestions = state.allQuestions.filter(q => wrongIds.includes(q.id));

    if (wrongQuestions.length === 0) {
      wrongListContainer.innerHTML = "<p style='color:var(--success); font-weight:600;'>🎉 現在、未解決の間違えた問題はありません！</p>";
      return;
    }

    wrongQuestions.forEach(q => {
      const card = document.createElement("div");
      card.className = "card";
      card.style.padding = "16px";
      card.style.marginBottom = "14px";

      let optionsDetail = "";
      if (q.optionExplanations && Array.isArray(q.optionExplanations)) {
        optionsDetail = `<div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">` +
          q.optionExplanations.map((exp, idx) =>
            `<div style="font-size:0.82rem; padding:6px 10px; border-radius:4px; background:${idx === q.correctAnswer ? 'rgba(16,185,129,0.1)' : 'var(--bg-card)'}; border-left:3px solid ${idx === q.correctAnswer ? 'var(--success)' : 'var(--border-color)'};">
              <strong>肢${idx + 1}:</strong> ${exp}
            </div>`
          ).join('') + `</div>`;
      } else {
        optionsDetail = `<div style="font-size:0.82rem; color:var(--text-muted); margin-top:6px;">${q.explanation || ''}</div>`;
      }

      let caseDetail = "";
      if (q.cases && q.cases.summary) {
        caseDetail = `<div style="margin-top:8px; font-size:0.8rem; background:#f8fafc; padding:8px; border-radius:6px; border-left:3px solid #6366f1;">
          <strong>📖 【判例】${q.cases.name || ''}:</strong> ${q.cases.summary}
        </div>`;
      }

      let argDetail = "";
      if (q.arguments && q.arguments.body) {
        argDetail = `<div style="margin-top:8px; font-size:0.8rem; background:#fffbeb; padding:8px; border-radius:6px; border-left:3px solid var(--accent); color:#78350f;">
          <strong>✍️ ${q.arguments.title || '【重要論証】'}:</strong> ${q.arguments.body}
        </div>`;
      }

      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span class="subject-badge">${q.subject}</span>
          <span style="font-size:0.8rem; color:var(--primary); font-weight:700;">${q.reference || ''}</span>
        </div>
        <div style="font-weight:700; font-size:0.95rem; margin-bottom:8px;">${q.question}</div>
        <div style="font-size:0.88rem; font-weight:700; color:var(--success); margin-bottom:4px;">正解: 肢 ${q.correctAnswer + 1}</div>
        ${optionsDetail}
        ${caseDetail}
        ${argDetail}
      `;
      wrongListContainer.appendChild(card);
    });
  }

  // --- 問題管理タブの描画 ---
  function renderQuestionsTab() {
    const tableBody = document.getElementById("questions-table-body");
    if (!tableBody) return;
    tableBody.innerHTML = "";

    state.allQuestions.forEach((q, idx) => {
      const isBm = TantoStorage.isBookmarked(q.id);
      const tr = document.createElement("tr");
      tr.style.borderBottom = "1px solid var(--border-color)";
      tr.innerHTML = `
        <td style="padding:10px 8px; font-weight:600;">${idx + 1}</td>
        <td style="padding:10px 8px;"><span class="subject-badge">${q.subject}</span></td>
        <td style="padding:10px 8px; font-weight:500;">${q.question.substring(0, 40)}...</td>
        <td style="padding:10px 8px; text-align:center;">
          <button class="btn-icon" data-bookmark-id="${q.id}" title="ブックマーク">
            ${isBm ? '★' : '☆'}
          </button>
        </td>
      `;
      tr.querySelector(`[data-bookmark-id="${q.id}"]`).addEventListener("click", () => {
        TantoStorage.toggleBookmark(q.id);
        renderQuestionsTab();
        updatePassRateDashboard();
      });
      tableBody.appendChild(tr);
    });
  }

  // --- トースト表示ユーティリティ ---
  function showToast(message, type = "info") {
    let container = document.querySelector(".toast-container");
    if (!container) {
      container = document.createElement("div");
      container.className = "toast-container";
      document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = "toast";
    if (type === "warning") toast.style.borderLeftColor = "var(--warning)";
    if (type === "success") toast.style.borderLeftColor = "var(--success)";
    if (type === "danger") toast.style.borderLeftColor = "var(--danger)";

    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(100%)";
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // --- イベントリスナーの登録 ---
  function setupEventListeners() {
    // ヒーローのクイックスタートボタン
    const heroQuickBtn = document.getElementById("btn-hero-quickstart");
    if (heroQuickBtn) {
      heroQuickBtn.addEventListener("click", () => {
        switchTab("quiz-tab");
        startQuiz("random", "all", 10);
      });
    }

    // タブ切り替え
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const tabId = btn.getAttribute("data-tab");
        switchTab(tabId);
      });
    });

    // 演習モードカード選択
    document.querySelectorAll(".mode-card").forEach(card => {
      card.addEventListener("click", () => {
        document.querySelectorAll(".mode-card").forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        const mode = card.getAttribute("data-mode");
        state.currentMode = mode;

        // 科目選択ドロップダウンの表示/非表示
        const subGroup = document.getElementById("group-subject-select");
        if (subGroup) {
          subGroup.style.display = mode === "subject" ? "block" : "none";
        }
      });
    });

    // 演習開始ボタン
    const btnStart = document.getElementById("btn-start-quiz");
    if (btnStart) {
      btnStart.addEventListener("click", () => {
        const subSelect = document.getElementById("select-quiz-subject");
        const countSelect = document.getElementById("select-quiz-count");
        const subject = subSelect ? subSelect.value : "all";
        const limit = countSelect ? parseInt(countSelect.value, 10) : 10;
        startQuiz(state.currentMode, subject, limit);
      });
    }

    // 解答確定ボタン
    const btnSubmit = document.getElementById("btn-submit-answer");
    if (btnSubmit) {
      btnSubmit.addEventListener("click", submitAnswer);
    }

    // 次へボタン
    const btnNext = document.getElementById("btn-next-question");
    if (btnNext) {
      btnNext.addEventListener("click", nextQuestion);
    }

    // 演習中断ボタン
    const btnQuit = document.getElementById("btn-quit-quiz");
    if (btnQuit) {
      btnQuit.addEventListener("click", () => {
        if (confirm("演習を中断してトップに戻りますか？（ここまでの回答は保存されます）")) {
          document.getElementById("quiz-session-view").style.display = "none";
          document.getElementById("quiz-setup-view").style.display = "block";
          updatePassRateDashboard();
        }
      });
    }

    // 結果画面から再開
    const btnRetry = document.getElementById("btn-result-retry");
    if (btnRetry) {
      btnRetry.addEventListener("click", () => {
        document.getElementById("quiz-result-view").style.display = "none";
        document.getElementById("quiz-setup-view").style.display = "block";
        updatePassRateDashboard();
      });
    }

    const btnReviewWrong = document.getElementById("btn-result-review-wrong");
    if (btnReviewWrong) {
      btnReviewWrong.addEventListener("click", () => {
        startQuiz("wrong", "all", 0);
      });
    }

    // クイズ中のブックマークトグル
    const btnBm = document.getElementById("btn-quiz-bookmark");
    if (btnBm) {
      btnBm.addEventListener("click", () => {
        const q = state.currentQuizList[state.currentIndex];
        if (q) {
          const isBookmarked = TantoStorage.toggleBookmark(q.id);
          btnBm.innerHTML = isBookmarked ? "★ ブックマーク中" : "☆ ブックマーク";
          btnBm.style.color = isBookmarked ? "var(--warning)" : "inherit";
          showToast(isBookmarked ? "ブックマークに追加しました" : "ブックマークを解除しました", "info");
          updatePassRateDashboard();
        }
      });
    }

    // 新規問題追加フォーム
    const formAdd = document.getElementById("form-add-question");
    if (formAdd) {
      formAdd.addEventListener("submit", (e) => {
        e.preventDefault();
        const sub = document.getElementById("new-q-subject").value;
        const cat = document.getElementById("new-q-category").value;
        const qText = document.getElementById("new-q-text").value;
        const opt1 = document.getElementById("new-q-opt1").value;
        const opt2 = document.getElementById("new-q-opt2").value;
        const opt3 = document.getElementById("new-q-opt3").value;
        const opt4 = document.getElementById("new-q-opt4").value;
        const correct = parseInt(document.getElementById("new-q-correct").value, 10);
        const exp = document.getElementById("new-q-exp").value;
        const ref = document.getElementById("new-q-ref").value;

        TantoStorage.addCustomQuestion({
          subject: sub,
          category: cat,
          question: qText,
          options: [opt1, opt2, opt3, opt4],
          correctAnswer: correct,
          explanation: exp,
          reference: ref
        });

        loadQuestions();
        formAdd.reset();
        showToast("オリジナル問題を登録しました！", "success");
        renderQuestionsTab();
        updatePassRateDashboard();
      });
    }

    // データエクスポート
    const btnExport = document.getElementById("btn-export-data");
    if (btnExport) {
      btnExport.addEventListener("click", () => {
        const data = TantoStorage.exportAllData();
        const jsonStr = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `tanto_master_backup_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("学習データをエクスポートしました", "success");
      });
    }

    // データインポート
    const fileImport = document.getElementById("file-import-data");
    if (fileImport) {
      fileImport.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            const parsed = JSON.parse(evt.target.result);
            TantoStorage.importAllData(parsed);
            loadQuestions();
            updatePassRateDashboard();
            renderAnalysisTab();
            renderQuestionsTab();
            showToast("学習データを正常に復元しました！", "success");
          } catch (err) {
            showToast("データの読み込みに失敗しました: " + err.message, "danger");
          }
        };
        reader.readAsText(file);
      });
    }

    // データ全消去
    const btnClear = document.getElementById("btn-clear-data");
    if (btnClear) {
      btnClear.addEventListener("click", () => {
        if (confirm("本当にすべての学習履歴・設定をリセットしますか？この操作は取り消せません。")) {
          TantoStorage.clearAllData();
          loadQuestions();
          updatePassRateDashboard();
          renderAnalysisTab();
          renderQuestionsTab();
          showToast("データを初期化しました", "info");
        }
      });
    }

    // テーマ切り替え
    const themeBtn = document.getElementById("btn-theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const isDark = document.body.getAttribute("data-theme") === "dark";
        if (isDark) {
          document.body.removeAttribute("data-theme");
          themeBtn.textContent = "🌙";
        } else {
          document.body.setAttribute("data-theme", "dark");
          themeBtn.textContent = "☀️";
        }
      });
    }
  }

  // タブ切り替え処理
  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId);
    });

    document.querySelectorAll(".tab-pane").forEach(pane => {
      pane.style.display = pane.id === tabId ? "block" : "none";
    });

    if (tabId === "analysis-tab") {
      renderAnalysisTab();
    } else if (tabId === "questions-tab") {
      renderQuestionsTab();
    }
  }

  // 初期化実行
  loadQuestions();
  setupEventListeners();
  updatePassRateDashboard();
  renderAnalysisTab();
});
