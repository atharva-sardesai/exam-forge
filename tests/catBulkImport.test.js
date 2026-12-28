import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { attachCatFigure, mergeCatParts, planCatFigures, remainingCatMarkers } from '../src/cat/bulkImport.js'
import { validateCatImport } from '../src/cat/import.js'
import { normalizeTitaAnswer, scoreCatResponse } from '../src/cat/scoring.js'

const sample = JSON.parse(readFileSync(new URL('../supabase/sample-cat-paper.json', import.meta.url), 'utf8'))

test('a correctly named figure attaches to its entire DILR set', () => {
  const pastPaper = structuredClone(sample)
  pastPaper.stimuli[1].body_md += '\n\n[FIGURE NEEDED: chart]\n\n| A | B |\n|---|---|\n| 1 | 2 |'
  const { value, errors } = validateCatImport(pastPaper)
  assert.deepEqual(errors, [])
  const { attachments, unmatched } = planCatFigures(value, ['DILR-Q1-5.png', 'QA-Q1.jpg', 'bad-name.png'])
  assert.equal(attachments.length, 2)
  assert.equal(attachments[0].targetType, 'stimulus')
  assert.equal(attachments[1].targetType, 'question')
  assert.deepEqual(unmatched.map((item) => item.file), ['bad-name.png'])
  const stimulus = value.stimuli.find((item) => item.id === attachments[0].targetId)
  const afterMarker = stimulus.body_md.split(']').slice(1).join(']').trim()
  assert.ok(stimulus.body_md.includes('[FIGURE NEEDED'))
  attachCatFigure(value, attachments[0], 'https://example.test/figure.png')
  assert.ok(!stimulus.body_md.includes('[FIGURE NEEDED'))
  assert.ok(stimulus.body_md.includes(afterMarker))
  assert.deepEqual(stimulus.image_urls, ['https://example.test/figure.png'])
  assert.ok(!remainingCatMarkers(value).some((item) => item.location.includes('DILR Q1')))
})

test('Part 2 renumbers sections independently and namespaces reused stimulus refs', () => {
  const base = { version: 1, paper: { title: 'Paper', source: 'PYQ' },
    stimuli: [{ ref: 'set', section: 'DILR' }],
    questions: [{ section: 'DILR', order_in_section: 1, stimulus_ref: 'set' },
      { section: 'QA', order_in_section: 1 }] }
  const second = structuredClone(base)
  second.paper.title = 'Paper (Part 2)'
  const merged = mergeCatParts([{ file: 'base.json', data: base }, { file: 'part2.json', data: second }])
  assert.equal(merged.paper.title, 'Paper')
  assert.deepEqual(merged.questions.map((item) => item.order_in_section), [1, 1, 2, 2])
  assert.deepEqual(merged.stimuli.map((item) => item.ref), ['set', 'part2:set'])
  assert.equal(merged.questions[2].stimulus_ref, 'part2:set')
  assert.throws(() => mergeCatParts([{ file: 'part2.json', data: second }]), /Part 1 is missing/)
})

test('unknown topics show their value and closest allowed topic', () => {
  const bad = structuredClone(sample)
  const firstQa = bad.questions.findIndex((item) => item.section === 'QA')
  bad.questions[firstQa].topic = 'Percentagess'
  const result = validateCatImport(bad)
  assert.equal(result.value, null)
  assert.match(result.errors.find((item) => item.path === `questions[${firstQa}].topic`).message, /Percentagess.*Percentages/)
  const { errors } = validateCatImport(sample)
  assert.deepEqual(errors, [])
})

test('numeric TITA thousands alternatives and zero-based MCQs validate and score', () => {
  const qa = structuredClone(sample)
  qa.questions = qa.questions.filter((item) => item.section === 'QA')
  qa.stimuli = []
  const numeric = qa.questions.find((item) => item.qtype === 'TITA')
  numeric.correct_tita = '1500'
  numeric.tita_alternatives = ['1,500']
  const { value, errors } = validateCatImport(qa)
  assert.deepEqual(errors, [])
  assert.equal(value.questions.length, 5)
  assert.equal(normalizeTitaAnswer('1,500', 'QA'), '1500')
  assert.equal(normalizeTitaAnswer('15,00', 'QA'), null)
  const tita = value.questions.find((item) => item.qtype === 'TITA')
  assert.deepEqual(scoreCatResponse(tita, { final_status: 'ANSWERED', answer_given: '1500' }),
    { attempted: true, isCorrect: true, marks: 3 })
  const mcq = value.questions.find((item) => item.qtype === 'MCQ')
  assert.equal(scoreCatResponse(mcq, { final_status: 'ANSWERED', answer_given: mcq.correct_option }).marks, 3)
})
