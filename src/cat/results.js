import { CAT_SECTIONS, scoreCatAttempt, scoreCatResponse } from './scoring.js'

export function formatElapsedMs(value) {
  const seconds = Math.max(0, Math.floor(Number(value || 0) / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function timeBand(timeSpentMs) {
  const ms = Math.max(0, Number(timeSpentMs) || 0)
  if (ms < 90_000) return 'green'
  if (ms < 120_000) return 'amber'
  if (ms <= 180_000) return 'orange'
  return 'red'
}

export function buildCatResult(attempt, savedRows = []) {
  const questions = Array.isArray(attempt?.runtime_state?.questions)
    ? attempt.runtime_state.questions
    : savedRows.map((row) => row.question_snapshot).filter(Boolean)
  const stimuli = new Map((Array.isArray(attempt?.runtime_state?.stimuli) ? attempt.runtime_state.stimuli : [])
    .map((item) => [item.id, item]))
  const rows = new Map(savedRows.map((row) => [row.question_id, row]))
  const responses = Object.fromEntries(questions.map((question) => [question.id, rows.get(question.id) || {}]))
  const score = scoreCatAttempt(questions, responses)
  const items = questions.map((question) => {
    const response = rows.get(question.id) || {}
    const displayQuestion = response.question_snapshot || question
    const scored = scoreCatResponse(question, response)
    return {
      id: question.id,
      section: question.section,
      order: question.order_in_section,
      topic: displayQuestion.topic || 'Uncategorized',
      paperId: displayQuestion.paper_id || question.paper_id || attempt.paper_id,
      source: displayQuestion.source || question.source || null,
      stem_md: displayQuestion.stem_md || '',
      qtype: question.qtype,
      options: displayQuestion.options || null,
      correctAnswer: question.qtype === 'MCQ'
        ? question.correct_option ?? displayQuestion.correct_option ?? null
        : question.correct_tita ?? displayQuestion.correct_tita ?? null,
      solutionMd: displayQuestion.solution_md || question.solution_md || '',
      imageUrls: Array.isArray(displayQuestion.image_urls) ? displayQuestion.image_urls
        : Array.isArray(question.image_urls) ? question.image_urls : [],
      stimulus: stimuli.get(displayQuestion.stimulus_id || question.stimulus_id) || null,
      status: response.final_status || 'NOT_VISITED',
      answer: response.answer_given ?? null,
      isCorrect: scored.isCorrect,
      attempted: scored.attempted,
      marks: scored.marks,
      timeSpentMs: Math.max(0, Number(response.time_spent_ms) || 0),
      visitCount: Math.max(0, Number(response.visit_count) || 0),
      band: timeBand(response.time_spent_ms),
    }
  }).sort((a, b) => CAT_SECTIONS.indexOf(a.section) - CAT_SECTIONS.indexOf(b.section) || a.order - b.order)
  return { score, items }
}

export function buildSlowLog(attempts, savedRows) {
  const completed = new Map(attempts.filter((attempt) => attempt.finished_at).map((attempt) => [attempt.id, attempt]))
  return savedRows.filter((row) => {
    const ms = Number(row.time_spent_ms) || 0
    return completed.has(row.attempt_id) && (ms > 120_000 || (ms > 90_000 && row.is_correct === false))
  }).map((row) => {
    const attempt = completed.get(row.attempt_id)
    const question = row.question_snapshot || {}
    return {
      attemptId: row.attempt_id,
      questionId: row.question_id,
      paperTitle: attempt.paperTitle || attempt.runtime_state?.paper?.title || 'CAT mock',
      finishedAt: attempt.finished_at,
      section: question.section || 'Unknown',
      order: question.order_in_section || 0,
      topic: question.topic || 'Uncategorized',
      stem_md: question.stem_md || '',
      timeSpentMs: Math.max(0, Number(row.time_spent_ms) || 0),
      visitCount: Math.max(0, Number(row.visit_count) || 0),
      isCorrect: row.is_correct,
      reason: Number(row.time_spent_ms) > 120_000 ? 'Over 2:00' : 'Wrong after 1:30',
      band: timeBand(row.time_spent_ms),
    }
  }).sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt) || b.timeSpentMs - a.timeSpentMs)
}
