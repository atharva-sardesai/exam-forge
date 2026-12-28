import { buildCatResult } from './results.js'
import { CAT_SECTIONS, scoreCatResponse } from './scoring.js'

export const REVISIT_LIMIT_MS = 120_000
export const MOCK_LOG_COLUMNS = [
  'Mock #', 'Date', 'Source', 'VARC', 'DILR', 'QA', 'Total',
  'QA attempts', 'QA skipped but solvable', 'Key lesson', 'Accuracy %',
]

export function reviewCandidates(attempt, rows = []) {
  if (!attempt?.finished_at) return []
  const byId = new Map(rows.map((row) => [row.question_id, row]))
  const questions = attempt.runtime_state?.questions?.length
    ? attempt.runtime_state.questions : rows.map((row) => row.question_snapshot).filter(Boolean)
  return questions.filter((question) => {
    const row = byId.get(question.id)
    const scored = scoreCatResponse(question, row)
    return row && !scored.attempted && !scored.error
  }).map((question) => ({ question, row: byId.get(question.id) }))
}

export function evaluateRevisit(question, answer, elapsedMs) {
  const ms = Math.max(0, Math.floor(Number(elapsedMs) || 0))
  const scored = scoreCatResponse(question, { final_status: 'ANSWERED', answer_given: answer })
  return { isCorrect: scored.isCorrect === true, solved: scored.isCorrect === true && ms < REVISIT_LIMIT_MS, elapsedMs: ms }
}

export function buildCatAnalytics(attempts = [], responses = [], papers = []) {
  const paperNames = new Map(papers.map((paper) => [paper.id, paper]))
  const rowsByAttempt = new Map()
  for (const row of responses) {
    if (!rowsByAttempt.has(row.attempt_id)) rowsByAttempt.set(row.attempt_id, [])
    rowsByAttempt.get(row.attempt_id).push(row)
  }
  const topics = new Map()
  const history = []
  const completed = attempts.filter((attempt) => attempt.finished_at)
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at) || a.id.localeCompare(b.id))

  for (const attempt of completed) {
    const rows = rowsByAttempt.get(attempt.id) || []
    const result = buildCatResult(attempt, rows)
    const byId = new Map(rows.map((row) => [row.question_id, row]))
    const daily = new Map()
    for (const item of result.items) {
      if (!item.id || !CAT_SECTIONS.includes(item.section) || !byId.has(item.id)) continue
      const key = `${item.section}:${item.topic}`
      if (!topics.has(key)) topics.set(key, { key, section: item.section, topic: item.topic,
        questions: 0, attempted: 0, correct: 0, timeMs: 0, trend: [],
        bySource: { PYQ: { questions: 0, attempted: 0, correct: 0, timeMs: 0 }, Generated: { questions: 0, attempted: 0, correct: 0, timeMs: 0 } } })
      const group = topics.get(key)
      const origin = item.source || paperNames.get(item.paperId || attempt.paper_id)?.source
      const bucket = origin === 'PYQ' ? group.bySource.PYQ : origin === 'custom' ? group.bySource.Generated : null
      if (!daily.has(key)) daily.set(key, { attempted: 0, correct: 0 })
      const point = daily.get(key)
      group.questions += 1
      group.timeMs += item.timeSpentMs
      if (bucket) { bucket.questions += 1; bucket.timeMs += item.timeSpentMs }
      if (item.attempted) {
        group.attempted += 1
        point.attempted += 1
        if (bucket) bucket.attempted += 1
        if (bucket && item.isCorrect) bucket.correct += 1
        if (item.isCorrect) { group.correct += 1; point.correct += 1 }
      }
    }
    for (const [key, point] of daily) {
      if (point.attempted) topics.get(key).trend.push({ attemptId: attempt.id,
        date: attempt.finished_at, accuracyPercent: point.correct / point.attempted * 100 })
    }
    if (attempt.mode === 'full_mock') {
      const paper = paperNames.get(attempt.paper_id)
      const qaSolved = result.items.filter((item) => item.section === 'QA' && !item.attempted && byId.get(item.id)?.revisit_solved === true).length
      history.push({ attemptId: attempt.id, number: history.length + 1, date: attempt.finished_at,
        source: attempt.runtime_state?.paper?.title || paper?.title || 'CAT mock',
        VARC: result.score.sections.VARC.netMarks, DILR: result.score.sections.DILR.netMarks,
        QA: result.score.sections.QA.netMarks, total: result.score.total.netMarks,
        qaAttempts: result.score.sections.QA.attempted, qaSkippedSolvable: qaSolved,
        keyLesson: attempt.key_lesson || '', accuracyPercent: result.score.total.accuracyPercent })
    }
  }
  const topicRows = [...topics.values()].map((row) => ({ ...row,
    bySource: Object.fromEntries(Object.entries(row.bySource).map(([source, bucket]) => [source, { ...bucket,
      accuracyPercent: bucket.attempted ? bucket.correct / bucket.attempted * 100 : 0,
      averageTimeMs: bucket.questions ? bucket.timeMs / bucket.questions : 0,
    }])),
    accuracyPercent: row.attempted ? row.correct / row.attempted * 100 : 0,
    attemptRatePercent: row.questions ? row.attempted / row.questions * 100 : 0,
    averageTimeMs: row.questions ? row.timeMs / row.questions : 0,
    weakness: (1 - (row.attempted ? row.correct / row.attempted : 0)) *
      (row.questions ? row.timeMs / row.questions : 0),
  })).sort((a, b) => b.weakness - a.weakness || a.key.localeCompare(b.key))
  return { topics: topicRows, history, completedCount: completed.length }
}

function csvCell(value) {
  const text = String(value ?? '')
  const safe = /^[=+@\-\t\r]/.test(text) && !/^-?\d+(?:\.\d+)?$/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

function localDate(value) {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function mockLogCsv(history) {
  const lines = [MOCK_LOG_COLUMNS.join(',')]
  for (const row of history) lines.push([
    row.number, localDate(row.date), row.source, row.VARC, row.DILR, row.QA, row.total,
    row.qaAttempts, row.qaSkippedSolvable, row.keyLesson, row.accuracyPercent.toFixed(1),
  ].map(csvCell).join(','))
  return `${lines.join('\r\n')}\r\n`
}
