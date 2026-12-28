import assert from 'node:assert/strict'
import test from 'node:test'
import { practiceChoices, selectPracticeQuestions, setTargetBand } from '../src/cat/practice.js'
import { createCatAttemptSettings } from '../src/cat/settings.js'
import { catSessionReducer, createCatSession, questionElapsedMs, responseFor, sectionRemainingSeconds, stimulusElapsedMs } from '../src/cat/session.js'

const paper = { id: 'paper', title: 'CAT practice', section_time_seconds: 2400 }
const stimuli = [
  { id: 'rc1', section: 'VARC', kind: 'RC_PASSAGE', title: 'Passage' },
  { id: 'va1', section: 'VARC', kind: 'VA_PASSAGE', title: 'VA text' },
  { id: 'set1', section: 'DILR', kind: 'DILR_SET', title: 'Set one' },
  { id: 'set2', section: 'DILR', kind: 'DILR_SET', title: 'Set two' },
]
const questions = [
  { id: 'v1', section: 'VARC', order_in_section: 1, qtype: 'MCQ', stem_md: 'RC', options: ['A', 'B', 'C', 'D'], correct_option: 0, topic: 'RC', stimulus_id: 'rc1' },
  { id: 'v2', section: 'VARC', order_in_section: 2, qtype: 'TITA', stem_md: 'VA', correct_tita: '2413', topic: 'Para-jumble', stimulus_id: 'va1' },
  { id: 'd1', section: 'DILR', order_in_section: 1, qtype: 'MCQ', stem_md: 'Set one', options: ['A', 'B', 'C', 'D'], correct_option: 1, stimulus_id: 'set1' },
  { id: 'd2', section: 'DILR', order_in_section: 2, qtype: 'MCQ', stem_md: 'Set two', options: ['A', 'B', 'C', 'D'], correct_option: 2, stimulus_id: 'set2' },
  { id: 'q1', section: 'QA', order_in_section: 1, qtype: 'MCQ', stem_md: 'Percent', options: ['A', 'B', 'C', 'D'], correct_option: 0, topic: 'Percentages' },
  { id: 'q2', section: 'QA', order_in_section: 2, qtype: 'TITA', stem_md: 'Percent 2', correct_tita: '12.5', topic: 'Percentages' },
]

test('sectional selects one section; VA excludes RC; group drills require 1-4 sets', () => {
  const choices = practiceChoices(questions, stimuli)
  assert.deepEqual(choices.topics('VARC'), ['Para-jumble'])
  assert.deepEqual(choices.topics('QA'), ['Percentages'])
  assert.equal(choices.dilrSets.length, 2)
  assert.equal(choices.rcPassages.length, 1)
  assert.deepEqual(selectPracticeQuestions(questions, stimuli, { mode: 'sectional', section: 'VARC' }).questions.map((q) => q.id), ['v1', 'v2'])
  assert.deepEqual(selectPracticeQuestions(questions, stimuli, { mode: 'topic_speed', section: 'VARC', topics: ['Para-jumble'], count: 1 }).questions.map((q) => q.id), ['v2'])
  assert.deepEqual(selectPracticeQuestions(questions, stimuli, { mode: 'dilr_set', stimulusIds: ['set2'] }).questions.map((q) => q.id), ['d2'])
  assert.deepEqual(selectPracticeQuestions(questions, stimuli, { mode: 'rc', stimulusIds: ['rc1'] }).questions.map((q) => q.id), ['v1'])
  assert.throws(() => selectPracticeQuestions(questions, stimuli, { mode: 'topic_speed', section: 'QA', topics: ['Percentages'], count: 3 }), /Only 2/)
  assert.throws(() => selectPracticeQuestions(questions, stimuli, { mode: 'dilr_set', stimulusIds: [] }), /1 to 4/)
})

test('sectional auto-ends at its own deadline and early finish is opt-in', () => {
  const selection = selectPracticeQuestions(questions, stimuli, { mode: 'sectional', section: 'VARC' })
  const settings = createCatAttemptSettings('sectional', { mode: 'sectional', sectionOrder: selection.sectionOrder, sectionTimeSeconds: 2 })
  let state = createCatSession(paper, selection.questions, selection.stimuli, settings, 1000)
  assert.equal(catSessionReducer(state, { type: 'FINISH', now: 1500 }).status, 'active')
  state = catSessionReducer(state, { type: 'EXPIRE', now: 3100 })
  assert.equal(state.status, 'completed')
  assert.deepEqual(state.pendingSummaries.map((summary) => summary.section), ['VARC'])
  assert.equal(responseFor(state, 'v1').time_spent_ms, 2000)
  const early = createCatSession(paper, selection.questions, selection.stimuli,
    createCatAttemptSettings('sectional', { mode: 'sectional', sectionOrder: selection.sectionOrder, sectionTimeSeconds: 2, allowEarlySectionSubmit: true }), 1000)
  assert.equal(catSessionReducer(early, { type: 'FINISH', now: 1500 }).finishedAt, new Date(1500).toISOString())
})

test('hard cap saves the draft and advances on timestamps, including in background', () => {
  const selection = selectPracticeQuestions(questions, stimuli, { mode: 'topic_speed', section: 'QA', topics: ['Percentages'], count: 2 })
  const settings = createCatAttemptSettings('topic_speed', { mode: 'topic_speed', sectionOrder: selection.sectionOrder, sectionTimeSeconds: 240, hardQuestionCapMs: 120_000 })
  let state = createCatSession(paper, selection.questions, selection.stimuli, settings, 1000)
  state = catSessionReducer(state, { type: 'DRAFT', value: 0, now: 10_000 })
  state = catSessionReducer(state, { type: 'EXPIRE', now: 130_000 })
  assert.equal(state.currentQuestionId, 'q2')
  assert.equal(responseFor(state, 'q1').time_spent_ms, 120_000)
  assert.equal(responseFor(state, 'q1').answer_given, 0)
  assert.equal(questionElapsedMs(state, 130_000), 9000)
  assert.equal(catSessionReducer(state, { type: 'GO', questionId: 'q1', now: 130_000 }).currentQuestionId, 'q2')
  state = catSessionReducer(state, { type: 'EXPIRE', now: 300_000 })
  assert.equal(state.status, 'completed')
  assert.equal(state.finishedAt, new Date(241_000).toISOString())
  assert.equal(responseFor(state, 'q2').time_spent_ms, 120_000)
  assert.equal(sectionRemainingSeconds(state, 300_000), 0)
})

test('hard cap counts cumulative time after revisiting a question', () => {
  const selection = selectPracticeQuestions(questions, stimuli, { mode: 'topic_speed', section: 'QA', topics: ['Percentages'], count: 2 })
  const settings = createCatAttemptSettings('topic_speed', { mode: 'topic_speed', sectionOrder: selection.sectionOrder, sectionTimeSeconds: 240, hardQuestionCapMs: 120_000 })
  let state = createCatSession(paper, selection.questions, selection.stimuli, settings, 1000)
  state = catSessionReducer(state, { type: 'GO', questionId: 'q2', now: 61_000 })
  state = catSessionReducer(state, { type: 'GO', questionId: 'q1', now: 101_000 })
  assert.equal(responseFor(state, 'q1').time_spent_ms, 60_000)
  state = catSessionReducer(state, { type: 'EXPIRE', now: 161_001 })
  assert.equal(responseFor(state, 'q1').time_spent_ms, 120_000)
  assert.equal(state.currentQuestionId, 'q2')
  assert.equal(responseFor(state, 'q2').visit_count, 2)
})

test('untimed DILR and RC drills track time per stimulus and finish manually', () => {
  const selection = selectPracticeQuestions(questions, stimuli, { mode: 'dilr_set', stimulusIds: ['set1', 'set2'] })
  const settings = createCatAttemptSettings('dilr_set', { mode: 'dilr_set', sectionOrder: selection.sectionOrder, untimed: true, allowEarlySectionSubmit: true })
  let state = createCatSession(paper, selection.questions, selection.stimuli, settings, 1000)
  assert.equal(state.sectionDeadlineAt, null)
  assert.equal(sectionRemainingSeconds(state, 3000), null)
  state = catSessionReducer(state, { type: 'SAVE_NEXT', now: 3000 })
  assert.equal(stimulusElapsedMs(state, 'set1', 5000), 2000)
  assert.equal(stimulusElapsedMs(state, 'set2', 5000), 2000)
  state = catSessionReducer(state, { type: 'EXPIRE', now: 900_000 })
  assert.equal(state.status, 'active')
  state = catSessionReducer(state, { type: 'FINISH', now: 900_000 })
  assert.equal(state.status, 'completed')
  assert.equal(responseFor(state, 'd2').time_spent_ms, 897_000)
  assert.throws(() => createCatAttemptSettings('dilr_set', { untimed: true }), /manual finish/)
  assert.throws(() => createCatSession(paper, questions, stimuli,
    createCatAttemptSettings('sectional', { mode: 'sectional', sectionOrder: ['VARC', 'QA'] }), 1000), /section order/)
})

test('DILR set target band changes after 10 and 12 minutes', () => {
  assert.equal(setTargetBand(600_000), 'green')
  assert.equal(setTargetBand(600_001), 'amber')
  assert.equal(setTargetBand(720_000), 'amber')
  assert.equal(setTargetBand(720_001), 'red')
})
