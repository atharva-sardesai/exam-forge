import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDrillPool, drillOptions, QA_AREAS, selectTagDrill, topicArea } from '../src/cat/drills.js'
import { createCatAttemptSettings } from '../src/cat/settings.js'
import { createCatSession } from '../src/cat/session.js'

const papers = [
  { id: 'pyq', source: 'PYQ', reserve_for_mocks: false },
  { id: 'generated', source: 'custom', reserve_for_mocks: false },
  { id: 'reserved', source: 'PYQ', reserve_for_mocks: true },
]
const stimuli = [
  { id: 'rc', paper_id: 'pyq', section: 'VARC', kind: 'RC_PASSAGE' },
  { id: 'set', paper_id: 'generated', section: 'DILR', kind: 'DILR_SET' },
]
const question = (id, paper_id, section, topic, order_in_section, stimulus_id = null) => ({
  id, paper_id, section, topic, order_in_section, stimulus_id, qtype: 'MCQ',
  stem_md: id, options: ['A', 'B', 'C', 'D'], correct_option: 0,
})
const questions = [
  question('q-unseen', 'pyq', 'QA', 'Percentages', 1),
  { ...question('q-correct', 'generated', 'QA', 'Percentages', 1), subtopic: 'Increase' },
  question('q-wrong', 'generated', 'QA', 'Percentages', 2),
  question('q-reserved', 'reserved', 'QA', 'Percentages', 1),
  question('rc1', 'pyq', 'VARC', 'RC', 1, 'rc'),
  question('rc2', 'pyq', 'VARC', 'RC', 2, 'rc'),
  question('d1', 'generated', 'DILR', 'Tables-Charts', 1, 'set'),
  question('d2', 'generated', 'DILR', 'Tables-Charts', 2, 'set'),
]
const responses = [
  { question_id: 'q-correct', is_correct: true },
  { question_id: 'q-wrong', is_correct: false },
]

test('QA area mapping is complete; DILR and VARC use their topic as area', () => {
  assert.equal(Object.values(QA_AREAS).flat().length, 21)
  assert.equal(topicArea('QA', 'Percentages'), 'Arithmetic')
  assert.equal(topicArea('QA', 'Geometry'), 'Geometry')
  assert.equal(topicArea('QA', 'P&C'), 'Modern Maths')
  assert.equal(topicArea('DILR', 'Tables-Charts'), 'Tables-Charts')
  assert.equal(topicArea('VARC', 'RC'), 'RC')
})

test('cross-paper drill excludes reserved papers, filters source and subtopic, and prefers unseen', () => {
  const pool = buildDrillPool(papers, questions, stimuli, responses)
  assert.ok(!pool.questions.some((item) => item.id === 'q-reserved'))
  assert.deepEqual(drillOptions(pool, 'QA').areas, ['Arithmetic'])
  const base = { section: 'QA', area: 'Arithmetic', topics: ['Percentages'], subtopics: [], source: 'Both', count: 2 }
  const chosen = selectTagDrill(pool, base)
  assert.equal(chosen.availableCount, 2)
  assert.deepEqual(chosen.questions.map((item) => item.id), ['q-unseen', 'q-correct'])
  assert.equal(chosen.questions[0].source, 'PYQ')
  assert.deepEqual(selectTagDrill(pool, { ...base, includeWrong: true, count: 3 }).questions.map((item) => item.id),
    ['q-unseen', 'q-correct', 'q-wrong'])
  assert.deepEqual(selectTagDrill(pool, { ...base, source: 'PYQ only', count: 2 }).questions.map((item) => item.id), ['q-unseen'])
  assert.deepEqual(selectTagDrill(pool, { ...base, source: 'Generated only', subtopics: ['Increase'], count: 2 }).questions.map((item) => item.id), ['q-correct'])
  assert.throws(() => selectTagDrill(pool, { ...base, count: 0 }), /1 to 100/)
})

test('RC and DILR selections keep entire passages and sets even at a smaller target', () => {
  const pool = buildDrillPool(papers, questions, stimuli)
  const rc = selectTagDrill(pool, { section: 'VARC', area: 'RC', topics: ['RC'], count: 1 })
  assert.deepEqual(rc.questions.map((item) => item.id), ['rc1', 'rc2'])
  assert.deepEqual(rc.stimuli.map((item) => item.id), ['rc'])
  const dilr = selectTagDrill(pool, { section: 'DILR', topics: ['Tables-Charts'], count: 1 })
  assert.deepEqual(dilr.questions.map((item) => item.id), ['d1', 'd2'])
  const session = createCatSession({ id: null, title: 'DILR Tag Drill' }, dilr.questions, dilr.stimuli,
    createCatAttemptSettings('tag_drill', { mode: 'tag_drill', sectionOrder: ['DILR'], untimed: true, allowEarlySectionSubmit: true }), 1000)
  assert.equal(session.sectionDeadlineAt, null)
  assert.equal(session.questions.length, 2)
})

test('cross-paper set order is contiguous in the attempt snapshot', () => {
  const many = [
    ...questions,
    question('d3', 'pyq', 'DILR', 'Tables-Charts', 1, 'set2'),
    question('d4', 'pyq', 'DILR', 'Tables-Charts', 2, 'set2'),
  ]
  const pool = buildDrillPool(papers, many, [...stimuli, { id: 'set2', paper_id: 'pyq', section: 'DILR', kind: 'DILR_SET' }])
  const selected = selectTagDrill(pool, { section: 'DILR', count: 4 })
  assert.deepEqual(selected.questions.map((item) => item.stimulus_id), ['set', 'set', 'set2', 'set2'])
  assert.deepEqual(selected.questions.map((item) => item.order_in_section), [1, 2, 3, 4])
  const session = createCatSession({ id: null, title: 'DILR Tag Drill' }, selected.questions, selected.stimuli,
    createCatAttemptSettings('tag_drill', { mode: 'tag_drill', sectionOrder: ['DILR'], untimed: true, allowEarlySectionSubmit: true }), 1000)
  assert.deepEqual(session.questions.map((item) => item.stimulus_id), ['set', 'set', 'set2', 'set2'])
})
