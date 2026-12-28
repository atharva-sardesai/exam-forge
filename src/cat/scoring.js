export const CAT_SECTIONS = Object.freeze(['VARC', 'DILR', 'QA'])

export const CAT_STATUS = Object.freeze({
  NOT_VISITED: 'NOT_VISITED',
  NOT_ANSWERED: 'NOT_ANSWERED',
  ANSWERED: 'ANSWERED',
  MARKED_FOR_REVIEW: 'MARKED_FOR_REVIEW',
  ANSWERED_MARKED_FOR_REVIEW: 'ANSWERED_MARKED_FOR_REVIEW',
})

const answeredStatuses = new Set([CAT_STATUS.ANSWERED, CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW])

export function normalizeTitaAnswer(value, section) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim()
  if (section === 'VARC') return text

  const grouped = text.replace(/\s+/g, '')
  if (!/^-?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)$/.test(grouped)) return null
  const compact = grouped.replaceAll(',', '')
  const negative = compact.startsWith('-')
  const unsigned = negative ? compact.slice(1) : compact
  const [whole = '', fraction = ''] = unsigned.split('.')
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '') || '0'
  const normalizedFraction = fraction.replace(/0+$/, '')
  const normalized = `${normalizedWhole}${normalizedFraction ? `.${normalizedFraction}` : ''}`
  return negative && normalized !== '0' ? `-${normalized}` : normalized
}

export function scoreCatResponse(question, response = {}) {
  const unanswered = { attempted: false, isCorrect: null, marks: 0 }
  if (!question || typeof question.id !== 'string' || !question.id || !CAT_SECTIONS.includes(question.section)) {
    return { ...unanswered, error: 'Invalid CAT question record' }
  }
  const saved = response && typeof response === 'object' ? response : {}
  const status = saved.final_status || CAT_STATUS.NOT_VISITED
  if (!Object.values(CAT_STATUS).includes(status)) {
    return { ...unanswered, error: 'Invalid CAT response status' }
  }

  if (question.qtype === 'MCQ') {
    if (!Array.isArray(question.options) || question.options.length !== 4 ||
        question.options.some((option) => typeof option !== 'string' || !option.trim()) ||
        !Number.isInteger(question.correct_option) || question.correct_option < 0 || question.correct_option > 3) {
      return { ...unanswered, error: 'Invalid MCQ record' }
    }
    if (!answeredStatuses.has(status)) return unanswered
    if (!Number.isInteger(saved.answer_given) || saved.answer_given < 0 || saved.answer_given > 3) {
      return { ...unanswered, error: 'Saved MCQ answer is missing or invalid' }
    }
    const isCorrect = saved.answer_given === question.correct_option
    return { attempted: true, isCorrect, marks: isCorrect ? 3 : -1 }
  }

  if (question.qtype === 'TITA') {
    const expected = normalizeTitaAnswer(question.correct_tita, question.section)
    if (!expected) return { ...unanswered, error: 'Invalid TITA record' }
    if (!answeredStatuses.has(status)) return unanswered
    const given = normalizeTitaAnswer(saved.answer_given, question.section)
    if (!given) return { ...unanswered, error: 'Saved TITA answer is missing or invalid' }
    const accepted = [question.correct_tita, ...(Array.isArray(question.tita_alternatives) ? question.tita_alternatives : [])]
      .map((answer) => normalizeTitaAnswer(answer, question.section))
      .filter(Boolean)
    const isCorrect = accepted.includes(given)
    return { attempted: true, isCorrect, marks: isCorrect ? 3 : 0 }
  }

  return { ...unanswered, error: 'Unknown CAT question type' }
}

function responseFor(responses, questionId) {
  return responses instanceof Map ? responses.get(questionId) : responses?.[questionId]
}

export function scoreCatSection(questions, responses = {}) {
  const summary = {
    questions: 0, attempted: 0, correct: 0, wrong: 0, unattempted: 0,
    netMarks: 0, maxMarks: 0, accuracyPercent: 0, timeUsedMs: 0, errors: [],
  }
  for (const [index, question] of questions.entries()) {
    const questionId = question?.id || `invalid-${index}`
    const response = responseFor(responses, questionId) || {}
    const result = scoreCatResponse(question, response)
    summary.questions += 1
    summary.maxMarks += 3
    summary.netMarks += result.marks
    if (result.attempted) {
      summary.attempted += 1
      if (result.isCorrect) summary.correct += 1
      else summary.wrong += 1
    } else summary.unattempted += 1
    if (result.error) summary.errors.push({ questionId, message: result.error })
    const timeSpentMs = Number(response.time_spent_ms)
    if (Number.isFinite(timeSpentMs) && timeSpentMs > 0) {
      summary.timeUsedMs += timeSpentMs
    }
  }
  summary.accuracyPercent = summary.attempted ? (summary.correct / summary.attempted) * 100 : 0
  return summary
}

export function scoreCatAttempt(questions, responses = {}) {
  const sections = Object.fromEntries(CAT_SECTIONS.map((section) => [
    section,
    scoreCatSection(questions.filter((question) => question?.section === section), responses),
  ]))
  const total = scoreCatSection(questions, responses)
  return { sections, total }
}
