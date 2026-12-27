import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const envText = readFileSync(new URL('../../.env', import.meta.url), 'utf8')
const supabaseUrl = envText.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]
const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const user = { id: userId, email: 'tester@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }

const practiceExam = {
  id: 'exam-1',
  name: 'Math starter',
  description: 'A short practice exam',
  exam_config: { totalQuestions: 1, timeLimit: 30, passingScore: 70 },
  questions: [{ id: 'question-1', question_text: 'What is 2 + 2?', options: ['3', '4'], correct: [1], domain: 'Math', difficulty: 'easy' }],
}

async function mockAuth(page) {
  await page.route('**/*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.includes('/rest/v1/profiles')) {
      await route.fulfill({ json: { id: userId, display_name: 'Tester', email: user.email } })
    } else if (url.pathname.includes('/auth/v1/user')) {
      await route.fulfill({ json: user })
    } else if (url.pathname.includes('/rest/v1/exams')) {
      await route.fulfill({ json: url.searchParams.has('id') ? practiceExam : [practiceExam] })
    } else if (url.pathname.includes('/rest/v1/exam_attempts')) {
      await route.fulfill({ json: route.request().method() === 'POST' ? { id: 'attempt-1' } : { id: 'attempt-1', exam_id: 'exam-1', exams: { name: 'Math starter' }, score: 100, passed: true, correct_count: 1, total_questions: 1, question_snapshot: practiceExam.questions, answers: { 'question-1': [1] } } })
    } else if (url.pathname.includes('/rest/v1/reference_notes')) {
      await route.fulfill({ json: [{ id: 'note-1', title: 'Prep.md', note_type: 'markdown', content: '# Prep\n\n| Topic | Value |\n| --- | --- |\n| Algebra | 42 |', created_by: userId, creator: { display_name: 'Tester' }, file_size: 72, created_at: new Date().toISOString() }] })
    } else {
      await route.fulfill({ json: [] })
    }
  })
  await page.addInitScript(({ projectRef, user }) => {
    localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }))
  }, { projectRef, user })
}

test('a saved exam opens and answers survive refresh', async ({ page }) => {
  await mockAuth(page)
  await page.addInitScript(() => {
    if (sessionStorage.getItem('exam_session_test-session')) return
    sessionStorage.setItem('exam_session_test-session', JSON.stringify({
      exam: { id: 'exam-1', name: 'Mock exam' },
      config: { totalQuestions: 1, timeLimit: 30, passingScore: 70 },
      questions: [{ id: 'question-1', question_text: 'What is 2 + 2?', options: ['3', '4'], correct: [1], domain: 'Math', difficulty: 'easy' }],
      startedAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      currentIndex: 0,
      answers: {},
      flagged: [],
      violations: { tabSwitches: 0, fullscreenExits: 0 },
    }))
  })
  await page.goto('/exam-session/test-session')
  await expect(page.getByRole('heading', { name: 'What is 2 + 2?' })).toBeVisible()
  await page.getByRole('button', { name: 'B. 4' }).click()
  await expect(page.getByRole('button', { name: 'B. 4' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'What is 2 + 2?' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'B. 4' })).toHaveAttribute('aria-pressed', 'true')
})

test('notes render markdown tables in the inline preview', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/notes')
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Algebra' })).toBeVisible()
  await page.getByRole('button', { name: /Prep.md/ }).click()
  await expect(page).toHaveURL(/\/notes\?note=note-1$/)
  await expect(page.getByRole('table')).toBeVisible()
})

test('an exam can start, answer, submit, and show results', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/exams/exam-1')
  await expect(page.getByRole('heading', { name: 'Math starter' })).toBeVisible()
  await page.getByRole('button', { name: 'Begin Exam' }).click()
  await expect(page.getByRole('heading', { name: 'What is 2 + 2?' })).toBeVisible()
  await page.getByRole('button', { name: 'B. 4' }).click()
  await page.getByRole('button', { name: 'Submit Exam' }).click()
  await page.getByRole('button', { name: 'Confirm Submit' }).click()
  await expect(page).toHaveURL(/\/results\/attempt-1$/)
  await expect(page.getByText('100.0%')).toBeVisible()
})
