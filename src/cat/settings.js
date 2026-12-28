const drillModes = new Set(['topic_speed', 'dilr_set', 'rc', 'tag_drill'])
const modes = new Set(['full_mock', 'sectional', ...drillModes])

export function createCatAttemptSettings(mode, overrides = {}) {
  if (!modes.has(mode)) throw new Error(`Unknown CAT practice mode: ${mode}`)

  const practiceTimers = overrides.practiceTimers ?? drillModes.has(mode)
  const timerAmberMs = overrides.timerAmberMs ?? 90_000
  const timerRedMs = overrides.timerRedMs ?? 120_000
  const allowEarlySectionSubmit = overrides.allowEarlySectionSubmit ?? false
  if (typeof practiceTimers !== 'boolean') throw new Error('Practice timers must be on or off')
  if (typeof allowEarlySectionSubmit !== 'boolean' || (mode === 'full_mock' && allowEarlySectionSubmit)) {
    throw new Error('Early section submission is not available in Full Mock')
  }
  if (overrides.sectionTimeSeconds !== undefined &&
      (!Number.isInteger(overrides.sectionTimeSeconds) || overrides.sectionTimeSeconds <= 0)) {
    throw new Error('Section time must be a positive number of seconds')
  }
  if (overrides.hardQuestionCapMs != null &&
      (!Number.isInteger(overrides.hardQuestionCapMs) || overrides.hardQuestionCapMs <= 0 || mode !== 'topic_speed')) {
    throw new Error('Hard question cap is only available for Topic Speed')
  }
  if (overrides.untimed && !['dilr_set', 'rc', 'tag_drill'].includes(mode)) {
    throw new Error('Untimed practice is only available for drills and passages')
  }
  if (overrides.untimed && !allowEarlySectionSubmit) {
    throw new Error('Untimed practice must allow manual finish')
  }
  if (!Number.isInteger(timerAmberMs) || timerAmberMs <= 0 ||
      !Number.isInteger(timerRedMs) || timerRedMs <= timerAmberMs) {
    throw new Error('Timer thresholds must be positive, with red after amber')
  }

  return { ...overrides, practiceTimers, timerAmberMs, timerRedMs, allowEarlySectionSubmit }
}
