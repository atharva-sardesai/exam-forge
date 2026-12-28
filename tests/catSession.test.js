import assert from 'node:assert/strict'
import test from 'node:test'
import { CAT_STATUS } from '../src/cat/scoring.js'
import { createCatAttemptSettings } from '../src/cat/settings.js'
import {
  catSessionReducer, createCatSession, overallElapsedMs, paletteCounts,
  prepareCatQuestions, questionElapsedMs, responseFor, sectionRemainingSeconds,
} from '../src/cat/session.js'

const paper = { id: 'paper-1', title: 'Practice CAT', section_time_seconds: 2 }
const questions = [
  { id: 'v1', section: 'VARC', order_in_section: 1, qtype: 'MCQ', stem_md: 'Reading question', options: ['A', 'B', 'C', 'D'], correct_option: 1 },
  { id: 'v2', section: 'VARC', order_in_section: 2, qtype: 'TITA', stem_md: 'Order the sentences', correct_tita: '2413' },
  { id: 'd1', section: 'DILR', order_in_section: 1, qtype: 'MCQ', stem_md: 'Set question', options: ['A', 'B', 'C', 'D'], correct_option: 0, stimulus_id: 'set-1' },
  { id: 'q1', section: 'QA', order_in_section: 1, qtype: 'TITA', stem_md: 'Compute x', correct_tita: '12.5' },
]
const stimuli = [{ id: 'set-1', section: 'DILR', body_md: 'Set data' }]
const settings = createCatAttemptSettings('full_mock', { sectionTimeSeconds: 2 })
const start = () => createCatSession(paper, questions, stimuli, settings, 1000)

test('invalid questions are skipped without losing valid sections', () => {
  const prepared = prepareCatQuestions([...questions, { id: 'bad', section: 'QA', qtype: 'MCQ', stem_md: 'Bad', options: [] }], stimuli)
  assert.equal(prepared.questions.length, 4)
  assert.equal(prepared.errors[0].id, 'bad')
  assert.throws(() => createCatSession(paper, questions.filter((question) => question.section !== 'QA'), stimuli, settings, 1000), /QA/)
})

test('full mocks and sectionals inherit each paper\'s section duration', () => {
  for (const seconds of [3600, 2400]) {
    const timedPaper = { ...paper, section_time_seconds: seconds }
    const mock = createCatSession(timedPaper, questions, stimuli, createCatAttemptSettings('full_mock'), 1000)
    assert.equal(mock.settings.sectionTimeSeconds, seconds)
    assert.equal(mock.sectionDeadlineAt, new Date(1000 + seconds * 1000).toISOString())
    assert.deepEqual(mock.sectionOrder, ['VARC', 'DILR', 'QA'])

    const sectional = createCatSession(timedPaper, questions.filter((question) => question.section === 'QA'), [],
      createCatAttemptSettings('sectional', { mode: 'sectional', sectionOrder: ['QA'] }), 1000)
    assert.equal(sectional.settings.sectionTimeSeconds, seconds)
    assert.equal(sectional.sectionDeadlineAt, new Date(1000 + seconds * 1000).toISOString())
    assert.deepEqual(sectional.sectionOrder, ['QA'])
  }
})

test('palette navigation drops a draft and preserves cumulative visit time', () => {
  let state = start()
  assert.equal(responseFor(state, 'v1').final_status, CAT_STATUS.NOT_ANSWERED)
  state = catSessionReducer(state, { type: 'DRAFT', value: 1, now: 1100 })
  state = catSessionReducer(state, { type: 'GO', questionId: 'v2', now: 1500 })
  assert.equal(responseFor(state, 'v1').answer_given, null)
  assert.equal(responseFor(state, 'v1').time_spent_ms, 500)
  state = catSessionReducer(state, { type: 'GO', questionId: 'v1', now: 1800 })
  assert.equal(responseFor(state, 'v1').visit_count, 2)
  assert.equal(state.draftAnswer, null)
  assert.equal(questionElapsedMs(state, 2000), 700)
  state = catSessionReducer(state, { type: 'DRAFT', value: 1, now: 2000 })
  state = catSessionReducer(state, { type: 'SAVE_NEXT', now: 2100 })
  assert.equal(responseFor(state, 'v1').final_status, CAT_STATUS.ANSWERED)
  assert.equal(responseFor(state, 'v1').time_spent_ms, 800)
  assert.equal(state.currentQuestionId, 'v2')
})

test('marking with a saved answer counts; clearing removes it', () => {
  let state = start()
  state = catSessionReducer(state, { type: 'DRAFT', value: 1, now: 1100 })
  state = catSessionReducer(state, { type: 'MARK_NEXT', now: 1500 })
  assert.equal(responseFor(state, 'v1').final_status, CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW)
  assert.equal(paletteCounts(state).ANSWERED_MARKED_FOR_REVIEW, 1)
  state = catSessionReducer(state, { type: 'GO', questionId: 'v1', now: 1600 })
  state = catSessionReducer(state, { type: 'CLEAR', now: 1700 })
  assert.equal(responseFor(state, 'v1').answer_given, null)
  assert.equal(responseFor(state, 'v1').final_status, CAT_STATUS.MARKED_FOR_REVIEW)
})

test('section expiry advances in fixed order and locks earlier questions', () => {
  let state = catSessionReducer(start(), { type: 'EXPIRE', now: 3100 })
  assert.equal(state.currentSectionIndex, 1)
  assert.equal(state.sectionDeadlineAt, new Date(5000).toISOString())
  assert.equal(state.pendingSummaries[0].section, 'VARC')
  assert.equal(responseFor(state, 'v1').time_spent_ms, 2000)
  state = catSessionReducer(state, { type: 'GO', questionId: 'v2', now: 3200 })
  assert.equal(state.currentQuestionId, null)
  state = catSessionReducer(state, { type: 'DISMISS_SUMMARY', now: 3200 })
  assert.equal(state.currentQuestionId, 'd1')
  state = catSessionReducer(state, { type: 'GO', questionId: 'v1', now: 3300 })
  assert.equal(state.currentQuestionId, 'd1')
})

test('backgrounding past all deadlines completes the mock without extending time', () => {
  let state = catSessionReducer(start(), { type: 'EXPIRE', now: 10_000 })
  assert.equal(state.status, 'completed')
  assert.deepEqual(state.pendingSummaries.map((summary) => summary.section), ['VARC', 'DILR', 'QA'])
  assert.equal(overallElapsedMs(state, 10_000), 6000)
  assert.equal(sectionRemainingSeconds(state, 10_000), 0)
  assert.equal(responseFor(state, 'v1').time_spent_ms, 2000)
  for (let index = 0; index < 3; index += 1) state = catSessionReducer(state, { type: 'DISMISS_SUMMARY', now: 10_000 })
  assert.equal(state.pendingSummaries.length, 0)
  assert.equal(state.status, 'completed')
})

test('practice timer visibility does not change background time tracking', () => {
  const state = start()
  assert.equal(state.settings.practiceTimers, false)
  assert.equal(questionElapsedMs(state, 2500), 1500)
  assert.equal(overallElapsedMs(state, 2500), 1500)
})

test('leaving pauses question time without pausing the section deadline', () => {
  let state = catSessionReducer(start(), { type: 'DRAFT', value: 1, now: 1100 })
  state = catSessionReducer(state, { type: 'LEAVE', now: 1500 })
  assert.equal(state.activeSince, null)
  assert.equal(state.draftAnswer, 1)
  assert.equal(responseFor(state, 'v1').time_spent_ms, 500)
  assert.equal(questionElapsedMs(state, 2500), 500)
  assert.equal(state.sectionDeadlineAt, new Date(3000).toISOString())
  state = catSessionReducer(state, { type: 'RESUME', now: 2000 })
  assert.equal(responseFor(state, 'v1').visit_count, 2)
  assert.equal(questionElapsedMs(state, 2500), 1000)
  state = catSessionReducer(state, { type: 'LEAVE', now: 2600 })
  assert.equal(responseFor(state, 'v1').time_spent_ms, 1100)
  state = catSessionReducer(state, { type: 'RESUME', now: 3200 })
  assert.equal(state.currentSectionIndex, 1)
  assert.equal(state.pendingSummaries[0].section, 'VARC')
  assert.equal(state.activeSince, null)
})
