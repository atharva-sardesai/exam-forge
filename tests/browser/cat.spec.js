import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const envText = readFileSync(new URL('../../.env', import.meta.url), 'utf8')
const supabaseUrl = envText.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]
const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const paperId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const attemptId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const user = { id: userId, email: 'tester@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const paper = { id: paperId, title: 'CAT Test Mock', source: 'custom', section_time_seconds: 5 }
const questions = [
  { id: 'v1', paper_id: paperId, section: 'VARC', order_in_section: 1, qtype: 'MCQ', stem_md: 'Read this VARC question.', options: ['First', 'Second', 'Third', 'Fourth'], correct_option: 1 },
  { id: 'v2', paper_id: paperId, section: 'VARC', order_in_section: 2, qtype: 'MCQ', stem_md: 'Second VARC question.', options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correct_option: 0 },
  { id: 'd1', paper_id: paperId, section: 'DILR', order_in_section: 1, qtype: 'MCQ', stem_md: 'Which row is largest?', options: ['A', 'B', 'C', 'D'], correct_option: 2, stimulus_id: 's1' },
  { id: 'q1', paper_id: paperId, section: 'QA', order_in_section: 1, qtype: 'TITA', stem_md: 'What is 6 times 7?', correct_tita: '42' },
]
const stimuli = [{ id: 's1', paper_id: paperId, section: 'DILR', title: 'Data table', body_md: '| Row | Value |\n| --- | --- |\n| A | 10 |\n\n$\\sqrt{4}=2$' }]
const practiceStimuli = [
  { id: 's1', paper_id: paperId, section: 'DILR', kind: 'DILR_SET', title: 'Logic set', body_md: 'Set data' },
  { id: 'rc1', paper_id: paperId, section: 'VARC', kind: 'RC_PASSAGE', title: 'Reading passage', body_md: 'A short passage.' },
]
const practiceQuestions = [
  { ...questions[0], stem_md: 'Reading question', topic: 'RC', stimulus_id: 'rc1' },
  { ...questions[1], stem_md: 'VA question', topic: 'Para-jumble' },
  { ...questions[2], stem_md: 'Logic question', stimulus_id: 's1' },
  { ...questions[3], stem_md: 'Compute 42', topic: 'Percentages' },
  { id: 'q2', paper_id: paperId, section: 'QA', order_in_section: 2, qtype: 'MCQ', stem_md: 'Percentage question', options: ['10', '20', '30', '40'], correct_option: 0, topic: 'Percentages' },
]

async function mockCat(page, store, content = {}) {
  await page.route('**/*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    if (url.pathname.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: userId, display_name: 'CAT Tester', email: user.email } })
    if (url.pathname.includes('/auth/v1/user')) return route.fulfill({ json: user })
    if (url.pathname.includes('/rest/v1/cat_papers')) return route.fulfill({ json: url.searchParams.has('id') ? content.paper || paper : content.papers || [content.paper || paper] })
    if (url.pathname.includes('/rest/v1/cat_questions')) return route.fulfill({ json: content.questions || questions })
    if (url.pathname.includes('/rest/v1/cat_stimuli')) return route.fulfill({ json: content.stimuli || stimuli })
    if (url.pathname.includes('/rest/v1/cat_attempts')) {
      if (method === 'POST') { store.attempt = { ...route.request().postDataJSON(), id: attemptId }; return route.fulfill({ json: { id: attemptId } }) }
      if (method === 'PATCH') { store.attempt = { ...store.attempt, ...route.request().postDataJSON() }; return route.fulfill({ json: url.searchParams.has('select') ? { id: attemptId } : [] }) }
      if (method === 'DELETE') { store.attempt = null; store.responses = null; return route.fulfill({ json: { id: attemptId } }) }
      const attempts = store.attempts || (store.attempt ? [store.attempt] : [])
      const filter = url.searchParams.get('finished_at')
      if (filter === 'is.null') return route.fulfill({ json: attempts.filter((attempt) => !attempt.finished_at) })
      if (filter === 'not.is.null') return route.fulfill({ json: attempts.filter((attempt) => attempt.finished_at) })
      return route.fulfill({ json: attempts.find((attempt) => `eq.${attempt.id}` === url.searchParams.get('id')) || store.attempt })
    }
    if (url.pathname.includes('/rest/v1/cat_responses')) {
      if (method === 'POST') { store.responses = route.request().postDataJSON(); return route.fulfill({ json: [] }) }
      const rows = store.responses || []
      const attemptFilter = url.searchParams.get('attempt_id')
      const timeFilter = url.searchParams.get('time_spent_ms')
      return route.fulfill({ json: rows.filter((row) => (!attemptFilter || attemptFilter === `eq.${row.attempt_id}`) && (!timeFilter || row.time_spent_ms > 90_000)) })
    }
    return route.fulfill({ json: [] })
  })
  await page.addInitScript(({ projectRef, user }) => {
    localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }))
  }, { projectRef, user })
}

test('CAT mock settings, saved answers, refresh, section locks, and keypad', async ({ page }) => {
  const store = {}
  await mockCat(page, store)
  await page.goto(`/cat/papers/${paperId}/instructions`)
  await expect(page.getByRole('heading', { name: 'CAT Test Mock' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Practice timers' })).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'Practice timers' }).check()
  await page.getByRole('button', { name: /Begin Full Mock/ }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/attempts/${attemptId}$`))
  if (process.env.CAT_SCREENSHOT) await page.screenshot({ path: process.env.CAT_SCREENSHOT, fullPage: true })
  expect(store.attempt.settings.practiceTimers).toBe(true)
  await expect(page.getByText('Read this VARC question.')).toBeVisible()
  await page.getByRole('radio', { name: /Second/ }).check()
  await page.getByRole('button', { name: 'Question 2: Not visited' }).click()
  await expect(page.getByRole('button', { name: 'Question 1: Not answered' })).toBeVisible()
  await page.getByRole('button', { name: 'Question 1: Not answered' }).click()
  await expect(page.getByRole('radio', { name: /Second/ })).not.toBeChecked()
  await page.getByRole('radio', { name: /Second/ }).check()
  await page.getByRole('button', { name: 'Save & Next' }).click()
  await expect(page.getByRole('button', { name: 'Question 1: Answered' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Question 1: Answered' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'VARC complete' })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'Continue to DILR' }).click()
  await expect(page.getByText('Which row is largest?')).toBeVisible()
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.locator('.katex').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Question 1: Not answered/ })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'DILR complete' })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'Continue to QA' }).click()
  await expect(page.getByText('What is 6 times 7?')).toBeVisible()
  const answer = page.getByRole('textbox', { name: 'Numeric answer' })
  await answer.press('4')
  await expect(answer).toHaveValue('')
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('button', { name: '2', exact: true }).click()
  await expect(answer).toHaveValue('42')
  await page.getByRole('button', { name: 'Save & Next' }).click()
  await expect(page.getByRole('heading', { name: 'QA complete' })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}$`))
  await expect(page.getByRole('heading', { name: 'Scorecard' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Time per question' })).toBeVisible()
  expect(store.responses).toHaveLength(4)
  expect(store.attempt.total_score).toBe(6)
})

test('CAT exam remains usable on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockCat(page, {})
  await page.goto(`/cat/papers/${paperId}/instructions`)
  await page.getByRole('button', { name: /Begin Full Mock/ }).click()
  await expect(page.getByText('Read this VARC question.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save & Next' })).toBeVisible()
  await page.getByRole('button', { name: 'Calculator' }).click()
  await expect(page.getByRole('dialog', { name: 'Calculator' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Calculator' }).getByRole('button', { name: '7' }).click()
  await expect(page.getByRole('dialog', { name: 'Calculator' })).toContainText('7')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.CAT_MOBILE_SCREENSHOT, fullPage: true })
})

test('Exit can leave an attempt resumable or discard it without changing the paper', async ({ page }) => {
  const store = {}
  await mockCat(page, store, { paper: { ...paper, section_time_seconds: 2400 } })
  await page.goto(`/cat/papers/${paperId}/instructions`)
  await page.getByRole('button', { name: /Begin Full Mock/ }).click()
  await expect(page.getByRole('button', { name: 'Exit' })).toBeVisible()
  const deadline = store.attempt.section_deadline_at
  await page.getByRole('button', { name: 'Exit' }).click()
  await expect(page.getByRole('dialog', { name: 'Exit CAT attempt' })).toContainText('section countdown continues')
  await page.getByRole('button', { name: 'Leave and resume later' }).click()
  await expect(page).toHaveURL(/\/cat$/)
  expect(store.attempt.runtime_state.activeSince).toBe(null)
  expect(store.attempt.section_deadline_at).toBe(deadline)
  await page.getByRole('link', { name: 'Continue CAT Test Mock, VARC' }).click()
  await expect(page.getByText('Read this VARC question.')).toBeVisible()
  await expect.poll(() => store.attempt.runtime_state.activeSince).not.toBe(null)
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByRole('button', { name: 'Discard attempt' }).click()
  await expect(page).toHaveURL(/\/cat$/)
  expect(store.attempt).toBe(null)
  await expect(page.getByRole('link', { name: /Continue CAT Test Mock/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Configure Mock/ })).toBeVisible()
})

test('CAT library lists available papers and unfinished attempts', async ({ page }) => {
  const store = { attempt: { id: attemptId, paper_id: paperId, current_section: 'DILR', started_at: new Date().toISOString(), finished_at: null } }
  await mockCat(page, store)
  await page.goto('/cat')
  await expect(page.getByRole('heading', { name: 'CAT Practice' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Configure Mock/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Continue CAT Test Mock, DILR' })).toHaveAttribute('href', `/cat/attempts/${attemptId}`)
})

test('CAT results and slow log show stored timing, visits, and topic filtering', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const reviewQuestions = questions.map((question) => question.id === 'q1' ? { ...question, solution_md: '6 × 7 = 42.' } : question)
  const store = {
    attempt: { id: attemptId, paper_id: paperId, started_at: '2026-12-28T10:00:00Z', finished_at: '2026-12-28T12:00:00Z', total_score: 5, runtime_state: { paper: { title: paper.title }, questions: reviewQuestions, stimuli } },
    responses: [
      { attempt_id: attemptId, question_id: 'v1', question_snapshot: { ...questions[0], topic: 'RC' }, final_status: 'ANSWERED', answer_given: 1, is_correct: true, marks: 3, time_spent_ms: 40_000, visit_count: 2 },
      { attempt_id: attemptId, question_id: 'v2', question_snapshot: { ...questions[1], topic: 'RC' }, final_status: 'ANSWERED', answer_given: 1, is_correct: false, marks: -1, time_spent_ms: 100_000, visit_count: 1 },
      { attempt_id: attemptId, question_id: 'd1', question_snapshot: { ...questions[2], topic: 'Tables-Charts' }, final_status: 'ANSWERED', answer_given: 2, is_correct: true, marks: 3, time_spent_ms: 135_000, visit_count: 3 },
      { attempt_id: attemptId, question_id: 'q1', question_snapshot: { ...reviewQuestions[3], topic: 'Averages' }, final_status: 'NOT_ANSWERED', answer_given: null, is_correct: null, marks: 0, time_spent_ms: 10_000, visit_count: 1 },
    ],
  }
  await mockCat(page, store)
  await page.goto(`/cat/results/${attemptId}`)
  await expect(page.getByRole('heading', { name: 'Scorecard' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Time per question' }).locator('details[id^="question-"]')).toHaveCount(4)
  await expect(page.getByRole('region', { name: 'Time per question' }).getByText('02:15')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Time per question' }).getByText('3 visits', { exact: false }).first()).toBeVisible()
  const wrong = page.locator('#question-v2')
  await wrong.locator('summary').click()
  await expect(wrong.getByRole('group', { name: 'Your answer' })).toContainText('B. Beta')
  await expect(wrong.getByRole('group', { name: 'Correct answer' })).toContainText('A. Alpha')
  await expect(wrong).toContainText('No explanation was included with this question.')
  const numeric = page.locator('#question-q1')
  await numeric.locator('summary').click()
  await expect(numeric.getByRole('group', { name: 'Your answer' })).toContainText('None')
  await expect(numeric.getByRole('group', { name: 'Correct answer' })).toContainText('42')
  await expect(numeric).toContainText('6 × 7 = 42.')
  const setReview = page.locator('#question-d1')
  await setReview.locator(':scope > summary').click()
  await setReview.getByText('View passage / set: Data table').click()
  await expect(setReview.getByRole('table')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_RESULTS_SCREENSHOT) await page.screenshot({ path: process.env.CAT_RESULTS_SCREENSHOT, fullPage: true })
  await page.getByRole('link', { name: 'Slow Log' }).click()
  await expect(page.getByRole('heading', { name: 'Slow Log' })).toBeVisible()
  await expect(page.getByText('2 of 2 questions')).toBeVisible()
  await page.getByRole('combobox', { name: 'Filter by topic' }).selectOption('RC')
  await expect(page.getByText('1 of 2 questions')).toBeVisible()
  await expect(page.getByRole('link', { name: /CAT Test Mock · VARC 2/ })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_SLOWLOG_SCREENSHOT) await page.screenshot({ path: process.env.CAT_SLOWLOG_SCREENSHOT, fullPage: true })
  await page.getByRole('link', { name: /CAT Test Mock · VARC 2/ }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}#question-v2$`))
  await expect(page.locator('#question-v2')).toHaveAttribute('open', '')
  await expect(page.locator('#question-v2').getByRole('group', { name: 'Your answer' })).toContainText('B. Beta')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_RESULTS_DESKTOP_SCREENSHOT) await page.screenshot({ path: process.env.CAT_RESULTS_DESKTOP_SCREENSHOT, fullPage: true })
  await page.getByRole('link', { name: 'CAT papers' }).click()
  await expect(page.getByRole('heading', { name: 'Recent Results' })).toBeVisible()
  await expect(page.getByRole('link', { name: /5 marks/ })).toHaveAttribute('href', `/cat/results/${attemptId}`)
})

test('sectional can end early only when explicitly enabled', async ({ page }) => {
  const store = {}
  await mockCat(page, store, { questions: practiceQuestions, stimuli: practiceStimuli })
  await page.goto(`/cat/papers/${paperId}/practice`)
  await expect(page.getByRole('heading', { name: 'Practice Setup' })).toBeVisible()
  if (process.env.CAT_PRACTICE_DESKTOP_SCREENSHOT) await page.screenshot({ path: process.env.CAT_PRACTICE_DESKTOP_SCREENSHOT, fullPage: true })
  await expect(page.getByRole('checkbox', { name: 'Practice timers' })).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'Allow early finish' }).check()
  await page.getByRole('button', { name: /Start Sectional/ }).click()
  await expect(page.getByText('Compute 42')).toBeVisible()
  expect(store.attempt.mode).toBe('sectional')
  expect(store.attempt.settings.sectionOrder).toEqual(['QA'])
  await page.getByRole('button', { name: 'Finish Practice' }).click()
  await page.getByRole('button', { name: 'Finish now' }).click()
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}$`))
  await expect(page.getByRole('heading', { name: 'Scorecard' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'VARC' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'QA' })).toBeVisible()
})

test('Topic Speed selects QA topics and saves a draft at the hard cap', async ({ page }) => {
  const store = {}
  await mockCat(page, store, { questions: practiceQuestions, stimuli: practiceStimuli })
  await page.goto(`/cat/papers/${paperId}/practice`)
  await page.getByRole('button', { name: 'Topic Speed' }).click()
  await expect(page.getByRole('checkbox', { name: 'Practice timers' })).toBeChecked()
  await page.getByRole('button', { name: 'Verbal Ability' }).click()
  await expect(page.getByRole('checkbox', { name: 'Para-jumble' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'RC', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Quant' }).click()
  await page.getByRole('checkbox', { name: 'Percentages' }).check()
  await page.getByRole('spinbutton', { name: 'Question count' }).fill('2')
  await page.getByRole('checkbox', { name: 'Hard 2-minute cap per question' }).check()
  await page.getByRole('checkbox', { name: 'Allow early finish' }).check()
  await page.getByRole('button', { name: /Start Topic Speed/ }).click()
  await expect(page.getByText('Compute 42')).toBeVisible()
  expect(store.attempt.settings.hardQuestionCapMs).toBe(120_000)
  expect(store.attempt.settings.sectionTimeSeconds).toBe(240)
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.evaluate((id) => {
    const key = `cat-attempt-${id}`
    const state = JSON.parse(sessionStorage.getItem(key))
    state.activeSince = Date.now() - 119_000
    state.updatedAt = Date.now() + 1000
    sessionStorage.setItem(key, JSON.stringify(state))
  }, attemptId)
  await page.reload()
  await expect(page.getByText('Percentage question')).toBeVisible({ timeout: 8000 })
  await expect(page.getByRole('button', { name: /Question 1: Answered, time cap reached/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Finish Practice' }).click()
  await page.getByRole('button', { name: 'Finish now' }).click()
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}$`))
  expect(store.responses.find((response) => response.question_id === 'q1').answer_given).toBe('42')
})

test('DILR set and RC passage drills use per-group clocks and manual finish', async ({ page }) => {
  const store = {}
  await page.setViewportSize({ width: 390, height: 844 })
  await mockCat(page, store, { questions: practiceQuestions, stimuli: practiceStimuli })
  await page.goto(`/cat/papers/${paperId}/practice`)
  await expect(page.getByRole('heading', { name: 'Practice Setup' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_PRACTICE_SCREENSHOT) await page.screenshot({ path: process.env.CAT_PRACTICE_SCREENSHOT, fullPage: true })
  await page.getByRole('button', { name: 'DILR Sets' }).click()
  await page.getByRole('checkbox', { name: /Logic set/ }).check()
  await page.getByRole('button', { name: /Start DILR Sets/ }).click()
  await expect(page.getByText('Logic question')).toBeVisible()
  await expect(page.getByText(/Set 1:/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_GROUP_SCREENSHOT) await page.screenshot({ path: process.env.CAT_GROUP_SCREENSHOT, fullPage: true })
  expect(store.attempt.section_deadline_at).toBeNull()
  await page.getByRole('button', { name: 'Finish Practice' }).click()
  await page.getByRole('button', { name: 'Finish now' }).click()
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}$`))

  await page.goto(`/cat/papers/${paperId}/practice`)
  await page.getByRole('button', { name: 'RC Passages' }).click()
  await page.getByRole('checkbox', { name: /Reading passage/ }).check()
  await page.getByRole('button', { name: /Start RC Passages/ }).click()
  await expect(page.getByText('Reading question')).toBeVisible()
  await expect(page.getByText(/Passage 1:/)).toBeVisible()
  expect(store.attempt.mode).toBe('rc')
  await page.getByRole('button', { name: 'Finish Practice' }).click()
  await page.getByRole('button', { name: 'Finish now' }).click()
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}$`))
})

test('tag drill draws across papers but excludes reserved and wrong questions', async ({ page }) => {
  const store = { responses: [{ attempt_id: 'past', question_id: 'q2', is_correct: false }] }
  const pyqId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  const reservedId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  await mockCat(page, store, {
    papers: [
      { ...paper, reserve_for_mocks: false },
      { id: pyqId, title: 'CAT PYQ', source: 'PYQ', reserve_for_mocks: false },
      { id: reservedId, title: 'Reserved mock', source: 'PYQ', reserve_for_mocks: true },
    ],
    questions: [practiceQuestions[3], practiceQuestions[4],
      { ...practiceQuestions[4], id: 'q3', paper_id: pyqId },
      { ...practiceQuestions[4], id: 'q-reserved', paper_id: reservedId }],
    stimuli: [],
  })
  await page.goto('/cat/drills/new')
  await expect(page.getByRole('heading', { name: 'Build a drill' })).toBeVisible()
  await expect(page.getByText('2 questions match')).toBeVisible()
  await page.getByRole('button', { name: 'Start drill' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/attempts/${attemptId}$`))
  expect(store.attempt.mode).toBe('tag_drill')
  expect(store.attempt.paper_id).toBeNull()
  expect(store.attempt.runtime_state.questions.map((item) => item.id)).toEqual(['q1', 'q3'])
  await expect(page.getByText('Compute 42')).toBeVisible()
})

test('reserved papers stay available as mocks but not per-paper practice', async ({ page }) => {
  await mockCat(page, {}, { paper: { ...paper, reserve_for_mocks: true } })
  await page.goto('/cat')
  await expect(page.getByRole('link', { name: 'Configure Mock' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Practice Modes' })).toHaveCount(0)
  await page.goto(`/cat/papers/${paperId}/practice`)
  await expect(page.getByRole('alert')).toContainText('reserved for mocks')
  await expect(page.getByRole('button', { name: /Start Sectional/ })).toHaveCount(0)
})
