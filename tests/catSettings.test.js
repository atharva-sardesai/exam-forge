import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatAttemptSettings } from '../src/cat/settings.js'

test('practice timers default off for full mocks and sectionals', () => {
  for (const mode of ['full_mock', 'sectional']) {
    const settings = createCatAttemptSettings(mode)
    assert.equal(settings.practiceTimers, false)
    assert.equal(settings.timerAmberMs, 90_000)
    assert.equal(settings.timerRedMs, 120_000)
    assert.equal(settings.allowEarlySectionSubmit, false)
  }
})

test('practice timers default on for all drills', () => {
  for (const mode of ['topic_speed', 'dilr_set', 'rc']) {
    assert.equal(createCatAttemptSettings(mode).practiceTimers, true)
  }
})

test('timer choice and thresholds can be overridden per attempt', () => {
  assert.deepEqual(createCatAttemptSettings('full_mock', {
    practiceTimers: true, timerAmberMs: 75_000, timerRedMs: 105_000,
  }), { practiceTimers: true, timerAmberMs: 75_000, timerRedMs: 105_000, allowEarlySectionSubmit: false })
  assert.throws(() => createCatAttemptSettings('full_mock', { timerAmberMs: 120_000, timerRedMs: 90_000 }), /red after amber/)
  assert.throws(() => createCatAttemptSettings('full_mock', { allowEarlySectionSubmit: true }), /not available/)
  assert.equal(createCatAttemptSettings('sectional', { allowEarlySectionSubmit: true, sectionTimeSeconds: 3200 }).sectionTimeSeconds, 3200)
})
