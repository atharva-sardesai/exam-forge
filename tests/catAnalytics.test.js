import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCatAnalytics, evaluateRevisit, mockLogCsv, reviewCandidates } from '../src/cat/analytics.js'

const qa = { id: 'q1', section: 'QA', order_in_section: 1, qtype: 'MCQ', stem_md: 'Question',
  options: ['1', '2', '3', '4'], correct_option: 1, topic: 'Percentages' }
const varc = { id: 'v1', section: 'VARC', order_in_section: 1, qtype: 'TITA', stem_md: 'Word',
  correct_tita: 'yes', topic: 'Para-jumble' }
const first = { id: 'a1', mode: 'full_mock', paper_id: 'p1', finished_at: '2026-12-28T10:00:00Z',
  runtime_state: { questions: [qa, varc], paper: { title: 'First mock' } }, key_lesson: 'Review QA, then retry' }
const second = { ...first, id: 'a2', finished_at: '2026-12-29T10:00:00Z', key_lesson: '' }
const rows = [
  { attempt_id: 'a1', question_id: 'q1', question_snapshot: qa, final_status: 'NOT_ANSWERED',
    answer_given: null, time_spent_ms: 100_000, revisit_solved: true },
  { attempt_id: 'a1', question_id: 'v1', question_snapshot: varc, final_status: 'ANSWERED',
    answer_given: 'yes', time_spent_ms: 70_000 },
  { attempt_id: 'a2', question_id: 'q1', question_snapshot: qa, final_status: 'ANSWERED',
    answer_given: 0, time_spent_ms: 150_000 },
  { attempt_id: 'a2', question_id: 'v1', question_snapshot: varc, final_status: 'NOT_VISITED',
    answer_given: null, time_spent_ms: 0 },
]

test('revisit only includes initially unattempted questions and never changes original marks', () => {
  assert.deepEqual(reviewCandidates(first, rows.slice(0, 2)).map((item) => item.question.id), ['q1'])
  assert.deepEqual(reviewCandidates({ ...first, runtime_state: {} }, rows.slice(0, 2)).map((item) => item.question.id), ['q1'])
  assert.deepEqual(reviewCandidates({ ...first, finished_at: null }, rows.slice(0, 2)), [])
  assert.deepEqual(evaluateRevisit(qa, 1, 119_999), { isCorrect: true, solved: true, elapsedMs: 119_999 })
  assert.deepEqual(evaluateRevisit(qa, 1, 120_000), { isCorrect: true, solved: false, elapsedMs: 120_000 })
  assert.deepEqual(evaluateRevisit(qa, 0, 60_000), { isCorrect: false, solved: false, elapsedMs: 60_000 })
  assert.equal(rows[0].answer_given, null)
})

test('topic metrics use all presented questions and mock history only counts full mocks', () => {
  const drill = { ...second, id: 'drill', mode: 'topic_speed' }
  const analytics = buildCatAnalytics([first, second, drill], rows, [{ id: 'p1', title: 'Starter, "A"', source: 'custom' }])
  assert.equal(analytics.history.length, 2)
  assert.deepEqual(analytics.history.map((item) => item.number), [1, 2])
  assert.equal(analytics.history[0].source, 'First mock')
  assert.equal(analytics.history[0].qaSkippedSolvable, 1)
  assert.equal(analytics.history[0].qaAttempts, 0)
  assert.equal(analytics.history[1].qaAttempts, 1)
  const percent = analytics.topics.find((item) => item.key === 'QA:Percentages')
  assert.equal(percent.questions, 2)
  assert.equal(percent.attemptRatePercent, 50)
  assert.equal(percent.accuracyPercent, 0)
  assert.equal(percent.averageTimeMs, 125_000)
  assert.equal(percent.trend.length, 1)
  assert.equal(analytics.topics[0].key, 'QA:Percentages')
})

test('mock log CSV has exact columns and safely quotes lesson and source', () => {
  const history = buildCatAnalytics([first], rows.slice(0, 2), [{ id: 'p1', title: 'Starter, "A"' }]).history
  history[0].source = 'Starter, "A"'
  const csv = mockLogCsv(history)
  assert.ok(csv.startsWith('Mock #,Date,Source,VARC,DILR,QA,Total,QA attempts,QA skipped but solvable,Key lesson,Accuracy %\r\n'))
  assert.ok(csv.includes('"Starter, ""A"""'))
  assert.ok(csv.includes('"Review QA, then retry"'))
  assert.equal(csv.trim().split('\r\n').length, 2)
  assert.ok(mockLogCsv([{ ...history[0], keyLesson: '=HYPERLINK("bad")' }]).includes("'=HYPERLINK"))
})

test('topic analytics separate PYQ and Generated accuracy and time', () => {
  const pyq = { ...qa, id: 'pyq-q', paper_id: 'pyq' }
  const generated = { ...qa, id: 'generated-q', paper_id: 'generated' }
  const attempt = { id: 'cross', mode: 'tag_drill', paper_id: null, finished_at: '2026-12-28T10:00:00Z',
    runtime_state: { questions: [pyq, generated] } }
  const answers = [
    { attempt_id: 'cross', question_id: 'pyq-q', question_snapshot: pyq, final_status: 'ANSWERED', answer_given: 1, time_spent_ms: 60_000 },
    { attempt_id: 'cross', question_id: 'generated-q', question_snapshot: generated, final_status: 'ANSWERED', answer_given: 0, time_spent_ms: 120_000 },
  ]
  const result = buildCatAnalytics([attempt], answers, [{ id: 'pyq', source: 'PYQ' }, { id: 'generated', source: 'custom' }])
  const topic = result.topics.find((item) => item.key === 'QA:Percentages')
  assert.equal(topic.bySource.PYQ.accuracyPercent, 100)
  assert.equal(topic.bySource.PYQ.averageTimeMs, 60_000)
  assert.equal(topic.bySource.Generated.accuracyPercent, 0)
  assert.equal(topic.bySource.Generated.averageTimeMs, 120_000)
  assert.equal(result.history.length, 0)
})
