import { ApiError, request } from './api';
import { createFixturePracticeSource, createGkFactPracticeSource, createGkDrillPracticeSource, createHttpPracticeSource, createPyqPracticeSource } from './practiceSource';
import { bookApi, createBookPracticeSource } from './bookSource';
import { catalogFixture, markingFixture } from '../fixtures/catalog';
import { profitLossTopic } from '../fixtures/profitLoss';
import { practiceBank } from '../fixtures/practiceQuestions';
import { vocabularyFixture } from '../fixtures/vocabulary';

/**
 * Everything the pages read, behind one interface, so pages never know
 * whether they talk to the API or to the offline fixtures:
 *
 *   listCategories(language)                      -> { categories }
 *   getCategory(category, language)               -> { category, subjects }
 *   getSubject(category, subject, language)       -> { category, subject, topics }
 *   getTopicSummary({ category, subject, topic }) -> summary | null (no sheet yet)
 *   getTopicPatterns({ subject, topic })          -> { patterns } question patterns ([] when none yet)
 *   practiceSource({ category, subject, topic })  -> practice source for the arena
 *   getPyqFilters()                               -> { exams: [{ name, count, years, papers }], topics }
 *   getPyqProgress(subject)                       -> { topics: { polity: { total, attempted, solved } } } (signed in)
 *   getStudyPlan(budget) / getPlanProgress() / startPlan({ startDate, reset, budget, examDate }) / setPlanTasks({ done, undone }) -> 60-day Clerkship plan
 *   createPlanTest(day, { budget, language }) / checkPlanTest(day, { testToken, answers }) -> plan tests
 *   peekPlanTest(day, { testToken, questionId, selectedOptionId }) / peekIdoTest(body) / peekLearnQuiz(body)
 *                                                 -> one question's answer + explanation mid-test (not recorded)
 *   getPriorities()                               -> { paperCount, rule, subjects: { gs: { topics: { polity: { share, papers, level } } } } }
 *   pyqPracticeSource({ exam, year, subject, topic }) -> arena source over previous-year questions
 *   createMock(payload)                           -> mock session (questions without answers)
 *   getMockSession(sessionId)                     -> active session, or its result once submitted
 *   submitMock({ sessionId, responses })          -> result
 *   getMockAnalytics(sessionId)                   -> result + review + topics + peers + cut-offs + lossReasons
 *   setLossReason(sessionId, { seq, reason })     -> { lossReasons } ("Why did I lose marks?" tag; null clears)
 *   getCustomTestOptions(subject, language) / previewCustomTest(body) / createCustomTest(body)
 *   checkCustomAnswer(sessionId, { questionId, selectedOptionId }) / getCustomTestReport(sessionId)
 *   getCustomTestHistory(subject)                 -> custom chapter tests (signed-in, http only)
 *   getLearningOverview(language)                 -> Math + English learning health and current focus (signed in)
 *   getLearningAnalysis(subject, language)        -> one subject's full learning analysis (quant | english)
 *   logStudyTime({ subject, topic, seconds, section, sectionsTotal }) -> lesson reading heartbeat
 *   setSkipReason(questionId, reason)             -> the student's own reason for a skipped question
 *   getMe()                                       -> { user } (user is null when signed out)
 *   setTargetExam({ examCode, examDate, dailyStudyMinutes, preferredLanguage })
 *                                              -> { user } (PUT /me/target-exam)
 *   getTargetExamOptions()                        -> [{ code, name, category, support, hasPlan, planCode, planRoute, pyqCount, hasPattern }]
 *   getDiagnostic() / startDiagnostic({ language }) / submitDiagnostic({ testToken, answers }) / skipDiagnostic()
 *                                                 -> F7 starting-level diagnostic: offer/state, test, result
 *   getTargetExamSyllabus()                       -> { exam, pattern, subjects, readiness, countdown } (422 NO_TARGET_EXAM when none set)
 *   login({ email, password })                    -> { user }
 *   register({ name, email, password })           -> { user }
 *   logout()
 *   getPerformance()                              -> practice + mock history of the signed-in student
 *   listBookmarks({ subject?, topic?, offset })   -> revision list: { total, hasMore, groups, items }
 *   verifyAnswer({ questionId, selectedOptionId }) -> verify-answer payload (answer + explanation)
 *   setBookmark(questionId, on)                    -> bookmark / remove
 *   getReviewSummary()                             -> { dueToday, active, mastered, mistakesActive, nextDueAt }
 *   getReviewDue()                                 -> { items } today's revision queue (no answers)
 *   answerReview({ questionId, selectedOptionId }) -> verify payload + { review: { status, streak, nextDueAt } }
 *   getMistakes({ status, subject?, topic?, offset }) -> mistake notebook page
 *   getStuckProblems()                            -> Math "I'm Stuck": My Stuck Problems (signed-in)
 *   getStuckSummary()                             -> the home card: top gap, most stuck chapters, next action
 *   listModelPapers() / startModelPaper(code, { language })  -> fixed full-length exam-pattern papers
 *   listMockPapers() / getMockPaper(paperId) / listMyMockPaperAttempts(paperId) / startMockPaperAttempt(paperId)
 *   getMockPaperAttempt(attemptId) / submitMockPaperAttempt(attemptId, { answers }) -> Mock Papers (signed-in)
 *   listAdminMockPapers() / createMockPaper(body) / getAdminMockPaper(paperId) / updateMockPaper(paperId, body)
 *   publishMockPaper(paperId) / unpublishMockPaper(paperId) / deleteMockPaper(paperId) -> Mock Papers admin
 *   getInsights()                                  -> { mastery, counts, weakPatterns, badges, streak }
 *   getLeaderboard() / setLeaderboardOptIn(optIn)  -> weekly opt-in leaderboard
 *   getChallenge()                                 -> today's daily challenge { day, questions, done }
 *   submitChallenge({ answers })                   -> { results, score, firstAttempt }
 *   listLearnSubjects()                           -> { subjects }   Learn section: Math, English
 *   getLearnSubject(subject)                      -> { subject, chapters }
 *   getLearnChapter(subject, topic)               -> { subject, topic, title, lesson, levels, previous, next }
 *   createLearnQuiz({ subject, topic, level, exclude }) -> quiz (questions without answers)
 *   checkLearnQuiz({ subject, topic, answers })   -> { results, score }
 *   getLearnProgress() / putLearnProgress(entries) -> { progress } the signed-in student's Learn progress
 *   getGkCards()                                  -> { signedIn, cards } GK dashboard (real counts; progress when signed in)
 *   listGkFacts({ card, subtopic, q, difficulty, exam, year, month, offset, limit }) -> { facts, pagination }
 *   getGkCurrentAffairsMonths()                   -> { months }
 *   getGkFact(code) / getGkCardPacks(card) / getGkFactPyqs(code) / gkFactPracticeSource(code) -> GK topic packs
 *   getGkDrills() / gkDrillPracticeSource(id) -> GK confusion drills
 *   getImportantDays()                            -> { months: [{ month, rows, sources }], similarNames, confusedPairs }
 *   listVocabularyWords(filters)                  -> { words, total, offset, limit }
 *   createVocabularyPracticeSession({ mode })     -> { sessionToken, questions }
 *   createVocabularyReviewQuiz(type, count)       -> spaced revision as MCQs (Bengali meaning / synonym / antonym);
 *                                                    answer with answerVocabularyPractice (result has `review`)
 *   getBook(book) / getBookChapter(book, code) / getBookProgress(book) / saveBookReading / saveBookResult
 *   bookPracticeSource(book, code, { mode, sections, preview, onChecked }) -> study books (lib/bookSource.js)
 */
export function createHttpDataSource() {
  const lang = (language) => `language=${encodeURIComponent(language)}`;
  return {
    kind: 'http',
    listCategories: (language) => request(`/catalog/categories?${lang(language)}`),
    getCategory: (category, language) => request(`/catalog/categories/${category}?${lang(language)}`),
    getSubject: (category, subject, language) =>
      request(`/catalog/categories/${category}/subjects/${subject}?${lang(language)}`),
    async getTopicSummary({ category, subject, topic }) {
      const qs = new URLSearchParams({ category, subject, topic });
      try {
        return (await request(`/practice/topic-summary?${qs}`)).summary;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null; // topic exists, notes not written yet
        throw err;
      }
    },
    getTopicPatterns: ({ subject, topic }) => request(`/practice/patterns?${new URLSearchParams({ subject, topic })}`),
    practiceSource: (route) => createHttpPracticeSource(route),
    getPyqFilters: () => request('/pyq/filters'),
    getPriorities: (exam) => request(exam ? `/pyq/priorities?exam=${encodeURIComponent(exam)}` : '/pyq/priorities'),
    getPyqProgress: (subject) => request(`/me/pyq-progress?subject=${subject}`),
    getStudyPlan: (budget) => request(`/plan/clerkship-60${budget ? `?budget=${budget}` : ''}`),
    createPlanTest: (day, body) => request(`/plan/clerkship-60/days/${day}/test`, { method: 'POST', body }),
    checkPlanTest: (day, body) => request(`/plan/clerkship-60/days/${day}/test/check`, { method: 'POST', body }),
    peekPlanTest: (day, body) => request(`/plan/clerkship-60/days/${day}/test/peek`, { method: 'POST', body }),
    getPlanProgress: () => request('/plan/clerkship-60/progress'),
    startPlan: (body) => request('/plan/clerkship-60/progress', { method: 'PUT', body }),
    setPlanTasks: (body) => request('/plan/clerkship-60/tasks', { method: 'POST', body }),
    getIdoPlan: (days, budget) => request(`/plan/ido?days=${days ?? 60}&budget=${budget ?? 180}`),
    getIdoProgress: () => request('/plan/ido/progress'),
    startIdoPlan: (body) => request('/plan/ido/progress', { method: 'PUT', body }),
    setIdoTasks: (body) => request('/plan/ido/tasks', { method: 'POST', body }),
    createIdoPlanTest: (day, body) => request(`/plan/ido/days/${day}/test`, { method: 'POST', body }),
    createIdoFullMock: (body) => request('/plan/ido/test/full-mock', { method: 'POST', body }),
    createIdoSectional: (section, body) => request(`/plan/ido/test/section/${section}`, { method: 'POST', body }),
    checkIdoTest: (body) => request('/plan/ido/test/check', { method: 'POST', body }),
    peekIdoTest: (body) => request('/plan/ido/test/peek', { method: 'POST', body }),
    pyqPracticeSource: (filters) => createPyqPracticeSource(filters),
    createMock: (payload) => request('/mock/create-session', { method: 'POST', body: payload }),
    getMockSession: (sessionId) => request(`/mock/session/${sessionId}`),
    submitMock: (payload) => request('/mock/submit-session', { method: 'POST', body: payload }),
    getMockAnalytics: (sessionId) => request(`/mock/session/${sessionId}/analytics`),
    setLossReason: (sessionId, body) => request(`/mock/session/${sessionId}/loss-reason`, { method: 'PUT', body }),
    // Custom chapter tests (signed-in): built from chosen chapters, stored as mock sessions.
    getCustomTestOptions: (subject, language = 'en') => request(`/custom-tests/options?subject=${subject}&${lang(language)}`),
    previewCustomTest: (body) => request('/custom-tests/preview', { method: 'POST', body }),
    createCustomTest: (body) => request('/custom-tests', { method: 'POST', body }),
    retakeCustomTest: (sessionId, body) => request(`/custom-tests/${sessionId}/retake`, { method: 'POST', body }),
    checkCustomAnswer: (sessionId, body) => request(`/custom-tests/${sessionId}/check`, { method: 'POST', body }),
    getCustomTestReport: (sessionId) => request(`/custom-tests/${sessionId}/report`),
    getCustomTestHistory: (subject) => request(`/custom-tests/history?subject=${subject}`),
    getLearningOverview: (language = 'en') => request(`/me/analysis?tz=${-new Date().getTimezoneOffset()}&language=${language}`),
    getLearningAnalysis: (subject, language = 'en') => request(`/me/analysis/${subject}?tz=${-new Date().getTimezoneOffset()}&language=${language}`),
    logStudyTime: (body) => request('/me/study-log', { method: 'POST', body }),
    setSkipReason: (questionId, reason) => request(`/me/skips/${questionId}`, { method: 'PUT', body: { reason } }),
    // The session is an httpOnly cookie set by the server; the token in the body is for non-browser clients.
    // GET /me returns the same { user } shape as /auth/me, including user.targetExam when set.
    getMe: () => request('/me'),
    setTargetExam: ({ examCode, examDate, dailyStudyMinutes, preferredLanguage }) => request('/me/target-exam', { method: 'PUT', body: { examCode, examDate, dailyStudyMinutes, preferredLanguage } }),
    // The server returns { language, exams } — unwrap to the array the picker reads.
    getTargetExamOptions: () => request('/me/target-exam/options').then((d) => (Array.isArray(d) ? d : d?.exams ?? [])),
    getTargetExamSyllabus: () => request('/me/target-exam/syllabus'),
    getSyllabusMap: (examCode) => request(`/me/target-exam/syllabus-map/${encodeURIComponent(examCode)}`),
    // F3: the ONE "Today's Study" list (revision, plan day, weak/unfinished
    // priorities, PYQ, GK) — the home page renders exactly this.
    getToday: () => request(`/me/today?tz=${-new Date().getTimezoneOffset()}`),
    // F7 Find My Starting Level: optional diagnostic for the target exam.
    // F9/F10 unified mastery: every chapter's stage, score and evidence (optional subject).
    getMastery: (subject) => request(subject ? `/me/mastery?subject=${subject}` : '/me/mastery'),
    getDiagnostic: () => request('/me/diagnostic'),
    startDiagnostic: (body) => request('/me/diagnostic/start', { method: 'POST', body }),
    submitDiagnostic: (body) => request('/me/diagnostic/submit', { method: 'POST', body }),
    skipDiagnostic: () => request('/me/diagnostic/skip', { method: 'POST' }),
    login: (body) => request('/auth/login', { method: 'POST', body }),
    register: (body) => request('/auth/register', { method: 'POST', body }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    // Minutes east of UTC, so "today" and the streak follow the student's clock.
    getPerformance: () => request(`/me/performance?tz=${-new Date().getTimezoneOffset()}`),
    listBookmarks: ({ subject, topic, offset = 0 } = {}) =>
      request(`/practice/bookmarks?${new URLSearchParams({ offset: String(offset), ...(subject && { subject }), ...(topic && { topic }) })}`),
    verifyAnswer: (body) => request('/practice/verify-answer', { method: 'POST', retry: true, body }),
    setBookmark: (questionId, on) => request(`/practice/bookmarks/${questionId}`, { method: on ? 'PUT' : 'DELETE' }),
    // tz = minutes east of UTC, so "today" follows the student's clock.
    getReviewSummary: () => request(`/review/summary?tz=${-new Date().getTimezoneOffset()}`),
    // { pyq: true } = F13 PYQ revision: the same queue, real previous-year questions only.
    getReviewDue: ({ pyq = false } = {}) => request(`/review/due?tz=${-new Date().getTimezoneOffset()}${pyq ? '&pyq=1' : ''}`),
    // F13: the one Revision page summary (due today, mistakes, bookmarks, weak topics, PYQs, words).
    getRevisionHub: () => request(`/me/revision?tz=${-new Date().getTimezoneOffset()}`),
    answerReview: (body) => request('/review/answer', { method: 'POST', body }),
    getInsights: () => request(`/me/insights?tz=${-new Date().getTimezoneOffset()}`),
    getLeaderboard: () => request('/me/leaderboard'),
    setLeaderboardOptIn: (optIn) => request('/me/leaderboard', { method: 'PUT', body: { optIn } }),
    getChallenge: () => request(`/challenge/today?tz=${-new Date().getTimezoneOffset()}`),
    submitChallenge: ({ answers }) => request('/challenge/today', { method: 'POST', body: { tz: -new Date().getTimezoneOffset(), answers } }),
    getStuckProblems: () => request('/me/stuck'),
    getStuckSummary: () => request('/me/stuck/summary'),
    // Mock Papers (pasted papers, separate from the main question bank): the
    // server returns { success: true, data } and request() unwraps to data.
    // Fixed full-length model papers in the official exam pattern (WBPSC Clerkship Part-I).
    listModelPapers: () => request('/model-papers'),
    startModelPaper: (code, body) => request(`/model-papers/${encodeURIComponent(code)}/start`, { method: 'POST', body }),
    listMockPapers: () => request('/mock-papers'),
    getMockPaper: (paperId) => request(`/mock-papers/${encodeURIComponent(paperId)}`),
    listMyMockPaperAttempts: (paperId) => request(`/mock-papers/${encodeURIComponent(paperId)}/attempts`),
    startMockPaperAttempt: (paperId) => request(`/mock-papers/${encodeURIComponent(paperId)}/attempts`, { method: 'POST' }),
    getMockPaperAttempt: (attemptId) => request(`/mock-papers/attempts/${encodeURIComponent(attemptId)}`),
    submitMockPaperAttempt: (attemptId, body) => request(`/mock-papers/attempts/${encodeURIComponent(attemptId)}/submit`, { method: 'POST', body }),
    listAdminMockPapers: () => request('/admin/mock-papers'),
    createMockPaper: (body) => request('/admin/mock-papers', { method: 'POST', body }),
    getAdminMockPaper: (paperId) => request(`/admin/mock-papers/${encodeURIComponent(paperId)}`),
    updateMockPaper: (paperId, body) => request(`/admin/mock-papers/${encodeURIComponent(paperId)}`, { method: 'PUT', body }),
    publishMockPaper: (paperId) => request(`/admin/mock-papers/${encodeURIComponent(paperId)}/publish`, { method: 'POST' }),
    unpublishMockPaper: (paperId) => request(`/admin/mock-papers/${encodeURIComponent(paperId)}/unpublish`, { method: 'POST' }),
    deleteMockPaper: (paperId) => request(`/admin/mock-papers/${encodeURIComponent(paperId)}`, { method: 'DELETE' }),
    getMistakes: ({ status = 'active', subject, topic, offset = 0 } = {}) =>
      request(`/review/mistakes?${new URLSearchParams({ status, offset: String(offset), ...(subject && { subject }), ...(topic && { topic }) })}`),
    listLearnSubjects: () => request('/learn/subjects'),
    getLearnSubject: (subject) => request(`/learn/subjects/${subject}`),
    getLearnChapter: (subject, topic) => request(`/learn/subjects/${subject}/chapters/${topic}`),
    createLearnQuiz: (body) => request('/learn/quiz', { method: 'POST', body }),
    checkLearnQuiz: (body) => request('/learn/quiz/check', { method: 'POST', body }),
    peekLearnQuiz: (body) => request('/learn/quiz/peek', { method: 'POST', body }),
    getLearnProgress: () => request('/learn/progress'),
    putLearnProgress: (entries) => request('/learn/progress', { method: 'PUT', body: { entries } }),
    getGkCards: () => request('/gk/cards'),
    listGkFacts: (params = {}) => request(`/gk/facts?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))}`),
    getGkCurrentAffairsMonths: () => request('/gk/current-affairs/months'),
    getImportantDays: () => request('/gk/important-days'),
    getGkFact: (code) => request(`/gk/facts/${code}`),
    getGkCardPacks: (card) => request(`/gk/cards/${card}/packs`),
    getGkFactPyqs: (code) => request(`/gk/facts/${code}/pyqs`),
    gkFactPracticeSource: (code) => createGkFactPracticeSource(code),
    getGkDrills: () => request('/gk/drills'),
    getGkDrillTables: (id) => request(`/gk/drills/${encodeURIComponent(id)}/tables`),
    gkDrillPracticeSource: (id) => createGkDrillPracticeSource(id),
    countGkQuestions: (params) => request(`/gk/questions/count?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false))}`),
    setGkFactBookmark: (code, on) => request(`/gk/facts/${code}/bookmark`, { method: 'PUT', body: { on } }),
    reviewGkFact: (code, result) => request(`/gk/facts/${code}/review`, { method: 'POST', body: { result, tz: -new Date().getTimezoneOffset() } }),
    getGkRevision: () => request('/gk/revision'),
    getGkDaily: () => request(`/gk/daily?tz=${-new Date().getTimezoneOffset()}`),
    ...bookApi,
    bookPracticeSource: (book, code, opts) => createBookPracticeSource(book, code, opts),
    listVocabularyWords: (params = {}) => request(`/vocabulary/words?${new URLSearchParams(params)}`),
    getVocabularyWordOfDay: () => request(`/vocabulary/word-of-day?tz=${-new Date().getTimezoneOffset()}`),
    getVocabularyProgressSummary: () => request('/vocabulary/progress/summary'),
    setVocabularyTarget: (dailyTarget) => request('/vocabulary/progress/settings', {
      method: 'PUT',
      body: { dailyTarget, timezoneOffsetMin: -new Date().getTimezoneOffset() },
    }),
    setVocabularyWordState: (wordId, state, value) => request(`/vocabulary/progress/words/${wordId}`, {
      method: 'PATCH',
      body: { state, value },
    }),
    getVocabularyReview: (type = 'due') => request(`/vocabulary/progress/review?${new URLSearchParams({ type })}`),
    answerVocabularyReview: (body) => request('/vocabulary/progress/review', { method: 'POST', body }),
    createVocabularyPracticeSession: (body) => request('/vocabulary/practice/sessions', { method: 'POST', body }),
    createVocabularyReviewQuiz: (type = 'due', count = 10) => request('/vocabulary/progress/review/quiz', { method: 'POST', body: { type, count } }),
    answerVocabularyPractice: (token, body) => request(`/vocabulary/practice/sessions/${token}/answers`, { method: 'POST', body }),
  };
}

const FIXTURE_USER_KEY = 'edtech:fixture-user';

/** Offline accounts: one demo user kept in localStorage, any password of 8+ characters. */
function createFixtureAuthApi(wait) {
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(FIXTURE_USER_KEY));
    } catch {
      return null;
    }
  };
  const signIn = ({ name, email, password }) => {
    if (!password || password.length < 8) {
      return Promise.reject(new ApiError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters'));
    }
    const user = { id: 'fixture-user', name: name || email.split('@')[0], email: email.trim().toLowerCase(), targetExam: null, dailyStudyMinutes: null, preferredLanguage: null };
    localStorage.setItem(FIXTURE_USER_KEY, JSON.stringify(user));
    return wait({ user });
  };
  return {
    getMe: () => wait({ user: read() }),
    login: signIn,
    register: signIn,
    logout: () => {
      localStorage.removeItem(FIXTURE_USER_KEY);
      return wait({ loggedOut: true });
    },
    getPerformance: () =>
      wait({
        summary: { practiceAttempts: 0, practiceAccuracyPct: 0, mocksTaken: 0, avgMockScorePct: null, bestMockScorePct: null, attemptedToday: 0, streakDays: 0 },
        subjects: [],
        weakTopics: [],
        minAttemptsForWeak: 5,
        mockTrend: [],
        recentMocks: [],
        activity: [],
      }),
  };
}

const FIXTURE_MOCK_PREFIX = 'edtech:fixture-mock:';
const randomHex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');

/** Offline equivalent of the backend's mock create/get/submit, scored against the fixture key. */
function createFixtureMockApi(wait) {
  const read = (id) => {
    try {
      return JSON.parse(sessionStorage.getItem(FIXTURE_MOCK_PREFIX + id));
    } catch {
      return null;
    }
  };
  const write = (rec) => sessionStorage.setItem(FIXTURE_MOCK_PREFIX + rec.session.sessionId, JSON.stringify(rec));

  return {
    async createMock(p) {
      const pool = practiceBank.filter((q) => q.stem[p.language] && q.options.every((o) => o.text[p.language]));
      if (p.questionCount > pool.length) {
        await wait();
        throw new ApiError(422, 'INSUFFICIENT_QUESTIONS', `Only ${pool.length} questions match these filters; ${p.questionCount} requested`, {
          available: pool.length,
          requested: p.questionCount,
        });
      }
      const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, p.questionCount);
      const timeLimitMinutes = p.timeLimitMinutes ?? Math.ceil((p.questionCount * p.perQuestionSeconds) / 60);
      const now = Date.now();
      const session = {
        sessionId: randomHex(24),
        status: 'ACTIVE',
        config: {
          category: p.category,
          subject: p.subject,
          topicIds: p.topicIds,
          language: p.language,
          questionCount: p.questionCount,
          timeLimitMinutes,
          perQuestionTimer: Boolean(p.perQuestionTimer),
          perQuestionLimitSec: p.perQuestionTimer ? p.perQuestionSeconds : null,
          allowPause: p.allowPause !== false,
          // Like the server, offline mocks never take marks from the caller: they use the
          // category's official marking, resolved by the server's rules at fixture build time.
          markingScheme: markingFixture[p.category]?.[p.subject] ?? { positive: 1, negative: 0, basis: 'PRACTICE', examCode: null, sourceUrl: null },
        },
        startedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + (p.allowPause !== false ? 72 * 3600_000 : timeLimitMinutes * 60_000)).toISOString(),
        questions: picked.map((q, i) => ({
          questionId: q.questionId,
          seq: i + 1,
          topic: q.topic,
          languages: Object.keys(q.stem),
          stem: q.stem,
          media: [],
          options: q.options,
          pyq: q.pyq,
        })),
      };
      write({ session, key: Object.fromEntries(picked.map((q) => [q.questionId, q.correctOptionId])) });
      return wait(session);
    },

    async getMockSession(id) {
      const rec = read(id);
      if (!rec) throw new ApiError(404, 'SESSION_NOT_FOUND', 'Mock session not found');
      return wait(rec.result ?? rec.session);
    },

    async submitMock({ sessionId, responses }) {
      const rec = read(sessionId);
      if (!rec) throw new ApiError(404, 'SESSION_NOT_FOUND', 'Mock session not found');
      if (rec.result) return wait({ ...rec.result, alreadySubmitted: true });
      const { positive, negative } = rec.session.config.markingScheme;
      const byId = new Map(responses.map((r) => [r.questionId, r]));
      const perQuestion = rec.session.questions.map((q) => {
        const r = byId.get(q.questionId);
        const correctOptionId = rec.key[q.questionId];
        const outcome = !r?.selectedOptionId ? 'UNATTEMPTED' : r.selectedOptionId === correctOptionId ? 'CORRECT' : 'INCORRECT';
        const marks = outcome === 'CORRECT' ? positive : outcome === 'INCORRECT' ? -negative : 0;
        return { questionId: q.questionId, seq: q.seq, topic: q.topic, selectedOptionId: r?.selectedOptionId ?? null, correctOptionId, outcome, marks, timeSpentSec: r?.timeSpentSec ?? 0, markedForReview: Boolean(r?.markedForReview) };
      });
      const n = (o) => perQuestion.filter((p) => p.outcome === o).length;
      const correct = n('CORRECT');
      const incorrect = n('INCORRECT');
      const attempted = correct + incorrect;
      const round2 = (x) => Math.round(x * 100) / 100;
      const result = {
        sessionId,
        status: 'SUBMITTED',
        alreadySubmitted: false,
        submittedAt: new Date().toISOString(),
        score: round2(correct * positive - incorrect * negative),
        maxScore: round2(perQuestion.length * positive),
        accuracyPct: attempted ? round2((correct / attempted) * 100) : 0,
        attemptRatePct: round2((attempted / perQuestion.length) * 100),
        negativeMarksDeducted: round2(incorrect * negative),
        counts: { correct, incorrect, unattempted: n('UNATTEMPTED'), timedOut: 0 },
        totalTimeSec: round2(perQuestion.reduce((t, p) => t + p.timeSpentSec, 0)),
        timeAdjusted: false,
        perQuestion,
        topicBreakdown: [],
        difficultyBreakdown: [],
        strengths: [],
        weaknesses: [],
      };
      write({ ...rec, result });
      return wait(result);
    },

    /** Same shape as GET /mock/session/:id/analytics, from the fixture bank. No peers or cut-offs offline. */
    async getMockAnalytics(id) {
      const rec = read(id);
      if (!rec?.result) throw new ApiError(rec ? 409 : 404, rec ? 'SESSION_NOT_SUBMITTED' : 'SESSION_NOT_FOUND', 'Not available');
      const { positive } = rec.session.config.markingScheme;
      const bank = new Map(practiceBank.map((q) => [q.questionId, q]));
      const review = rec.result.perQuestion.map((p) => {
        const q = bank.get(p.questionId);
        const pub = rec.session.questions.find((x) => x.questionId === p.questionId);
        return {
          ...p,
          ...pub,
          expectedTimeSec: 60,
          marksLost: Math.round((positive - p.marks) * 100) / 100,
          explanation: {
            steps: q.steps,
            shortcut: q.shortcut ?? null,
            traps: Object.entries(q.traps ?? {}).map(([optionId, note]) => ({ optionId, note })),
          },
        };
      });
      const t = { topic: 'profit_loss', total: review.length, correct: 0, incorrect: 0, unattempted: 0, marksLost: 0, time: 0 };
      for (const r of review) {
        t[r.outcome === 'CORRECT' ? 'correct' : r.outcome === 'INCORRECT' ? 'incorrect' : 'unattempted'] += 1;
        t.marksLost += r.marksLost;
        t.time += r.timeSpentSec;
      }
      const attempted = t.correct + t.incorrect;
      const topic = { ...t, accuracyPct: attempted ? Math.round((t.correct / attempted) * 1000) / 10 : 0, avgTimeSec: Math.round((t.time / t.total) * 10) / 10 };
      const cat = catalogFixture.find((c) => c.code === rec.session.config.category);
      const subj = cat?.subjects.find((s) => s.code === rec.session.config.subject);
      return wait({
        sessionId: id,
        category: { code: cat?.code, name: cat?.name },
        subject: { code: subj?.code, name: subj?.name },
        topicNames: Object.fromEntries((subj?.topics ?? []).map((x) => [x.code, x.name])),
        marking: rec.session.config.markingScheme,
        result: rec.result,
        review,
        topicBreakdown: [topic],
        weakestTopic: topic.marksLost > 0 ? topic : null,
        peers: { available: false, peers: 0, minPeers: 5, basis: { category: cat?.code, subject: subj?.code, questionCount: review.length } },
        cutoffs: [],
        lossReasons: rec.lossReasons ?? {},
      });
    },

    /** Offline twin of PUT /mock/session/:id/loss-reason: same rules, kept with the session. */
    async setLossReason(id, { seq, reason }) {
      const rec = read(id);
      if (!rec?.result) throw new ApiError(rec ? 409 : 404, rec ? 'SESSION_NOT_SUBMITTED' : 'SESSION_NOT_FOUND', 'Not available');
      const q = rec.result.perQuestion.find((p) => p.seq === seq);
      if (!q || q.outcome === 'CORRECT') throw new ApiError(422, q ? 'NOT_A_LOSS' : 'UNKNOWN_QUESTION', 'Not a lost question');
      const lossReasons = { ...(rec.lossReasons ?? {}) };
      if (reason) lossReasons[seq] = reason;
      else delete lossReasons[seq];
      write({ ...rec, lossReasons });
      return wait({ lossReasons });
    },
  };
}

/**
 * Offline source over src/fixtures. Only Profit & Loss has content (12 en+bn
 * questions and a topic sheet), served for every category, so the whole
 * funnel can be walked without a backend. Counts follow the API's rules:
 * a question counts only in languages it is fully available in.
 */
export function createFixtureDataSource({ latencyMs = 150 } = {}) {
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), latencyMs));
  const notFound = (what) => Promise.reject(new ApiError(404, 'NOT_FOUND', `${what} not found`));
  const FIXTURE_TOPIC = 'quant.profit_loss';
  const vocabularySessions = new Map();
  const readVocabularyProgress = () => {
    try {
      return JSON.parse(localStorage.getItem('edtech:vocabulary-progress') || '{}');
    } catch {
      return {};
    }
  };
  const writeVocabularyProgress = (value) => localStorage.setItem('edtech:vocabulary-progress', JSON.stringify(value));
  // Offline spaced revision: right = longer interval, wrong = back tomorrow (as the server does).
  const applyVocabularyReview = (wordId, known) => {
    const progress = readVocabularyProgress();
    const current = progress[wordId] || {};
    const intervalDays = known ? ((current.reviewStreak || 0) > 0 ? 3 : 1) : 1;
    const next = {
      ...current,
      reviewStreak: known ? (current.reviewStreak || 0) + 1 : 0,
      missCount: (current.missCount || 0) + (known ? 0 : 1),
      difficult: known ? current.difficult : true,
      nextReviewAt: new Date(Date.now() + intervalDays * 86_400_000).toISOString(),
    };
    progress[wordId] = next;
    writeVocabularyProgress(progress);
    return { known, intervalDays, nextReviewAt: next.nextReviewAt };
  };
  const vocabularyReviewTokens = new Set();
  const withVocabularyProgress = (entry) => ({
    ...entry,
    progress: readVocabularyProgress()[entry.id] || null,
  });

  const bankStats = (language) => {
    const usable = practiceBank.filter((q) => q.stem[language] && q.options.every((o) => o.text[language]));
    const n = usable.length;
    return {
      questionCount: n,
      pyqCount: usable.filter((q) => q.pyq.length).length,
      avgDifficulty: n ? Math.round((usable.reduce((s, q) => s + q.difficulty, 0) / n) * 10) / 10 : null,
    };
  };
  const level = (avg) => (avg == null ? null : avg < 2.5 ? 'EASY' : avg < 3.5 ? 'MODERATE' : 'HARD');
  const topicStats = (subject, topic, language) =>
    `${subject}.${topic}` === FIXTURE_TOPIC ? bankStats(language) : { questionCount: 0, pyqCount: 0, avgDifficulty: null };
  const subjectStats = (s, language) =>
    s.topics.reduce(
      (acc, t) => {
        const st = topicStats(s.code, t.code, language);
        return { questions: acc.questions + st.questionCount, pyqs: acc.pyqs + st.pyqCount };
      },
      { questions: 0, pyqs: 0 },
    );
  const find = (code) => catalogFixture.find((c) => c.code === code);

  // The Learn section needs the API: lessons and quizzes are not bundled offline.
  const learnOffline = () => Promise.reject(new ApiError(0, 'OFFLINE', 'Lessons and quizzes need the server (VITE_USE_FIXTURES is on).'));

  const readFixtureUser = () => {
    try {
      return JSON.parse(localStorage.getItem(FIXTURE_USER_KEY));
    } catch {
      return null;
    }
  };
  // Demo target-exam data for offline use: the same shapes as GET /me/target-exam/*.
  // 'full' = a study plan exists (Clerkship, IDO); 'partial' = PYQs exist, no plan;
  // 'minimal' = syllabus + pattern only. PYQ counts below are the real bank counts
  // where known (WBP/KP Constable, Miscellaneous 2023); WBCS is unknown offline.
  const FIXTURE_TARGET_SUPPORT = {
    WBPSC_CLERKSHIP: { support: 'full', hasPlan: true, planCode: 'clerkship-60', planRoute: '/plan' },
    WBPSC_IDO: { support: 'full', hasPlan: true, planCode: 'ido', planRoute: '/plan/ido' },
    WBCS: { support: 'partial', pyqCount: null },
    WBPSC_MISC: { support: 'partial', pyqCount: 97 },
    WBP_CONSTABLE: { support: 'partial', pyqCount: 100 },
    KP_CONSTABLE: { support: 'partial', pyqCount: 99 },
  };
  const fixtureTargetOptions = () =>
    catalogFixture.flatMap((c) =>
      c.exams.map((e) => {
        const known = FIXTURE_TARGET_SUPPORT[e.code] ?? {};
        return {
          code: e.code,
          name: e.name,
          category: c.code,
          categoryName: c.name,
          fullName: e.fullName ?? null,
          support: known.support ?? 'minimal',
          hasPlan: known.hasPlan ?? false,
          planCode: known.planCode ?? null,
          planRoute: known.planRoute ?? null,
          pyqCount: known.pyqCount ?? null,
          hasPattern: true,
          patternAsOf: null,
        };
      }),
    );
  const fixtureTargetSyllabus = (targetExam) => {
    const opt = fixtureTargetOptions().find((o) => o.code === targetExam.code);
    if (!opt) return null;
    const chapters = (subject, names) =>
      names.map(([topic, name, weight, completion], i) => ({
        topic,
        name: { en: name, bn: name },
        weight,
        weightSource: weight == null ? null : 'pyq',
        pyqCount: [12, 8, 0, 5][i % 4],
        bankCount: [20, 15, 10, 12][i % 4],
        answered: [6, 2, 0, 1][i % 4],
        pyqSolved: [4, 1, 0, 0][i % 4],
        completion,
        hasLesson: i < 2,
      }));
    return {
      exam: { code: opt.code, name: opt.name, support: opt.support, hasPlan: opt.hasPlan, planCode: opt.planCode, planRoute: opt.planRoute },
      pattern: {
        stageName: { en: 'Part-I', bn: 'পার্ট-I' },
        durationMin: 90,
        negative: 0.25,
        sections: [
          { subject: 'quant', name: { en: 'Arithmetic', bn: 'পাটিগণিত' }, questions: 30, marks: 30, weight: 30 },
          { subject: 'english', name: { en: 'English', bn: 'ইংরেজি' }, questions: 30, marks: 30, weight: 30 },
          { subject: 'gs', name: { en: 'General Studies', bn: 'সাধারণ পাঠ' }, questions: 40, marks: 40, weight: 40 },
        ],
      },
      subjects: [
        { subject: 'quant', name: { en: 'Arithmetic', bn: 'পাটিগণিত' }, weight: 30, weightSource: 'pattern', chapters: chapters('quant', [['percentage', 'Percentage', 25, 40], ['number_system', 'Number System', 20, 10], ['profit_loss', 'Profit & Loss', null, null]]) },
        { subject: 'english', name: { en: 'English', bn: 'ইংরেজি' }, weight: 30, weightSource: 'pattern', chapters: chapters('english', [['grammar', 'Grammar', 40, 60], ['vocabulary', 'Vocabulary', 30, 0]]) },
        { subject: 'gs', name: { en: 'General Studies', bn: 'সাধারণ পাঠ' }, weight: 40, weightSource: 'pattern', chapters: chapters('gs', [['polity', 'Polity', 30, 20], ['geography', 'Geography', 25, null]]) },
      ],
      readiness: { score: 24, components: { coverage: 30, mastery: 55, pyq: 12 }, basis: 'syllabus', note: null },
      countdown: targetExam.date
        ? { examDate: targetExam.date, daysLeft: Math.max(0, Math.ceil((new Date(targetExam.date) - Date.now()) / 86_400_000)) }
        : null,
    };
  };

  return {
    kind: 'fixture',
    getTopicPatterns: ({ subject, topic }) => wait({ subject, topic, patterns: [] }),
    // Offline fixtures keep no server-side revision list.
    listBookmarks: () => wait({ total: 0, hasMore: false, groups: [], items: [] }),
    verifyAnswer: learnOffline,
    setBookmark: () => wait({}),
    // Offline fixtures keep no revision queue.
    getReviewSummary: () => wait({ dueToday: 0, active: 0, mastered: 0, mistakesActive: 0, nextDueAt: null, masterAfter: 2 }),
    getReviewDue: () => wait({ items: [], masterAfter: 2 }),
    getRevisionHub: () => wait({ dueToday: { total: 0, questions: 0, gkFacts: 0, vocabulary: 0, nextDueAt: null }, mistakes: { open: 0, repeating: 0, mastered: 0, bySubject: [] }, bookmarked: { questions: 0, gkFacts: 0, words: 0 }, weakTopics: [], pyq: { inQueue: 0, dueToday: 0 }, vocabulary: null, queue: null, gk: null }),
    answerReview: learnOffline,
    getMistakes: () => wait({ counts: { active: 0, mastered: 0 }, total: 0, hasMore: false, groups: [], items: [] }),
    // Offline: stuck marks are only kept by the server, so My Stuck Problems starts empty.
    getStuckProblems: () => wait({ total: 0, events: 0, solvedAfterStuck: 0, wrongAfterStuck: 0, leftAfterStuck: 0, reasons: {}, chapters: [], gaps: [], improvement: [], next: null, quizzes: [], items: [], hasMore: false }),
    getStuckSummary: () => wait({ total: 0, topGap: null, mostStuck: [], improvement: [], next: null }),
    // Offline: no mock papers are bundled, so the list is empty and the
    // student/admin flows need the server (mirrors the getStuckProblems stub).
    listModelPapers: () => wait({ exam: 'WBPSC_CLERKSHIP', pattern: null, papers: [] }),
    startModelPaper: learnOffline,
    listMockPapers: () => wait({ papers: [] }),
    getMockPaper: () => Promise.reject(new ApiError(404, 'PAPER_NOT_FOUND', 'Mock paper not found')),
    listMyMockPaperAttempts: () => wait({ attempts: [] }),
    startMockPaperAttempt: learnOffline,
    getMockPaperAttempt: () => Promise.reject(new ApiError(404, 'ATTEMPT_NOT_FOUND', 'Mock paper attempt not found')),
    submitMockPaperAttempt: learnOffline,
    listAdminMockPapers: () => wait({ papers: [] }),
    createMockPaper: learnOffline,
    getAdminMockPaper: () => Promise.reject(new ApiError(404, 'PAPER_NOT_FOUND', 'Mock paper not found')),
    updateMockPaper: learnOffline,
    publishMockPaper: learnOffline,
    unpublishMockPaper: learnOffline,
    deleteMockPaper: learnOffline,
    getInsights: () => wait({ mastery: [], counts: {}, weakPatterns: [], badges: [], allBadges: 9, streak: { days: 0, freezes: 0, protectedDays: [], freezeEvery: 7 } }),
    getLeaderboard: () => wait({ optedIn: false, top: [], me: null, participants: 0 }),
    setLeaderboardOptIn: (optIn) => wait({ optedIn: optIn, top: [], me: null, participants: 0 }),
    getChallenge: learnOffline,
    submitChallenge: learnOffline,
    listLearnSubjects: learnOffline,
    getLearnSubject: learnOffline,
    getLearnChapter: learnOffline,
    getPyqFilters: learnOffline,
    getPriorities: learnOffline,
    getTargetExamOptions: () => wait(fixtureTargetOptions()),
    getSyllabusMap: learnOffline,
    // The diagnostic is built and marked on the server only.
    getMastery: learnOffline,
    getDiagnostic: () => wait({ exam: null, state: 'no_target', offer: false, preview: null, result: null }),
    startDiagnostic: learnOffline,
    submitDiagnostic: learnOffline,
    skipDiagnostic: () => wait({ exam: null, state: 'no_target', offer: false, preview: null, result: null }),
    getToday: () => {
      const items = [
        { id: 'today-1', kind: 'learn', source: 'unfinished_priority', subject: 'quant', topic: 'percentage', title: { en: 'Learn — Percentage', bn: 'শেখো — শতকরা (Percentage)' }, minutes: 20 },
        { id: 'today-2', kind: 'practice', source: 'unfinished_priority', subject: 'quant', topic: 'percentage', title: { en: 'Practice — Percentage', bn: 'অনুশীলন — শতকরা (Percentage)' }, minutes: 15 },
        { id: 'today-3', kind: 'general', source: 'daily_goal', title: { en: 'Answer 30 questions today (0/30)', bn: 'আজ ৩০টি প্রশ্নের উত্তর দাও (০/৩০)' }, minutes: 15 },
      ];
      return wait({ date: null, exam: null, plan: null, items, totalMinutes: 50, budgetMinutes: null, trimmedCount: 0, primary: items[0] });
    },
    async getTargetExamSyllabus() {
      const user = readFixtureUser();
      if (!user?.targetExam) throw new ApiError(422, 'NO_TARGET_EXAM', 'No target exam chosen yet');
      const syllabus = fixtureTargetSyllabus(user.targetExam);
      if (!syllabus) throw new ApiError(404, 'NOT_FOUND', 'Target exam not found');
      return wait(syllabus);
    },
    async setTargetExam({ examCode, examDate, dailyStudyMinutes, preferredLanguage }) {
      const user = readFixtureUser();
      if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in first');
      // Partial update, like the server: absent fields stay, null clears them.
      const next = {
        ...user,
        ...(examCode !== undefined ? { targetExam: examCode ? { code: examCode, date: examDate || null, setAt: new Date().toISOString() } : null } : {}),
        ...(dailyStudyMinutes !== undefined ? { dailyStudyMinutes: dailyStudyMinutes ?? null } : {}),
        ...(preferredLanguage !== undefined ? { preferredLanguage: preferredLanguage ?? null } : {}),
      };
      localStorage.setItem(FIXTURE_USER_KEY, JSON.stringify(next));
      return wait({ user: next });
    },
    getPyqProgress: (subject) => wait({ subject, topics: {} }),
    // The learning analysis is computed on the server from recorded answers.
    getLearningOverview: learnOffline,
    getLearningAnalysis: learnOffline,
    logStudyTime: () => wait({}),
    setSkipReason: (questionId, reason) => wait({ questionId, reason }),
    getStudyPlan: learnOffline,
    createPlanTest: learnOffline,
    checkPlanTest: learnOffline,
    peekPlanTest: learnOffline,
    getPlanProgress: learnOffline,
    startPlan: learnOffline,
    setPlanTasks: learnOffline,
    getIdoPlan: learnOffline,
    getIdoProgress: learnOffline,
    startIdoPlan: learnOffline,
    setIdoTasks: learnOffline,
    createIdoPlanTest: learnOffline,
    createIdoFullMock: learnOffline,
    createIdoSectional: learnOffline,
    checkIdoTest: learnOffline,
    peekIdoTest: learnOffline,
    pyqPracticeSource: () => createFixturePracticeSource([], { latencyMs }),
    createLearnQuiz: learnOffline,
    checkLearnQuiz: learnOffline,
    peekLearnQuiz: learnOffline,
    getGkCards: learnOffline,
    listGkFacts: learnOffline,
    getGkCurrentAffairsMonths: learnOffline,
    getImportantDays: learnOffline,
    getGkFact: learnOffline,
    getGkCardPacks: () => wait({ packs: [] }),
    getGkFactPyqs: learnOffline,
    gkFactPracticeSource: () => createFixturePracticeSource([], { latencyMs }),
    getGkDrills: () => wait({ drills: [] }),
    getGkDrillTables: () => wait({ tables: [], quick: null }),
    gkDrillPracticeSource: () => createFixturePracticeSource([], { latencyMs }),
    countGkQuestions: learnOffline,
    setGkFactBookmark: learnOffline,
    reviewGkFact: learnOffline,
    getGkRevision: learnOffline,
    getGkDaily: learnOffline,
    getBook: learnOffline,
    getBookChapter: learnOffline,
    getBookProgress: learnOffline,
    saveBookReading: learnOffline,
    saveBookResult: learnOffline,
    bookPracticeSource: () => createFixturePracticeSource([], { latencyMs }),
    countGkQuestions: learnOffline,
    setGkFactBookmark: learnOffline,
    reviewGkFact: learnOffline,
    getGkRevision: learnOffline,
    getGkDaily: learnOffline,
    async listVocabularyWords({ q = '', category, difficulty, status, offset = 0, limit = 20 } = {}) {
      const query = q.normalize('NFKC').trim().toLocaleLowerCase();
      const progress = readVocabularyProgress();
      const signedIn = Boolean(localStorage.getItem(FIXTURE_USER_KEY));
      let words = vocabularyFixture.filter((word) => (
        (!query || word.word.toLocaleLowerCase().includes(query) || word.meaningBn.includes(query))
        && (!category || word.categories.includes(category))
        && (!difficulty || word.difficulty === difficulty)
      ));
      if (status) {
        if (!signedIn && status !== 'new') words = [];
        else if (status === 'new') words = words.filter((word) => !progress[word.id]?.learned);
        else words = words.filter((word) => progress[word.id]?.[status]);
      }
      return wait({
        words: words.slice(offset, offset + limit).map(withVocabularyProgress),
        total: words.length,
        offset,
        limit,
        categories: [...new Set(vocabularyFixture.flatMap((word) => word.categories))].sort(),
      });
    },
    getVocabularyWordOfDay: () => {
      const day = new Date().toISOString().slice(0, 10);
      const index = Math.floor(Date.now() / 86_400_000) % vocabularyFixture.length;
      return wait({ day, word: withVocabularyProgress(vocabularyFixture[index]) });
    },
    getVocabularyProgressSummary: () => {
      const progress = Object.values(readVocabularyProgress());
      const dailyTarget = Number(localStorage.getItem('edtech:vocabulary-target') || 10);
      return wait({
        day: new Date().toISOString().slice(0, 10),
        dailyTarget,
        learnedToday: progress.filter((entry) => entry.learnedToday).length,
        questionsAnsweredToday: 0,
        questionsCorrectToday: 0,
        learned: progress.filter((entry) => entry.learned).length,
        difficult: progress.filter((entry) => entry.difficult).length,
        favourite: progress.filter((entry) => entry.favourite).length,
        due: progress.filter((entry) => entry.learned && entry.nextReviewAt && new Date(entry.nextReviewAt) <= new Date()).length,
        missed: progress.filter((entry) => entry.missCount > 0).length,
        totalPublished: vocabularyFixture.length,
      });
    },
    setVocabularyTarget: (dailyTarget) => {
      localStorage.setItem('edtech:vocabulary-target', String(dailyTarget));
      return wait({ dailyTarget, timezoneOffsetMin: -new Date().getTimezoneOffset() });
    },
    setVocabularyWordState: (wordId, state, value) => {
      const progress = readVocabularyProgress();
      const next = { ...(progress[wordId] || { learned: false, difficult: false, favourite: false, missCount: 0 }) };
      next[state] = value;
      if (state === 'learned' && value && !next.learnedToday) {
        next.learnedToday = true;
        next.nextReviewAt = new Date(Date.now() + 86_400_000).toISOString();
      }
      progress[wordId] = next;
      writeVocabularyProgress(progress);
      return wait(next);
    },
    getVocabularyReview: (type = 'due') => {
      const progress = readVocabularyProgress();
      const words = vocabularyFixture.filter((word) => (
        type === 'due'
          ? progress[word.id]?.learned && progress[word.id]?.nextReviewAt && new Date(progress[word.id].nextReviewAt) <= new Date()
          : progress[word.id]?.missCount > 0
      )).map(withVocabularyProgress);
      return wait({ words });
    },
    answerVocabularyReview: ({ wordId, known }) => {
      const r = applyVocabularyReview(wordId, known);
      return wait({ ...r, word: withVocabularyProgress(vocabularyFixture.find((word) => word.id === wordId)) });
    },
    createVocabularyReviewQuiz: (type = 'due', count = 10) => {
      const progress = readVocabularyProgress();
      const due = vocabularyFixture
        .map((word, index) => ({ word, index }))
        .filter(({ word }) => (type === 'due'
          ? progress[word.id]?.learned && progress[word.id]?.nextReviewAt && new Date(progress[word.id].nextReviewAt) <= new Date()
          : progress[word.id]?.missCount > 0))
        .slice(0, count);
      const order = ['meaning', 'synonym', 'antonym'];
      const questions = due.map(({ word, index }, k) => {
        const mode = order[k % 3];
        const answer = mode === 'synonym' ? word.synonyms[0] : mode === 'antonym' ? word.antonyms[0] : word.meaningBn;
        const values = vocabularyFixture.map((entry) => (mode === 'synonym' ? entry.synonyms[0] : mode === 'antonym' ? entry.antonyms[0] : entry.meaningBn));
        const options = [...new Set([answer, ...values.filter((value) => value && value !== answer)])].slice(0, 4)
          .map((text, optionIndex) => ({ optionId: `vopt_${optionIndex}_${String(index).padStart(6, '0')}`, text }));
        return {
          questionId: `question_${String(index).padStart(12, '0')}`,
          index: k,
          mode,
          prompt: mode === 'meaning' ? `Choose the correct Bengali meaning of “${word.word}”.` : `Choose a ${mode} of “${word.word}”.`,
          options,
        };
      }).filter((question) => question.options.length === 4);
      if (!questions.length) return wait({ sessionToken: null, type, questions: [] });
      const sessionToken = `fixture_${Math.random().toString(36).slice(2).padEnd(40, '0')}`;
      vocabularySessions.set(sessionToken, questions);
      vocabularyReviewTokens.add(sessionToken);
      return wait({ sessionToken, type, questions });
    },
    createVocabularyPracticeSession: ({ mode, count = 10 }) => {
      const questions = vocabularyFixture.slice(0, count).map((word, index) => {
        const answer = mode === 'synonym' ? word.synonyms[0]
          : mode === 'antonym' ? word.antonyms[0]
            : ['fill_blank', 'identify'].includes(mode) ? word.word
              : mode === 'context' ? word.exampleEn : word.meaningBn;
        const blank = word.exampleEn.replace(new RegExp(`\\b${word.word}\\b`, 'i'), '_____');
        const values = mode === 'synonym' ? vocabularyFixture.map((entry) => entry.synonyms[0])
          : mode === 'antonym' ? vocabularyFixture.map((entry) => entry.antonyms[0])
            : ['fill_blank', 'identify'].includes(mode) ? vocabularyFixture.map((entry) => entry.word)
              : mode === 'context' ? vocabularyFixture.map((entry) => entry.exampleEn)
                : vocabularyFixture.map((entry) => entry.meaningBn);
        const options = [...new Set([answer, ...values.filter((value) => value !== answer)])].slice(0, 4)
          .map((text, optionIndex) => ({ optionId: `vopt_${optionIndex}_${String(index).padStart(6, '0')}`, text }));
        return {
          questionId: `question_${String(index).padStart(12, '0')}`,
          index,
          mode,
          prompt: mode === 'context' ? `Which sentence best demonstrates “${word.word}”?`
            : mode === 'fill_blank' ? `Complete the sentence: ${blank}`
              : mode === 'identify' ? `Which word completes this sentence and matches “${word.definitionEn}”? ${blank}`
                : mode === 'match' ? `Match “${word.word}” to its Bengali meaning.`
                  : mode === 'synonym' || mode === 'antonym' ? `Choose a ${mode} of “${word.word}”.`
                    : `What does “${word.word}” mean?`,
          options,
        };
      }).filter((question) => question.options.length === 4);
      const sessionToken = `fixture_${Math.random().toString(36).slice(2).padEnd(40, '0')}`;
      vocabularySessions.set(sessionToken, questions);
      return wait({ sessionToken, mode, questions });
    },
    answerVocabularyPractice: (token, { questionId, selectedOptionId }) => {
      const question = vocabularySessions.get(token)?.find((entry) => entry.questionId === questionId);
      if (!question) return notFound('Practice question');
      const word = vocabularyFixture[Number(questionId.slice(-12))];
      const answer = question.mode === 'synonym' ? word.synonyms[0]
        : question.mode === 'antonym' ? word.antonyms[0]
          : ['fill_blank', 'identify'].includes(question.mode) ? word.word
            : question.mode === 'context' ? word.exampleEn : word.meaningBn;
      const correctOptionId = question.options.find((entry) => entry.text === answer)?.optionId;
      const isCorrect = selectedOptionId === correctOptionId;
      return wait({
        questionId,
        selectedOptionId,
        isCorrect,
        correctOptionId,
        review: vocabularyReviewTokens.has(token) ? applyVocabularyReview(word.id, isCorrect) : null,
        explanation: {
          word: word.word,
          pronunciation: word.pronunciation ?? null,
          pronunciationSource: word.pronunciationSource ?? null,
          definitionEn: word.definitionEn,
          meaningBn: word.meaningBn,
          explanationBn: word.explanationBn,
          exampleEn: word.exampleEn,
          exampleBn: word.exampleBn,
          synonyms: word.synonyms,
          antonyms: word.antonyms,
          related: (() => {
            const find = (term) => vocabularyFixture.find((entry) => entry.word.toLowerCase() === String(term).toLowerCase());
            const entry = (term) => ({ word: term, meaningBn: find(term)?.meaningBn ?? null, definitionEn: find(term)?.definitionEn ?? null });
            const bengali = ['meaning', 'match'].includes(question.mode);
            return {
              synonyms: word.synonyms.map(entry),
              antonyms: word.antonyms.map(entry),
              options: question.mode === 'context' ? [] : question.options.map((o) => {
                if (!bengali) return { optionId: o.optionId, text: o.text, ...entry(o.text) };
                const w = vocabularyFixture.find((x) => x.meaningBn === o.text);
                return { optionId: o.optionId, text: o.text, word: w?.word ?? null, meaningBn: o.text, definitionEn: w?.definitionEn ?? null };
              }),
            };
          })(),
        },
      });
    },
    listCategories: (language) =>
      wait({
        language,
        categories: catalogFixture.map((c) => ({
          code: c.code,
          name: c.name,
          conductingBody: c.conductingBody,
          exams: c.exams,
          subjectCount: c.subjects.length,
          questionCount: c.subjects.reduce((n, s) => n + subjectStats(s, language).questions, 0),
        })),
      }),

    getCategory(code, language) {
      const c = find(code);
      if (!c) return notFound('Category');
      return wait({
        language,
        category: { code: c.code, name: c.name, conductingBody: c.conductingBody, exams: c.exams },
        subjects: c.subjects.map((s) => {
          const st = subjectStats(s, language);
          return { code: s.code, name: s.name, topicCount: s.topics.length, questionCount: st.questions, pyqCount: st.pyqs };
        }),
      });
    },

    getSubject(code, subjectCode, language) {
      const c = find(code);
      const s = c?.subjects.find((x) => x.code === subjectCode);
      if (!s) return notFound('Subject');
      return wait({
        language,
        category: { code: c.code, name: c.name },
        subject: { code: s.code, name: s.name },
        topics: s.topics.map((t) => {
          const st = topicStats(s.code, t.code, language);
          return {
            ...t,
            ...st,
            verifiedPyqCount: 0,
            wbcsPyqCount: 0,
            otherWbpscPyqCount: 0,
            adaptedPyqCount: 0,
            originalPracticeCount: 0,
            unclassifiedCount: 0,
            subtopics: (t.subtopics || []).map((subtopic) => ({
              ...subtopic,
              questionCount: 0,
              verifiedPyqCount: 0,
            })),
            difficulty: level(st.avgDifficulty),
            hasSummary: `${s.code}.${t.code}` === FIXTURE_TOPIC,
          };
        }),
      });
    },

    getTopicSummary: ({ subject, topic }) =>
      wait(`${subject}.${topic}` === FIXTURE_TOPIC ? profitLossTopic.summary : null),

    practiceSource: ({ subject, topic }) =>
      createFixturePracticeSource(`${subject}.${topic}` === FIXTURE_TOPIC ? practiceBank : []),

    ...createFixtureMockApi(wait),
    ...createFixtureAuthApi(wait),
  };
}
