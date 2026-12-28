import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const envText = readFileSync(new URL('../../.env', import.meta.url), 'utf8')
const projectRef = new URL(envText.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]).hostname.split('.')[0]
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const attemptId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const paperId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const user = { id: userId, email: 'cat-analytics@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const questions = [
  { id: 'v1', section: 'VARC', order_in_section: 1, qtype: 'MCQ', stem_md: 'Read the passage.', options: ['A', 'B', 'C', 'D'], correct_option: 0, topic: 'RC' },
  { id: 'd1', section: 'DILR', order_in_section: 1, qtype: 'MCQ', stem_md: 'Which is largest?', options: ['A', 'B', 'C', 'D'], correct_option: 1, topic: 'Tables-Charts' },
  { id: 'q1', section: 'QA', order_in_section: 1, qtype: 'MCQ', stem_md: 'What is 2 + 2?', options: ['2', '4', '6', '8'], correct_option: 1, topic: 'Averages' },
  { id: 'q2', section: 'QA', order_in_section: 2, qtype: 'TITA', stem_md: 'Half of 20?', correct_tita: '10', topic: 'Averages' },
]

async function mockAnalytics(page, store) {
  await page.route('**/*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (path.includes('/auth/v1/user')) return route.fulfill({ json: user })
    if (path.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: userId, display_name: 'CAT Tester' } })
    if (path.includes('/rest/v1/cat_admins')) return route.fulfill({ json: [] })
    if (path.includes('/rest/v1/cat_papers')) return route.fulfill({ json: [{ id: paperId, title: 'Starter, CAT', source: 'custom' }] })
    if (path.includes('/rest/v1/cat_attempts')) {
      if (method === 'PATCH') {
        Object.assign(store.attempt, route.request().postDataJSON())
        return route.fulfill({ json: { id: attemptId, key_lesson: store.attempt.key_lesson } })
      }
      return route.fulfill({ json: url.searchParams.has('id') ? store.attempt : [store.attempt] })
    }
    if (path.includes('/rest/v1/cat_responses')) {
      if (method === 'PATCH') {
        const id = url.searchParams.get('question_id')?.replace('eq.', '')
        const row = store.rows.find((item) => item.question_id === id)
        if (!row) return route.fulfill({ json: [] })
        if (url.searchParams.get('revisit_started_at') === 'is.null' && row.revisit_started_at) return route.fulfill({ json: [] })
        if (url.searchParams.get('revisit_completed_at') === 'is.null' && row.revisit_completed_at) return route.fulfill({ json: [] })
        Object.assign(row, route.request().postDataJSON())
        return route.fulfill({ json: [row] })
      }
      return route.fulfill({ json: store.rows })
    }
    return route.fulfill({ json: [] })
  })
  await page.addInitScript(({ projectRef, user }) => {
    localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }))
  }, { projectRef, user })
}

test('skipped review survives refresh and updates history and exact CSV', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const store = {
    attempt: { id: attemptId, paper_id: paperId, mode: 'full_mock', finished_at: '2026-12-28T12:00:00Z',
      started_at: '2026-12-28T10:00:00Z', runtime_state: { paper: { title: 'Starter, CAT' }, questions, stimuli: [] }, key_lesson: '' },
    rows: questions.map((question, index) => ({ attempt_id: attemptId, question_id: question.id, question_snapshot: question,
      final_status: index < 2 ? 'ANSWERED' : 'NOT_ANSWERED', answer_given: index < 2 ? index : null,
      is_correct: index < 2 ? true : null, time_spent_ms: index < 2 ? 70_000 : 20_000,
      visit_count: 1, revisit_solved: null, revisit_started_at: null, revisit_completed_at: null })),
  }
  await mockAnalytics(page, store)
  await page.goto(`/cat/results/${attemptId}`)
  await expect(page.getByRole('heading', { name: 'Scorecard' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Post-mock review' })).toContainText('2 skipped questions')
  await page.getByRole('textbox', { name: 'Key lesson' }).fill('Review QA, then retry')
  await page.getByRole('button', { name: 'Save lesson' }).click()
  await expect(page.getByRole('status')).toContainText('Lesson saved.')
  await page.getByRole('link', { name: 'Review skipped questions' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/results/${attemptId}/review$`))
  await page.getByRole('button', { name: 'Start stopwatch' }).click()
  await expect(page.getByText('What is 2 + 2?')).toBeVisible()
  const startedAt = store.rows[2].revisit_started_at
  await page.reload()
  await expect(page.getByRole('button', { name: 'Submit review answer' })).toBeVisible()
  expect(store.rows[2].revisit_started_at).toBe(startedAt)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_REVIEW_SCREENSHOT) await page.screenshot({ path: process.env.CAT_REVIEW_SCREENSHOT, fullPage: true })
  await page.getByRole('radio', { name: /B\. 4/ }).check()
  await page.getByRole('button', { name: 'Submit review answer' }).click()
  await expect(page.getByText('Solved under 2:00 · +3 left on the table')).toBeVisible()
  expect(store.rows[2].revisit_solved).toBe(true)
  expect(store.rows[2].answer_given).toBe(null)
  await page.getByRole('button', { name: /QA 2/ }).click()
  await page.getByRole('button', { name: 'Start stopwatch' }).click()
  store.rows[3].revisit_started_at = new Date(Date.now() - 121_000).toISOString()
  await page.reload()
  await page.getByRole('textbox', { name: 'Review answer' }).fill('   ')
  await expect(page.getByRole('button', { name: 'Submit review answer' })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Review answer' }).fill('10')
  await page.getByRole('button', { name: 'Submit review answer' }).click()
  expect(store.rows[3].revisit_solved).toBe(false)
  await expect(page.getByText('Skipped but solvable:')).toContainText('1')
  await page.getByRole('link', { name: 'Results' }).click()
  await expect(page.getByRole('region', { name: 'Post-mock review' })).toContainText('+3 marks left on the table')
  await page.getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByRole('heading', { name: 'CAT Analytics' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Mock history table' })).toContainText('Starter, CAT')
  await expect(page.getByRole('region', { name: 'Topic dashboard' })).toContainText('Averages')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Mock Log CSV' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('examforge-cat-mock-log.csv')
  const csv = readFileSync(await download.path(), 'utf8')
  expect(csv).toContain('Mock #,Date,Source,VARC,DILR,QA,Total,QA attempts,QA skipped but solvable,Key lesson,Accuracy %')
  expect(csv).toContain('"Starter, CAT"')
  expect(csv).toContain('Review QA, then retry')
  expect(csv).toContain(',1,')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (process.env.CAT_ANALYTICS_SCREENSHOT) await page.screenshot({ path: process.env.CAT_ANALYTICS_SCREENSHOT, fullPage: true })
})
