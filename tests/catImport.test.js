import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validateCatImport } from '../src/cat/import.js'

const sample = JSON.parse(readFileSync(new URL('../supabase/sample-cat-paper.json', import.meta.url), 'utf8'))
const topicRows = [...new Map([
  ...sample.stimuli, ...sample.questions,
].filter((row) => row.topic).map((row) => [`${row.section}:${row.topic}`, { section: row.section, name: row.topic }])).values()]
const clone = () => structuredClone(sample)

test('original dummy paper imports as five questions per section with mapped stimulus IDs', () => {
  const { value, errors } = validateCatImport(sample, topicRows)
  assert.deepEqual(errors, [])
  assert.equal(value.stimuli.length, 2)
  assert.equal(value.questions.length, 15)
  for (const section of ['VARC', 'DILR', 'QA']) {
    assert.equal(value.questions.filter((question) => question.section === section).length, 5)
  }
  assert.ok(value.questions.filter((question) => question.section === 'DILR').every((question) => question.stimulus_id === value.stimuli[1].id))
  assert.equal(value.questions.find((question) => question.qtype === 'TITA').options, undefined)
})

test('import reports multiple row paths and refuses partial payloads', () => {
  const bad = clone()
  bad.stimuli[0].ref = 'duplicate'
  bad.stimuli[1].ref = 'duplicate'
  bad.questions[0].stimulus_ref = 'missing'
  bad.questions[1].order_in_section = 1
  bad.questions[2].options = ['one', 'two']
  bad.questions[3].correct_tita = '  '
  bad.questions[4].topic = 'Not a VARC topic'
  const { value, errors } = validateCatImport(bad, topicRows)
  assert.equal(value, null)
  for (const path of ['stimuli[1].ref', 'questions[0].stimulus_ref',
    'questions[1].order_in_section', 'questions[2].options',
    'questions[3].correct_tita', 'questions[4].topic']) {
    assert.ok(errors.some((error) => error.path === path), `Missing error for ${path}`)
  }
})

test('import rejects wrong answer shapes and invalid URLs before any write', () => {
  const bad = clone()
  bad.paper.section_time_seconds = -1
  bad.questions[0].correct_option = 4
  bad.questions[3].correct_tita = 2413
  bad.questions[5].image_urls = ['javascript:alert(1)']
  const { value, errors } = validateCatImport(bad, topicRows)
  assert.equal(value, null)
  assert.ok(errors.some((error) => error.path === 'paper.section_time_seconds'))
  assert.ok(errors.some((error) => error.path === 'questions[0].correct_option'))
  assert.ok(errors.some((error) => error.path === 'questions[3].correct_tita'))
  assert.ok(errors.some((error) => error.path === 'questions[5].image_urls[0]'))
})
