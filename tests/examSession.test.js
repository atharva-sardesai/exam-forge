import assert from 'node:assert/strict'
import test from 'node:test'
import { createExamSession, remainingSeconds } from '../src/lib/examSession.js'

const exam = { id: 'exam-1', name: 'Practice', questions: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }
const config = { totalQuestions: 2, timeLimit: 30, passingScore: 70, shuffle: true }

test('a new session stores stable questions and a real deadline', () => {
  const session = createExamSession(exam, config, 1_000, () => 0)
  assert.deepEqual(session.questions.map((question) => question.id), ['b', 'c'])
  assert.deepEqual(session.answers, {})
  assert.deepEqual(session.flagged, [])
  assert.equal(remainingSeconds(session.endsAt, 1_000), 1_800)
  assert.equal(remainingSeconds(session.endsAt, 11_000), 1_790)
})

test('an expired session cannot regain time after refresh', () => {
  const session = createExamSession(exam, config, 1_000)
  assert.equal(remainingSeconds(session.endsAt, 1_801_000), 0)
  assert.equal(remainingSeconds('invalid', 1_000), 0)
})

test('question order is unchanged when shuffle is disabled', () => {
  const session = createExamSession(exam, { ...config, shuffle: false }, 1_000)
  assert.deepEqual(session.questions.map((question) => question.id), ['a', 'b'])
})
