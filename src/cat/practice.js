import { CAT_SECTIONS } from './scoring.js'
import { prepareCatQuestions } from './session.js'

export const PRACTICE_MODES = Object.freeze({
  sectional: 'Sectional',
  topic_speed: 'Topic Speed',
  dilr_set: 'DILR Sets',
  rc: 'RC Passages',
  tag_drill: 'Build a drill',
})

export function setTargetBand(elapsedMs) {
  if (elapsedMs <= 600_000) return 'green'
  if (elapsedMs <= 720_000) return 'amber'
  return 'red'
}

export function practiceChoices(questions, stimuli) {
  const prepared = prepareCatQuestions(questions, stimuli)
  const stimulusById = new Map((stimuli || []).map((item) => [item.id, item]))
  const speedQuestions = (section) => prepared.questions.filter((question) => {
    if (question.section !== section) return false
    if (section === 'QA') return true
    const stimulus = stimulusById.get(question.stimulus_id)
    return question.topic !== 'RC' && stimulus?.kind !== 'RC_PASSAGE'
  })
  const groups = (kind) => (stimuli || []).filter((stimulus) => stimulus.kind === kind &&
    prepared.questions.some((question) => question.stimulus_id === stimulus.id))
  return {
    prepared,
    topics: (section) => [...new Set(speedQuestions(section).map((question) => question.topic || 'Uncategorized'))].sort(),
    speedQuestions,
    dilrSets: groups('DILR_SET'),
    rcPassages: groups('RC_PASSAGE'),
  }
}

export function selectPracticeQuestions(questions, stimuli, config) {
  const choices = practiceChoices(questions, stimuli)
  const { mode } = config
  let selected = []
  if (mode === 'sectional') {
    if (!CAT_SECTIONS.includes(config.section)) throw new Error('Choose a valid section')
    selected = choices.prepared.questions.filter((question) => question.section === config.section)
  } else if (mode === 'topic_speed') {
    if (!['VARC', 'QA'].includes(config.section)) throw new Error('Topic Speed supports VA or QA')
    if (!Array.isArray(config.topics) || !config.topics.length) throw new Error('Choose at least one topic')
    if (!Number.isInteger(config.count) || config.count < 1) throw new Error('Question count must be positive')
    selected = choices.speedQuestions(config.section)
      .filter((question) => config.topics.includes(question.topic || 'Uncategorized'))
      .slice(0, config.count)
    if (selected.length !== config.count) throw new Error(`Only ${selected.length} matching questions are available`)
  } else if (mode === 'dilr_set' || mode === 'rc') {
    const available = mode === 'dilr_set' ? choices.dilrSets : choices.rcPassages
    if (!Array.isArray(config.stimulusIds) || config.stimulusIds.length < 1 || config.stimulusIds.length > 4 ||
      new Set(config.stimulusIds).size !== config.stimulusIds.length ||
      config.stimulusIds.some((id) => !available.some((item) => item.id === id))) {
      throw new Error(`Choose 1 to 4 ${mode === 'dilr_set' ? 'DILR sets' : 'RC passages'}`)
    }
    selected = choices.prepared.questions.filter((question) => config.stimulusIds.includes(question.stimulus_id))
  } else throw new Error('Unknown CAT practice mode')
  if (!selected.length) throw new Error('No valid questions match this practice selection')
  const usedStimuli = new Set(selected.map((question) => question.stimulus_id).filter(Boolean))
  return {
    questions: selected,
    stimuli: (stimuli || []).filter((stimulus) => usedStimuli.has(stimulus.id)),
    skippedQuestions: choices.prepared.errors,
    sectionOrder: [selected[0].section],
  }
}
