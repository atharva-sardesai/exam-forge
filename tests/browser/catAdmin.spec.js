import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const envText = readFileSync(new URL('../../.env', import.meta.url), 'utf8')
const supabaseUrl = envText.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]
const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
const sample = JSON.parse(readFileSync(new URL('../../supabase/sample-cat-paper.json', import.meta.url), 'utf8'))
const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const paperId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const importedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const user = { id: userId, email: 'cat-editor@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
const topics = [...new Map([...sample.stimuli, ...sample.questions].filter((row) => row.topic)
  .map((row) => [`${row.section}:${row.topic}`, { section: row.section, name: row.topic }])).values()]

async function mockAdmin(page, store, admin = true) {
  await page.route('**/*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (path.includes('/auth/v1/user')) return route.fulfill({ json: user })
    if (path.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: userId, display_name: 'CAT Editor' } })
    if (path.includes('/rest/v1/cat_admins')) return route.fulfill({ json: admin ? [{ user_id: userId }] : [] })
    if (path.includes('/rest/v1/cat_topics')) return route.fulfill({ json: topics })
    if (path.includes('/rest/v1/cat_attempts')) return route.fulfill({ json: [] })
    if (path.includes('/rest/v1/cat_papers')) {
      if (method === 'POST') {
        const row = { ...route.request().postDataJSON(), id: paperId, created_at: new Date().toISOString() }
        store.papers.push(row)
        return route.fulfill({ json: { id: paperId } })
      }
      if (method === 'PATCH') {
        Object.assign(store.papers.find((row) => row.id === paperId), route.request().postDataJSON())
        return route.fulfill({ json: [] })
      }
      return route.fulfill({ json: url.searchParams.has('id') ? store.papers.find((row) => row.id === paperId) || null : store.papers })
    }
    if (path.includes('/rest/v1/cat_stimuli') || path.includes('/rest/v1/cat_questions')) {
      const collection = path.includes('cat_stimuli') ? store.stimuli : store.questions
      if (method === 'POST') {
        const row = route.request().postDataJSON()
        const index = collection.findIndex((item) => item.id === row.id)
        if (index < 0) collection.push(row)
        else collection[index] = row
        return route.fulfill({ json: [] })
      }
      if (method === 'DELETE') {
        const index = collection.findIndex((item) => `eq.${item.id}` === url.searchParams.get('id'))
        if (index >= 0) collection.splice(index, 1)
        return route.fulfill({ json: [] })
      }
      return route.fulfill({ json: collection })
    }
    if (path.includes('/rest/v1/rpc/import_cat_paper')) {
      store.importPayload = route.request().postDataJSON().payload
      return route.fulfill({ json: importedId })
    }
    if (path.includes('/storage/v1/object/cat-images/')) {
      store.uploads.push(path)
      return route.fulfill({ json: { Key: path } })
    }
    return route.fulfill({ json: [] })
  })
  await page.addInitScript(({ projectRef, user }) => {
    localStorage.setItem(`sb-${projectRef}-auth-token`, JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }))
  }, { projectRef, user })
}

test('CAT bank stays read-only for nonadmins', async ({ page }) => {
  const store = { papers: [], stimuli: [], questions: [], uploads: [] }
  await mockAdmin(page, store, false)
  await page.goto('/cat/manage')
  await expect(page.getByRole('alert')).toContainText('restricted to bank admins')
  await page.goto('/cat')
  await expect(page.getByRole('link', { name: 'Edit CAT Bank' })).toHaveCount(0)
})

test('a stale editor chunk reloads once and opens the bank', async ({ page }) => {
  const store = { papers: [], stimuli: [], questions: [], uploads: [] }
  let requests = 0
  await page.route('**/src/cat/CatAdmin.jsx*', (route) => {
    requests += 1
    if (requests === 1) return route.fulfill({ status: 200, contentType: 'text/html',
      headers: { 'cache-control': 'no-store' }, body: '<!doctype html><html><body>Old chunk missing</body></html>' })
    return route.continue()
  })
  await mockAdmin(page, store)
  await page.goto('/cat')
  await page.getByRole('link', { name: 'Edit CAT Bank' }).click()
  await expect(page.getByRole('heading', { name: 'CAT Bank Editor' })).toBeVisible({ timeout: 15000 })
  expect(requests).toBeGreaterThanOrEqual(2)
  await expect(page).toHaveURL(/\/cat\/manage$/)
  await expect(page.getByText('Unexpected Application Error!')).toHaveCount(0)
})

test('admin creates and edits a paper, passage, question, and image', async ({ page }) => {
  const store = { papers: [], stimuli: [], questions: [], uploads: [] }
  await mockAdmin(page, store)
  await page.goto('/cat')
  await page.getByRole('link', { name: 'Edit CAT Bank' }).click()
  await page.getByRole('button', { name: 'New Paper' }).click()
  await page.getByRole('textbox', { name: 'Title' }).fill('My CAT Paper')
  await page.getByRole('button', { name: 'Create Paper' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/manage/${paperId}$`))
  await page.getByRole('tab', { name: 'Paper Settings' }).click()
  await page.getByRole('checkbox', { name: 'Reserve for mocks' }).check()
  await page.getByRole('button', { name: 'Save Paper' }).click()
  await expect.poll(() => store.papers[0]?.reserve_for_mocks).toBe(true)
  await page.getByRole('tab', { name: 'Passages & Sets' }).click()
  await page.getByRole('button', { name: 'New Passage / Set' }).click()
  await page.getByRole('textbox', { name: 'Title' }).fill('My passage')
  await page.getByRole('textbox', { name: 'Passage / Set (Markdown + KaTeX)' }).fill('# Sample passage\n\n$2+2=4$')
  await expect(page.getByLabel('Passage / Set (Markdown + KaTeX) preview').getByRole('heading', { name: 'Sample passage' })).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Passage or set saved.')
  await page.getByRole('button', { name: 'Upload Image' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: Buffer.from('image') })
  await expect(page.getByRole('status')).toContainText('Image uploaded.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => store.stimuli[0]?.image_urls?.length).toBe(1)
  expect(store.uploads).toHaveLength(1)
  await page.getByRole('tab', { name: 'Questions' }).click()
  await page.getByRole('button', { name: 'New Question' }).click()
  await page.getByRole('textbox', { name: 'Question (Markdown + KaTeX)' }).fill('**What is 2 + 2?**')
  await expect(page.getByLabel('Question (Markdown + KaTeX) preview').locator('strong')).toContainText('What is 2 + 2?')
  await page.locator('input[type=radio][name=correct-option]').nth(1).check()
  const optionInputs = page.locator('input[type=radio][name=correct-option] + span + input')
  for (const [index, value] of ['2', '4', '6', '8'].entries()) await optionInputs.nth(index).fill(value)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Question saved.')
  expect(store.questions[0].correct_option).toBe(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await expect(page.getByRole('tab', { name: 'Questions' })).toBeVisible()
  if (process.env.CAT_ADMIN_SCREENSHOT) await page.screenshot({ path: process.env.CAT_ADMIN_SCREENSHOT, fullPage: true })
})

test('JSON import shows row errors and only sends a valid paper', async ({ page }) => {
  const store = { papers: [], stimuli: [], questions: [], uploads: [] }
  await mockAdmin(page, store)
  await page.goto('/cat/manage')
  const bad = structuredClone(sample)
  bad.questions[0].options = ['one']
  const file = page.locator('input[type=file]')
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
  await expect(page.getByText('questions[0].options')).toBeVisible()
  expect(store.importPayload).toBeUndefined()
  const badTopic = structuredClone(sample)
  badTopic.questions[0].topic = 'Para jumble'
  await file.setInputFiles({ name: 'bad-topic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(badTopic)) })
  await expect(page.getByText(/Unknown VARC topic "Para jumble"; closest valid topic: "Para-jumble"/)).toBeVisible()
  expect(store.importPayload).toBeUndefined()
  await file.setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sample)) })
  await expect(page.getByText('15 questions')).toBeVisible()
  await page.getByRole('button', { name: 'Import Paper' }).click()
  await expect(page).toHaveURL(new RegExp(`/cat/manage/${importedId}$`))
  expect(store.importPayload.questions).toHaveLength(15)
  expect(store.importPayload.stimuli).toHaveLength(2)
})
