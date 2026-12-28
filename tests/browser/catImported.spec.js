import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

test.skip(!process.env.CAT_LIVE_IMPORT_SMOKE, 'Run explicitly against imported CAT papers')

const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).map((line) => line.match(/^([A-Z0-9_]+)=(.+)$/)).filter(Boolean)
  .map((match) => [match[1], match[2]]))
const projectRef = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const user = { id: userId, email: 'import-smoke@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const client = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })

async function importedPaper(title) {
  const { data: paper, error: paperError } = await client.from('cat_papers').select('*').eq('title', title).single()
  if (paperError) throw paperError
  const [questions, stimuli] = await Promise.all([
    client.from('cat_questions').select('*').eq('paper_id', paper.id).order('order_in_section'),
    client.from('cat_stimuli').select('*').eq('paper_id', paper.id),
  ])
  if (questions.error || stimuli.error) throw questions.error || stimuli.error
  return { paper, questions: questions.data, stimuli: stimuli.data }
}

async function mockSession(page, fixture) {
  const store = { attempt: null, responses: [] }
  await page.route('**/*.supabase.co/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (path.startsWith('/storage/v1/object/public/cat-figures/')) return route.continue()
    if (path.includes('/auth/v1/user')) return route.fulfill({ json: user })
    if (path.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: userId, display_name: 'Import Smoke' } })
    if (path.includes('/rest/v1/cat_admins')) return route.fulfill({ json: [] })
    if (path.includes('/rest/v1/cat_papers')) return route.fulfill({ json: url.searchParams.has('id') ? fixture.paper : [fixture.paper] })
    if (path.includes('/rest/v1/cat_questions')) return route.fulfill({ json: fixture.questions })
    if (path.includes('/rest/v1/cat_stimuli')) return route.fulfill({ json: fixture.stimuli })
    if (path.includes('/rest/v1/cat_attempts')) {
      if (method === 'POST') {
        store.attempt = { ...route.request().postDataJSON(), id: randomUUID() }
        return route.fulfill({ json: { id: store.attempt.id } })
      }
      if (method === 'PATCH') {
        store.attempt = { ...store.attempt, ...route.request().postDataJSON() }
        return route.fulfill({ json: url.searchParams.has('select') ? { id: store.attempt.id } : [] })
      }
      return route.fulfill({ json: store.attempt })
    }
    if (path.includes('/rest/v1/cat_responses')) {
      if (method === 'POST') { store.responses = route.request().postDataJSON(); return route.fulfill({ json: [] }) }
      return route.fulfill({ json: store.responses })
    }
    return route.fulfill({ json: [] })
  })
  await page.addInitScript(({ projectRef, user }) => {
    localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }))
  }, { projectRef, user })
  return store
}

test('imported S2 opens as a full mock and its DILR set displays the real figure', async ({ page }) => {
  const fixture = await importedPaper('PYQ 2017-S2')
  const store = await mockSession(page, fixture)
  await page.goto(`/cat/papers/${fixture.paper.id}/instructions`)
  await expect(page.getByRole('heading', { name: 'PYQ 2017-S2' })).toBeVisible()
  await expect(page.getByText('60 minutes', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: /Begin Full Mock/ }).click()
  await expect(page.getByText('VARC', { exact: true }).first()).toBeVisible()
  expect(store.attempt.mode).toBe('full_mock')
  expect(store.attempt.settings.sectionTimeSeconds).toBe(3600)
  expect(store.attempt.runtime_state.sectionOrder).toEqual(['VARC', 'DILR', 'QA'])
  expect(store.attempt.runtime_state.questions).toHaveLength(100)
  expect(store.attempt.runtime_state.questions.filter((question) => question.section === 'QA')).toHaveLength(34)
  await page.goto(`/cat/papers/${fixture.paper.id}/practice`)
  await page.getByRole('button', { name: /DILR 32/ }).click()
  await page.getByRole('button', { name: /Start Sectional/ }).click()
  await expect.poll(() => store.attempt?.runtime_state?.sectionOrder).toEqual(['DILR'])
  expect(store.attempt.settings.sectionTimeSeconds).toBe(3600)
  expect(store.attempt.runtime_state.questions).toHaveLength(32)
  await page.getByRole('button', { name: 'Question 13: Not visited' }).click()
  const image = page.getByRole('img', { name: 'Passage illustration' })
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0)
  await expect(image).toHaveAttribute('src', /cat-figures/)
})

for (const [section, count] of [['VARC', 34], ['QA', 34]]) {
  test(`imported S2 starts ${section} alone as a 60-minute sectional`, async ({ page }) => {
    const fixture = await importedPaper('PYQ 2017-S2')
    const store = await mockSession(page, fixture)
    await page.goto(`/cat/papers/${fixture.paper.id}/practice`)
    await page.getByRole('button', { name: new RegExp(`${section} ${count}`) }).click()
    if (section === 'QA') await page.getByRole('checkbox', { name: 'Allow early finish' }).check()
    await page.getByRole('button', { name: /Start Sectional/ }).click()
    await expect(page).toHaveURL(/\/cat\/attempts\//)
    expect(store.attempt.mode).toBe('sectional')
    expect(store.attempt.settings.sectionTimeSeconds).toBe(3600)
    expect(store.attempt.runtime_state.sectionOrder).toEqual([section])
    expect(store.attempt.runtime_state.questions).toHaveLength(count)
    expect(store.attempt.runtime_state.questions.every((question) => question.section === section)).toBe(true)
    if (section === 'QA') {
      const first = store.attempt.runtime_state.questions[0]
      expect(first.qtype).toBe('TITA')
      await page.getByRole('button', { name: '3', exact: true }).click()
      await page.getByRole('button', { name: 'Save & Next' }).click()
      await expect.poll(() => store.attempt?.runtime_state?.responses?.[first.id]?.answer_given).toBe('3')
      const race = store.attempt.runtime_state.questions.find((question) => question.order_in_section === 2)
      await expect(page.getByText('In a 10 km race', { exact: false }).first()).toBeVisible()
      await page.getByRole('button', { name: '2', exact: true }).click()
      await page.getByRole('button', { name: 'Save & Next' }).click()
      await expect.poll(() => store.attempt?.runtime_state?.responses?.[race.id]?.answer_given).toBe('2')
      await page.getByRole('button', { name: 'Finish Practice' }).click()
      await page.getByRole('button', { name: 'Finish now' }).click()
      await page.getByRole('button', { name: 'View Completion' }).click()
      const review = page.locator(`details#question-${race.id}`)
      await review.locator('summary').click()
      await expect(review.getByRole('group', { name: 'Your answer' })).toContainText('2')
      await expect(review.getByRole('group', { name: 'Correct answer' })).toContainText('1900')
      await expect(review).toContainText('A beats C by 1.9 km = 1900 m.')
    }
  })
}

test('imported Percentages drill saves an answer and scores it correctly', async ({ page }) => {
  const fixture = await importedPaper('QA Drill – Percentages 01')
  const store = await mockSession(page, fixture)
  await page.goto(`/cat/papers/${fixture.paper.id}/instructions`)
  await expect(page.getByText('This paper can still be used for Sectional practice.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: /Begin Full Mock/ })).toBeDisabled()
  await page.getByRole('link', { name: 'Open Practice Modes' }).click()
  await page.getByRole('checkbox', { name: 'Allow early finish' }).check()
  await page.getByRole('button', { name: /Start Sectional/ }).click()
  const first = fixture.questions.find((question) => question.section === 'QA' && question.order_in_section === 1)
  await page.locator(`input[name="answer-${first.id}"]`).nth(first.correct_option).check()
  await page.getByRole('button', { name: 'Save & Next' }).click()
  await expect.poll(() => store.attempt?.runtime_state?.responses?.[first.id]?.answer_given).toBe(first.correct_option)
  await page.getByRole('button', { name: 'Finish Practice' }).click()
  await page.getByRole('button', { name: 'Finish now' }).click()
  await page.getByRole('button', { name: 'View Completion' }).click()
  await expect.poll(() => store.attempt?.total_score).toBe(3)
  await expect(page).toHaveURL(/\/cat\/results\//)
  const review = page.locator(`details#question-${first.id}`)
  await review.locator('summary').click()
  await expect(review).toContainText('Correct answer')
  await expect(review).toContainText('B. Increased by 10%')
  await expect(review).toContainText('1.25 × 0.88 = 1.10')
})
