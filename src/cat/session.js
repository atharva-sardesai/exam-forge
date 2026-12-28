import { CAT_SECTIONS, CAT_STATUS, normalizeTitaAnswer } from './scoring.js'

const STATUSES = Object.values(CAT_STATUS)
const orderFor = (session) => session.sectionOrder || CAT_SECTIONS

export function prepareCatQuestions(questions, stimuli = []) {
  const stimulusById = new Map((Array.isArray(stimuli) ? stimuli : []).map((item) => [item.id, item]))
  const valid = []
  const errors = []
  for (const question of Array.isArray(questions) ? questions : []) {
    let reason = ''
    if (!question?.id || !CAT_SECTIONS.includes(question.section) || typeof question.stem_md !== 'string' || !question.stem_md.trim()) {
      reason = 'Missing ID, section, or question text'
    } else if (question.qtype === 'MCQ') {
      if (!Array.isArray(question.options) || question.options.length !== 4 ||
          question.options.some((option) => typeof option !== 'string' || !option.trim()) ||
          !Number.isInteger(question.correct_option) || question.correct_option < 0 || question.correct_option > 3) {
        reason = 'Invalid MCQ options or answer'
      }
    } else if (question.qtype === 'TITA') {
      if (!normalizeTitaAnswer(question.correct_tita, question.section)) reason = 'Invalid TITA answer'
    } else reason = 'Unknown question type'

    if (!reason && question.stimulus_id) {
      const stimulus = stimulusById.get(question.stimulus_id)
      if (!stimulus || stimulus.section !== question.section) reason = 'Missing or mismatched passage/set'
    }
    if (reason) errors.push({ id: question?.id || null, reason })
    else valid.push(question)
  }
  valid.sort((a, b) => CAT_SECTIONS.indexOf(a.section) - CAT_SECTIONS.indexOf(b.section) ||
    a.order_in_section - b.order_in_section)
  return { questions: valid, errors }
}

export function sectionQuestions(session) {
  return session.questions.filter((question) => question.section === orderFor(session)[session.currentSectionIndex])
}

export function responseFor(session, questionId) {
  return session.responses[questionId] || {
    final_status: CAT_STATUS.NOT_VISITED,
    answer_given: null,
    time_spent_ms: 0,
    visit_count: 0,
    first_seen_at: null,
    answered_at: null,
  }
}

export function paletteCounts(session, section = orderFor(session)[session.currentSectionIndex]) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]))
  for (const question of session.questions.filter((item) => item.section === section)) {
    counts[responseFor(session, question.id).final_status] += 1
  }
  return counts
}

function visit(session, questionId, now) {
  const previous = responseFor(session, questionId)
  const response = {
    ...previous,
    final_status: previous.final_status === CAT_STATUS.NOT_VISITED ? CAT_STATUS.NOT_ANSWERED : previous.final_status,
    visit_count: previous.visit_count + 1,
    first_seen_at: previous.first_seen_at || new Date(now).toISOString(),
  }
  return {
    ...session,
    responses: { ...session.responses, [questionId]: response },
    currentQuestionId: questionId,
    draftAnswer: response.answer_given,
    activeSince: now,
    updatedAt: now,
  }
}

function flushActive(session, now) {
  if (!session.currentQuestionId || session.activeSince == null) return session
  const deadline = session.sectionDeadlineAt ? Date.parse(session.sectionDeadlineAt) : Infinity
  const capped = Math.min(now, deadline)
  const elapsed = Math.max(0, capped - session.activeSince)
  const response = responseFor(session, session.currentQuestionId)
  return {
    ...session,
    responses: {
      ...session.responses,
      [session.currentQuestionId]: { ...response, time_spent_ms: response.time_spent_ms + elapsed },
    },
    activeSince: null,
  }
}

export function createCatSession(paper, questions, stimuli, settings, now = Date.now()) {
  const prepared = prepareCatQuestions(questions, stimuli)
  const sectionOrder = settings.sectionOrder || CAT_SECTIONS
  if (!Array.isArray(sectionOrder) || !sectionOrder.length || new Set(sectionOrder).size !== sectionOrder.length ||
    sectionOrder.some((section) => !CAT_SECTIONS.includes(section)) ||
    ((settings.mode || 'full_mock') === 'full_mock' && sectionOrder.join(',') !== CAT_SECTIONS.join(',')) ||
    (settings.mode && settings.mode !== 'full_mock' && sectionOrder.length !== 1)) {
    throw new Error('Invalid section order for this CAT mode')
  }
  const missing = sectionOrder.filter((section) => !prepared.questions.some((question) => question.section === section))
  if (missing.length) throw new Error(`This paper needs valid questions in: ${missing.join(', ')}`)
  const sectionTimeSeconds = settings.untimed ? null : settings.sectionTimeSeconds || paper.section_time_seconds || 2400
  if (!settings.untimed && (!Number.isInteger(sectionTimeSeconds) || sectionTimeSeconds <= 0)) throw new Error('Invalid section time')
  const session = {
    paper: { id: paper.id, title: paper.title, year: paper.year, slot: paper.slot },
    questions: prepared.questions,
    stimuli,
    skippedQuestions: prepared.errors,
    sectionOrder,
    settings: { ...settings, sectionTimeSeconds },
    startedAt: new Date(now).toISOString(),
    sectionStartedAt: new Date(now).toISOString(),
    sectionDeadlineAt: sectionTimeSeconds ? new Date(now + sectionTimeSeconds * 1000).toISOString() : null,
    currentSectionIndex: 0,
    currentQuestionId: null,
    draftAnswer: null,
    activeSince: null,
    responses: {},
    pendingSummaries: [],
    status: 'active',
    updatedAt: now,
  }
  return visit(session, sectionQuestions(session)[0].id, now)
}

function hasAnswer(question, answer) {
  if (question.qtype === 'MCQ') return Number.isInteger(answer) && answer >= 0 && answer < 4
  return Boolean(normalizeTitaAnswer(answer, question.section))
}

function finishSection(session, at, updatedAt = at) {
  const next = flushActive(session, at)
  const section = orderFor(next)[next.currentSectionIndex]
  const pendingSummaries = [...next.pendingSummaries, { section, counts: paletteCounts(next, section) }]
  if (next.currentSectionIndex === orderFor(next).length - 1) {
    return { ...next, status: 'completed', finishedAt: new Date(at).toISOString(),
      currentQuestionId: null, draftAnswer: null, activeSince: null, pendingSummaries, updatedAt }
  }
  return { ...next, currentSectionIndex: next.currentSectionIndex + 1,
    sectionStartedAt: new Date(at).toISOString(),
    sectionDeadlineAt: new Date(at + next.settings.sectionTimeSeconds * 1000).toISOString(),
    currentQuestionId: null, draftAnswer: null, activeSince: null, pendingSummaries, updatedAt }
}

function saveCurrent(session, now, marked, finishOnLast = false) {
  let next = flushActive(session, now)
  const question = next.questions.find((item) => item.id === next.currentQuestionId)
  const previous = responseFor(next, next.currentQuestionId)
  const answered = hasAnswer(question, next.draftAnswer)
  const finalStatus = answered
    ? marked ? CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW : CAT_STATUS.ANSWERED
    : marked ? CAT_STATUS.MARKED_FOR_REVIEW : CAT_STATUS.NOT_ANSWERED
  next = { ...next, updatedAt: now, responses: { ...next.responses, [question.id]: {
    ...previous,
    final_status: finalStatus,
    answer_given: answered ? next.draftAnswer : null,
    answered_at: answered ? new Date(now).toISOString() : null,
  } } }
  const currentIndex = sectionQuestions(next).findIndex((item) => item.id === question.id)
  const ordered = sectionQuestions(next)
  const available = (items) => items.find((item) => !next.settings.hardQuestionCapMs ||
    responseFor(next, item.id).time_spent_ms < next.settings.hardQuestionCapMs)
  const following = available(ordered.slice(currentIndex + 1)) ||
    (finishOnLast && next.settings.hardQuestionCapMs ? available(ordered.slice(0, currentIndex)) : null)
  if (following) return visit(next, following.id, now)
  if (finishOnLast) return finishSection(next, now)
  return { ...next, draftAnswer: answered ? next.draftAnswer : null, activeSince: now }
}

function expire(session, now) {
  let next = session
  while (next.status === 'active') {
    const deadline = next.sectionDeadlineAt ? Date.parse(next.sectionDeadlineAt) : Infinity
    const response = next.currentQuestionId ? responseFor(next, next.currentQuestionId) : null
    const cap = next.settings.hardQuestionCapMs && response && next.activeSince != null
      ? next.activeSince + Math.max(0, next.settings.hardQuestionCapMs - response.time_spent_ms)
      : Infinity
    const eventAt = Math.min(deadline, cap)
    if (now < eventAt || eventAt === Infinity) break
    if (cap <= deadline) next = saveCurrent(next, cap, false, true)
    else next = finishSection(next, deadline, now)
  }
  return next
}

export function catSessionReducer(session, action) {
  if (!session) return session
  const now = action.now ?? Date.now()
  let next = expire(session, now)
  if (action.type === 'LEAVE') {
    return { ...flushActive(next, now), activeSince: null, updatedAt: now }
  }
  if (action.type === 'RESUME' && next.status === 'active' && !next.pendingSummaries.length &&
    next.currentQuestionId && next.activeSince == null) {
    const previous = responseFor(next, next.currentQuestionId)
    return { ...next, activeSince: now, updatedAt: now, responses: {
      ...next.responses, [next.currentQuestionId]: { ...previous, visit_count: previous.visit_count + 1 },
    } }
  }
  if (action.type === 'DISMISS_SUMMARY') {
    if (!next.pendingSummaries.length) return next
    next = { ...next, pendingSummaries: next.pendingSummaries.slice(1), updatedAt: now }
    if (!next.pendingSummaries.length && !next.currentQuestionId) {
      const first = sectionQuestions(next)[0]
      if (first) next = visit(next, first.id, now)
    }
    return next
  }
  if (action.type === 'EXPIRE' || next.status !== 'active') return next
  if (next.pendingSummaries.length || !next.currentQuestionId) return next

  if (action.type === 'DRAFT') return { ...next, draftAnswer: action.value, updatedAt: now }
  if (action.type === 'CLEAR') {
    const previous = responseFor(next, next.currentQuestionId)
    const marked = [CAT_STATUS.MARKED_FOR_REVIEW, CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW].includes(previous.final_status)
    return { ...next, draftAnswer: null, updatedAt: now, responses: {
      ...next.responses,
      [next.currentQuestionId]: { ...previous, final_status: marked ? CAT_STATUS.MARKED_FOR_REVIEW : CAT_STATUS.NOT_ANSWERED,
        answer_given: null, answered_at: null },
    } }
  }
  if (action.type === 'GO') {
    if (action.questionId === next.currentQuestionId || !sectionQuestions(next).some((question) => question.id === action.questionId) ||
      (next.settings.hardQuestionCapMs && responseFor(next, action.questionId).time_spent_ms >= next.settings.hardQuestionCapMs)) return next
    return visit(flushActive(next, now), action.questionId, now)
  }
  if (action.type === 'SAVE_NEXT' || action.type === 'MARK_NEXT') {
    return saveCurrent(next, now, action.type === 'MARK_NEXT')
  }
  if (action.type === 'FINISH' && next.settings.allowEarlySectionSubmit && next.settings.mode !== 'full_mock') {
    return finishSection(next, now)
  }
  return next
}

export function questionElapsedMs(session, now = Date.now()) {
  if (!session.currentQuestionId) return 0
  const spent = responseFor(session, session.currentQuestionId).time_spent_ms
  if (session.activeSince == null) return spent
  const deadline = session.sectionDeadlineAt ? Date.parse(session.sectionDeadlineAt) : Infinity
  const capRemaining = session.settings.hardQuestionCapMs ? Math.max(0, session.settings.hardQuestionCapMs - spent) : Infinity
  return spent + Math.max(0, Math.min(now, deadline, session.activeSince + capRemaining) - session.activeSince)
}

export function overallElapsedMs(session, now = Date.now()) {
  const end = session.finishedAt ? Date.parse(session.finishedAt) : now
  const maxEnd = session.settings.sectionTimeSeconds
    ? Date.parse(session.startedAt) + session.settings.sectionTimeSeconds * orderFor(session).length * 1000
    : Infinity
  return Math.max(0, Math.min(end, maxEnd) - Date.parse(session.startedAt))
}

export function sectionRemainingSeconds(session, now = Date.now()) {
  return session.sectionDeadlineAt ? Math.max(0, Math.ceil((Date.parse(session.sectionDeadlineAt) - now) / 1000)) : null
}

export function stimulusElapsedMs(session, stimulusId, now = Date.now()) {
  return session.questions.filter((question) => question.stimulus_id === stimulusId)
    .reduce((total, question) => total + (question.id === session.currentQuestionId
      ? questionElapsedMs(session, now)
      : responseFor(session, question.id).time_spent_ms), 0)
}
