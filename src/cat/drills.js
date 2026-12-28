import { CAT_SECTIONS } from './scoring.js'
import { prepareCatQuestions } from './session.js'

export const QA_AREAS = Object.freeze({
  Arithmetic: ['Percentages', 'Profit-Loss-Discount', 'Ratio-Proportion', 'Averages', 'Mixtures-Alligation', 'SI-CI', 'Time-Work', 'Time-Speed-Distance'],
  Algebra: ['Linear-Quadratic Equations', 'Inequalities-Modulus', 'Functions-Graphs', 'Logs-Surds-Indices', 'Progressions'],
  Geometry: ['Geometry', 'Mensuration', 'Coordinate Geometry'],
  'Number System': ['Number System'],
  'Modern Maths': ['P&C', 'Probability', 'Set Theory', 'Maxima-Minima'],
})

const areaByTopic = new Map(Object.entries(QA_AREAS).flatMap(([area, topics]) => topics.map((topic) => [topic, area])))

export function topicArea(section, topic) {
  if (section !== 'QA') return topic || 'Uncategorized'
  return areaByTopic.get(topic) || 'Other'
}

export function buildDrillPool(papers, questions, stimuli, responses = []) {
  const eligible = new Map(papers.filter((paper) => !paper.reserve_for_mocks).map((paper) => [paper.id, paper]))
  const allowedQuestions = questions.filter((question) => eligible.has(question.paper_id))
  const allowedStimuli = stimuli.filter((stimulus) => eligible.has(stimulus.paper_id))
  const prepared = prepareCatQuestions(allowedQuestions, allowedStimuli)
  const history = new Map()
  for (const response of responses) {
    if (response.is_correct === true || response.is_correct === false) {
      const previous = history.get(response.question_id)
      history.set(response.question_id, { attempted: true, wrong: response.is_correct === false || Boolean(previous?.wrong) })
    }
  }
  return {
    questions: prepared.questions.map((question) => ({ ...question, source: eligible.get(question.paper_id).source })),
    stimuli: allowedStimuli,
    history,
    skipped: prepared.errors,
  }
}

export function drillOptions(pool, section, source = 'Both', area = '') {
  const filtered = pool.questions.filter((question) => question.section === section &&
    (source === 'Both' || (source === 'PYQ only' ? question.source === 'PYQ' : question.source !== 'PYQ')) &&
    (!area || topicArea(section, question.topic) === area))
  return {
    areas: [...new Set(pool.questions.filter((question) => question.section === section &&
      (source === 'Both' || (source === 'PYQ only' ? question.source === 'PYQ' : question.source !== 'PYQ')))
      .map((question) => topicArea(section, question.topic)))].sort(),
    topics: [...new Set(filtered.map((question) => question.topic || 'Uncategorized'))].sort(),
    subtopics: [...new Set(filtered.map((question) => question.subtopic).filter(Boolean))].sort(),
  }
}

export function selectTagDrill(pool, config) {
  const { section, area = '', topics = [], subtopics = [], source = 'Both', includeWrong = false, count } = config
  if (!CAT_SECTIONS.includes(section)) throw new Error('Choose a valid section')
  if (!['Both', 'PYQ only', 'Generated only'].includes(source)) throw new Error('Choose a valid source')
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('Choose 1 to 100 questions')
  const stimulusById = new Map(pool.stimuli.map((item) => [item.id, item]))
  const groups = new Map()
  for (const question of pool.questions) {
    if (question.section !== section || (source === 'PYQ only' && question.source !== 'PYQ') ||
      (source === 'Generated only' && question.source === 'PYQ')) continue
    const stimulus = stimulusById.get(question.stimulus_id)
    const grouped = stimulus?.kind === 'DILR_SET' || stimulus?.kind === 'RC_PASSAGE'
    const key = grouped ? `group:${stimulus.id}` : `question:${question.id}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(question)
  }
  const matches = (question) => (!area || topicArea(section, question.topic) === area) &&
    (!topics.length || topics.includes(question.topic || 'Uncategorized')) &&
    (!subtopics.length || subtopics.includes(question.subtopic))
  const units = [...groups.values()].filter((unit) => unit.some(matches) &&
    (includeWrong || !unit.some((question) => pool.history.get(question.id)?.wrong)))
  units.sort((left, right) => {
    const unseen = (unit) => unit.filter((question) => !pool.history.get(question.id)?.attempted).length / unit.length
    return unseen(right) - unseen(left) || left[0].id.localeCompare(right[0].id)
  })
  const availableCount = units.reduce((sum, unit) => sum + unit.length, 0)
  const selected = []
  for (const unit of units) {
    if (selected.length + unit.length <= count) selected.push(...unit)
  }
  if (!selected.length && units.length) selected.push(...units[0])
  const usedStimuli = new Set(selected.map((question) => question.stimulus_id).filter(Boolean))
  return {
    availableCount,
    availableGroups: units.length,
    questions: selected.map((question, index) => ({ ...question, order_in_section: index + 1 })),
    stimuli: pool.stimuli.filter((stimulus) => usedStimuli.has(stimulus.id)),
    sectionOrder: [section],
  }
}
