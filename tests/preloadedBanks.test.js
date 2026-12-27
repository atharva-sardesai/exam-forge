import assert from 'node:assert/strict'
import test from 'node:test'
import { createPreloadedBanks } from '../src/data/preloadedBanks.js'

test('seeded question answers are distributed among all options', () => {
  for (const bank of createPreloadedBanks()) {
    const counts = [0, 0, 0, 0]
    for (const question of bank.questions) {
      assert.equal(question.correct.length, 1)
      counts[question.correct[0]] += 1
      assert.ok(question.options[question.correct[0]])
    }
    assert.deepEqual(counts, [15, 15, 15, 15], bank.name)
  }
})

test('all four variants of a scenario retain the same correct answer', () => {
  for (const bank of createPreloadedBanks()) {
    for (let index = 0; index < bank.questions.length; index += 4) {
      const variants = bank.questions.slice(index, index + 4)
      const answers = variants.map((question) => question.options[question.correct[0]])
      assert.equal(new Set(answers).size, 1, `${bank.name} scenario ${index / 4 + 1}`)
    }
  }
})
