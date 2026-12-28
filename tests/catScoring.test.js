import assert from 'node:assert/strict'
import test from 'node:test'
import { CAT_STATUS, normalizeTitaAnswer, scoreCatAttempt, scoreCatResponse, scoreCatSection } from '../src/cat/scoring.js'

const mcq = { id: 'm1', section: 'QA', qtype: 'MCQ', options: ['A', 'B', 'C', 'D'], correct_option: 2 }
const qaTita = { id: 't1', section: 'QA', qtype: 'TITA', correct_tita: '12.50', tita_alternatives: ['25/2'] }
const varcTita = { id: 'v1', section: 'VARC', qtype: 'TITA', correct_tita: '2413', tita_alternatives: [] }

test('MCQ scores +3 correct, -1 wrong, and zero when not attempted', () => {
  assert.deepEqual(scoreCatResponse(mcq, { final_status: CAT_STATUS.ANSWERED, answer_given: 2 }), { attempted: true, isCorrect: true, marks: 3 })
  assert.deepEqual(scoreCatResponse(mcq, { final_status: CAT_STATUS.ANSWERED, answer_given: 0 }), { attempted: true, isCorrect: false, marks: -1 })
  assert.deepEqual(scoreCatResponse(mcq), { attempted: false, isCorrect: null, marks: 0 })
})

test('a selected but unsaved option never counts', () => {
  assert.deepEqual(scoreCatResponse(mcq, { final_status: CAT_STATUS.NOT_ANSWERED, answer_given: 2 }), { attempted: false, isCorrect: null, marks: 0 })
  assert.deepEqual(scoreCatResponse(mcq, { final_status: CAT_STATUS.MARKED_FOR_REVIEW, answer_given: 2 }), { attempted: false, isCorrect: null, marks: 0 })
})

test('answered and marked for review still receives marks', () => {
  assert.deepEqual(scoreCatResponse(mcq, { final_status: CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW, answer_given: 2 }), { attempted: true, isCorrect: true, marks: 3 })
})

test('numeric TITA ignores whitespace and trailing decimal zeros without rounding', () => {
  assert.equal(normalizeTitaAnswer(' 12.50 ', 'QA'), '12.5')
  assert.equal(normalizeTitaAnswer(' 0012.5000 ', 'QA'), '12.5')
  assert.equal(normalizeTitaAnswer('-.50', 'QA'), '-0.5')
  assert.equal(normalizeTitaAnswer('-0.00', 'QA'), '0')
  assert.equal(normalizeTitaAnswer('1.000000000000001', 'QA'), '1.000000000000001')
  assert.equal(normalizeTitaAnswer('25/2', 'QA'), null)
  assert.deepEqual(scoreCatResponse(qaTita, { final_status: CAT_STATUS.ANSWERED, answer_given: ' 12.5 ' }), { attempted: true, isCorrect: true, marks: 3 })
})

test('TITA alternatives are accepted and wrong TITA has no penalty', () => {
  const question = { ...qaTita, tita_alternatives: ['13.00'] }
  assert.deepEqual(scoreCatResponse(question, { final_status: CAT_STATUS.ANSWERED, answer_given: '13' }), { attempted: true, isCorrect: true, marks: 3 })
  assert.deepEqual(scoreCatResponse(question, { final_status: CAT_STATUS.ANSWERED, answer_given: '14' }), { attempted: true, isCorrect: false, marks: 0 })
})

test('VARC TITA uses exact text after trimming', () => {
  assert.equal(normalizeTitaAnswer(' 2413 ', 'VARC'), '2413')
  assert.equal(normalizeTitaAnswer('24 13', 'VARC'), '24 13')
  assert.deepEqual(scoreCatResponse(varcTita, { final_status: CAT_STATUS.ANSWERED, answer_given: ' 2413 ' }), { attempted: true, isCorrect: true, marks: 3 })
  assert.deepEqual(scoreCatResponse(varcTita, { final_status: CAT_STATUS.ANSWERED, answer_given: '24 13' }), { attempted: true, isCorrect: false, marks: 0 })
})

test('section and overall counts derive from loaded questions', () => {
  const questions = [mcq, qaTita, varcTita]
  const responses = {
    m1: { final_status: CAT_STATUS.ANSWERED, answer_given: 0, time_spent_ms: 95_000 },
    t1: { final_status: CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW, answer_given: '12.5', time_spent_ms: 45_000 },
  }
  const qa = scoreCatSection(questions.filter((question) => question.section === 'QA'), responses)
  assert.equal(qa.netMarks, 2)
  assert.equal(qa.attempted, 2)
  assert.equal(qa.timeUsedMs, 140_000)
  const attempt = scoreCatAttempt(questions, responses)
  assert.equal(attempt.sections.VARC.unattempted, 1)
  assert.equal(attempt.sections.DILR.questions, 0)
  assert.equal(attempt.total.questions, 3)
  assert.equal(attempt.total.maxMarks, 9)
  assert.equal(attempt.total.netMarks, 2)
})

test('a malformed saved answer is unattempted rather than mis-scored', () => {
  const result = scoreCatResponse(mcq, { final_status: CAT_STATUS.ANSWERED, answer_given: 'C' })
  assert.equal(result.marks, 0)
  assert.equal(result.attempted, false)
  assert.match(result.error, /invalid/)
})

test('malformed question records do not crash the attempt summary', () => {
  const summary = scoreCatAttempt([null, { id: 'bad', section: 'QA', qtype: 'MCQ', options: null }], {})
  assert.equal(summary.total.questions, 2)
  assert.equal(summary.total.netMarks, 0)
  assert.equal(summary.total.errors.length, 2)
})
