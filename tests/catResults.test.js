import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCatResult, buildSlowLog, formatElapsedMs, timeBand } from '../src/cat/results.js'

const questions = [
  { id: 'v1', section: 'VARC', order_in_section: 1, qtype: 'MCQ', stem_md: 'Reading', options: ['A', 'B', 'C', 'D'], correct_option: 1, topic: 'RC' },
  { id: 'd1', section: 'DILR', order_in_section: 1, qtype: 'MCQ', stem_md: 'Set', options: ['A', 'B', 'C', 'D'], correct_option: 0, stimulus_id: 'set-1', solution_md: 'Read the set table.' },
  { id: 'q1', section: 'QA', order_in_section: 1, qtype: 'TITA', stem_md: 'Compute', correct_tita: '12.5', topic: 'Averages', solution_md: 'Divide 25 by 2.' },
]
const attempt = { id: 'a1', finished_at: '2026-12-28T12:00:00.000Z', runtime_state: { paper: { title: 'Mock 1' }, questions, stimuli: [{ id: 'set-1', title: 'Set table', body_md: 'Read the rows.' }] } }
const rows = [
  { attempt_id: 'a1', question_id: 'v1', question_snapshot: questions[0], final_status: 'ANSWERED', answer_given: 1, is_correct: true, time_spent_ms: 89_999, visit_count: 2 },
  { attempt_id: 'a1', question_id: 'd1', question_snapshot: questions[1], final_status: 'ANSWERED_MARKED_FOR_REVIEW', answer_given: 2, is_correct: false, time_spent_ms: 95_000, visit_count: 1 },
  { attempt_id: 'a1', question_id: 'q1', question_snapshot: questions[2], final_status: 'ANSWERED', answer_given: '12.50', is_correct: true, time_spent_ms: 180_001, visit_count: 3 },
]

test('time bands follow exact green, amber, orange, and red boundaries', () => {
  assert.equal(timeBand(89_999), 'green')
  assert.equal(timeBand(90_000), 'amber')
  assert.equal(timeBand(119_999), 'amber')
  assert.equal(timeBand(120_000), 'orange')
  assert.equal(timeBand(180_000), 'orange')
  assert.equal(timeBand(180_001), 'red')
  assert.equal(formatElapsedMs(125_999), '02:05')
})

test('scorecard derives score, accuracy, time, visits, and ordered question rows', () => {
  const result = buildCatResult(attempt, rows)
  assert.equal(result.score.total.netMarks, 5)
  assert.equal(result.score.total.attempted, 3)
  assert.equal(result.score.total.correct, 2)
  assert.equal(result.score.total.wrong, 1)
  assert.ok(Math.abs(result.score.total.accuracyPercent - 200 / 3) < 0.001)
  assert.equal(result.score.total.timeUsedMs, 365_000)
  assert.deepEqual(result.items.map((item) => item.id), ['v1', 'd1', 'q1'])
  assert.deepEqual(result.items.map((item) => item.visitCount), [2, 1, 3])
  assert.deepEqual(result.items.map((item) => item.band), ['green', 'amber', 'red'])
  assert.deepEqual(result.items.map((item) => item.correctAnswer), [1, 0, '12.5'])
  assert.equal(result.items[0].solutionMd, '')
  assert.equal(result.items[1].solutionMd, 'Read the set table.')
  assert.equal(result.items[1].stimulus.title, 'Set table')
  assert.equal(result.items[2].solutionMd, 'Divide 25 by 2.')
})

test('slow log includes over-two-minute questions and wrong time sinks only', () => {
  const items = buildSlowLog([attempt, { ...attempt, id: 'unfinished', finished_at: null }], [
    ...rows,
    { ...rows[0], question_id: 'fast-wrong', is_correct: false, time_spent_ms: 90_000 },
    { ...rows[0], question_id: 'long-correct', time_spent_ms: 120_000 },
    { ...rows[2], attempt_id: 'unfinished', question_id: 'unfinished-long' },
  ])
  assert.deepEqual(items.map((item) => item.questionId), ['q1', 'd1'])
  assert.equal(items[0].reason, 'Over 2:00')
  assert.equal(items[1].reason, 'Wrong after 1:30')
  assert.equal(items[1].topic, 'Uncategorized')
})
