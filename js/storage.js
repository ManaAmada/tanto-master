/**
 * 短答Master ストレージマネージャー (TantoStorage)
 * localStorageを活用し、演習履歴、間違えた問題、カスタム問題、設定などを永続化します。
 */
class TantoStorage {
  static KEYS = {
    HISTORY: "tanto_answer_history_v1",
    SESSIONS: "tanto_sessions_v1",
    BOOKMARKS: "tanto_bookmarks_v1",
    CUSTOM_QUESTIONS: "tanto_custom_questions_v1",
    USER_SETTINGS: "tanto_settings_v1",
    STUDY_DAYS: "tanto_study_days_v1"
  };

  /**
   * localStorageが利用可能かチェック
   */
  static isAvailable() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const testKey = '__test__';
      window.localStorage.setItem(testKey, testKey);
      window.localStorage.removeItem(testKey);
      return true;
    } catch (e) {
      return false;
    }
  }

  // メモリフォールバック（テスト環境やStorage無効環境用）
  static memoryStore = {};

  static getItem(key, defaultValue = null) {
    if (this.isAvailable()) {
      const data = window.localStorage.getItem(key);
      if (data === null) return defaultValue;
      try {
        return JSON.parse(data);
      } catch (e) {
        return defaultValue;
      }
    }
    return this.memoryStore[key] !== undefined ? this.memoryStore[key] : defaultValue;
  }

  static setItem(key, value) {
    if (this.isAvailable()) {
      window.localStorage.setItem(key, JSON.stringify(value));
    } else {
      this.memoryStore[key] = value;
    }
  }

  // --- 履歴管理 ---
  static getHistory() {
    return this.getItem(this.KEYS.HISTORY, []);
  }

  static addHistoryEntry(entry) {
    const history = this.getHistory();
    const newEntry = {
      id: "h_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      questionId: entry.questionId,
      subject: entry.subject,
      selectedAnswer: entry.selectedAnswer,
      correctAnswer: entry.correctAnswer,
      isCorrect: entry.isCorrect,
      timestamp: entry.timestamp || new Date().toISOString()
    };
    history.push(newEntry);
    this.setItem(this.KEYS.HISTORY, history);
    this.recordStudyDay();
    return newEntry;
  }

  // --- 間違えた問題の抽出 ---
  static getIncorrectQuestionIds() {
    const history = this.getHistory();
    // 各問題の最新回答状況または累計誤答をマップ
    const questionStatus = {};
    history.forEach(h => {
      if (!questionStatus[h.questionId]) {
        questionStatus[h.questionId] = { correct: 0, wrong: 0, lastIsCorrect: false };
      }
      if (h.isCorrect) {
        questionStatus[h.questionId].correct++;
        questionStatus[h.questionId].lastIsCorrect = true;
      } else {
        questionStatus[h.questionId].wrong++;
        questionStatus[h.questionId].lastIsCorrect = false;
      }
    });

    // 直近で間違えた、または誤答回数が1回以上あり最新も未正解の問題
    return Object.keys(questionStatus).filter(qid => !questionStatus[qid].lastIsCorrect || questionStatus[qid].wrong > 0);
  }

  // 直近で間違えたままの問題IDリスト
  static getUnresolvedWrongQuestionIds() {
    const history = this.getHistory();
    const latestStatus = {};
    history.forEach(h => {
      latestStatus[h.questionId] = h.isCorrect;
    });
    return Object.keys(latestStatus).filter(qid => latestStatus[qid] === false);
  }

  // --- セッション記録 ---
  static getSessions() {
    return this.getItem(this.KEYS.SESSIONS, []);
  }

  static saveSession(sessionData) {
    const sessions = this.getSessions();
    const newSession = {
      id: "s_" + Date.now(),
      mode: sessionData.mode || "standard",
      subject: sessionData.subject || "全科目",
      total: sessionData.total || 0,
      correct: sessionData.correct || 0,
      accuracy: sessionData.total > 0 ? Math.round((sessionData.correct / sessionData.total) * 100) : 0,
      timestamp: new Date().toISOString()
    };
    sessions.unshift(newSession);
    // 最新100件を保持
    this.setItem(this.KEYS.SESSIONS, sessions.slice(0, 100));
    return newSession;
  }

  // --- ブックマーク機能 ---
  static getBookmarks() {
    return this.getItem(this.KEYS.BOOKMARKS, []);
  }

  static toggleBookmark(questionId) {
    let bookmarks = this.getBookmarks();
    if (bookmarks.includes(questionId)) {
      bookmarks = bookmarks.filter(id => id !== questionId);
    } else {
      bookmarks.push(questionId);
    }
    this.setItem(this.KEYS.BOOKMARKS, bookmarks);
    return bookmarks.includes(questionId);
  }

  static isBookmarked(questionId) {
    const bookmarks = this.getBookmarks();
    return bookmarks.includes(questionId);
  }

  // --- カスタム問題追加 ---
  static getCustomQuestions() {
    return this.getItem(this.KEYS.CUSTOM_QUESTIONS, []);
  }

  static addCustomQuestion(question) {
    const custom = this.getCustomQuestions();
    const newQ = {
      ...question,
      id: "cq_" + Date.now(),
      isCustom: true
    };
    custom.push(newQ);
    this.setItem(this.KEYS.CUSTOM_QUESTIONS, custom);
    return newQ;
  }

  // --- 学習日（ストリーク用） ---
  static recordStudyDay() {
    const today = new Date().toISOString().split('T')[0];
    const studyDays = this.getItem(this.KEYS.STUDY_DAYS, []);
    if (!studyDays.includes(today)) {
      studyDays.push(today);
      this.setItem(this.KEYS.STUDY_DAYS, studyDays);
    }
  }

  static getStudyDays() {
    return this.getItem(this.KEYS.STUDY_DAYS, []);
  }

  static getConsecutiveDays() {
    const days = this.getStudyDays().sort();
    if (days.length === 0) return 0;
    
    // 今日の日付
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    // 昨日
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    // 最新の学習日が今日または昨日でない場合はストリーク0
    const lastDay = days[days.length - 1];
    if (lastDay !== todayStr && lastDay !== yesterdayStr) {
      return 0;
    }

    let streak = 0;
    let checkDate = new Date(lastDay);

    for (let i = days.length - 1; i >= 0; i--) {
      const curStr = days[i];
      const targetStr = checkDate.toISOString().split('T')[0];
      if (curStr === targetStr) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  // --- 全データのエクスポート & インポート ---
  static exportAllData() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      history: this.getHistory(),
      sessions: this.getSessions(),
      bookmarks: this.getBookmarks(),
      customQuestions: this.getCustomQuestions(),
      studyDays: this.getStudyDays()
    };
  }

  static importAllData(data) {
    if (!data || typeof data !== 'object') {
      throw new Error("無効なデータ形式です。");
    }
    if (data.history && Array.isArray(data.history)) {
      this.setItem(this.KEYS.HISTORY, data.history);
    }
    if (data.sessions && Array.isArray(data.sessions)) {
      this.setItem(this.KEYS.SESSIONS, data.sessions);
    }
    if (data.bookmarks && Array.isArray(data.bookmarks)) {
      this.setItem(this.KEYS.BOOKMARKS, data.bookmarks);
    }
    if (data.customQuestions && Array.isArray(data.customQuestions)) {
      this.setItem(this.KEYS.CUSTOM_QUESTIONS, data.customQuestions);
    }
    if (data.studyDays && Array.isArray(data.studyDays)) {
      this.setItem(this.KEYS.STUDY_DAYS, data.studyDays);
    }
    return true;
  }

  // --- 全初期化・リセット ---
  static clearAllData() {
    Object.values(this.KEYS).forEach(k => {
      if (this.isAvailable()) {
        window.localStorage.removeItem(k);
      }
      delete this.memoryStore[k];
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TantoStorage };
}
