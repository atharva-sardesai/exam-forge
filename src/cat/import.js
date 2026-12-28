import { CAT_SECTIONS, normalizeTitaAnswer } from './scoring.js'
import { CAT_TOPICS, closestCatTopic } from './topics.js'

const kinds = { VARC: ['RC_PASSAGE', 'VA_PASSAGE'], DILR: ['DILR_SET'] }
const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value)
const trimmed = (value) => typeof value === 'string' ? value.trim() : ''

export function validateCatImport(raw, topicRows = [], makeId = () => crypto.randomUUID()) {
  const errors = []
  const fail = (path, message) => errors.push({ path, message })
  if (!isRecord(raw)) return { value: null, errors: [{ path: '$', message: 'Expected a JSON object' }] }
  if (raw.version !== 1) fail('version', 'Expected version 1')
  const paperRaw = isRecord(raw.paper) ? raw.paper : {}
  if (!isRecord(raw.paper)) fail('paper', 'Expected a paper object')
  const title = trimmed(paperRaw.title)
  if (!title) fail('paper.title', 'Title is required')
  const source = paperRaw.source || 'custom'
  if (!['PYQ', 'custom'].includes(source)) fail('paper.source', 'Use PYQ or custom')
  if (paperRaw.year != null && (!Number.isInteger(paperRaw.year) || paperRaw.year < 1990 || paperRaw.year > 2100)) fail('paper.year', 'Year must be 1990–2100')
  if (paperRaw.slot != null && (!Number.isInteger(paperRaw.slot) || paperRaw.slot < 1 || paperRaw.slot > 3)) fail('paper.slot', 'Slot must be 1–3')
  const duration = paperRaw.section_time_seconds ?? 2400
  if (!Number.isInteger(duration) || duration < 1 || duration > 86400) fail('paper.section_time_seconds', 'Use 1–86400 seconds')
  if (paperRaw.reserve_for_mocks != null && typeof paperRaw.reserve_for_mocks !== 'boolean') fail('paper.reserve_for_mocks', 'Use true or false')

  const rawStimuli = Array.isArray(raw.stimuli) ? raw.stimuli : []
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : []
  if (!Array.isArray(raw.stimuli)) fail('stimuli', 'Expected an array')
  if (!Array.isArray(raw.questions) || !raw.questions.length) fail('questions', 'Expected a nonempty array')
  const installedTopics = new Set(topicRows.map((item) => `${item.section}:${item.name}`))
  const topic = (section, value, path) => {
    const name = trimmed(value)
    if (name && !CAT_TOPICS[section]?.includes(name)) {
      const closest = closestCatTopic(section, name)
      fail(path, `Unknown ${section} topic "${name}"${closest ? `; closest valid topic: "${closest}"` : ''}`)
    } else if (name && installedTopics.size && !installedTopics.has(`${section}:${name}`)) {
      fail(path, `Topic "${name}" is valid but missing from the database taxonomy; apply the latest CAT migration`)
    }
    return name || null
  }
  const url = (value, path) => {
    if (!value) return null
    if (typeof value !== 'string') { fail(path, 'Expected an HTTPS URL'); return null }
    try {
      const parsed = new URL(value)
      if (parsed.protocol === 'https:') return parsed.toString()
    } catch { /* invalid URL */ }
    fail(path, 'Expected an HTTPS URL')
    return null
  }
  const images = (value, path) => {
    if (value == null) return []
    if (!Array.isArray(value)) { fail(path, 'Expected an array of HTTPS URLs'); return [] }
    return value.map((item, index) => url(item, `${path}[${index}]`)).filter(Boolean)
  }
  const difficulty = (value, path) => {
    if (value == null) return null
    if (!Number.isInteger(value) || value < 1 || value > 3) fail(path, 'Difficulty must be 1, 2, or 3')
    return value
  }

  const references = new Map()
  const stimuli = rawStimuli.map((sourceRow, index) => {
    const path = `stimuli[${index}]`
    const row = isRecord(sourceRow) ? sourceRow : {}
    if (!isRecord(sourceRow)) fail(path, 'Expected an object')
    const ref = trimmed(row.ref)
    if (!ref) fail(`${path}.ref`, 'Reference is required')
    else if (references.has(ref)) fail(`${path}.ref`, 'Duplicate reference')
    const section = row.section
    if (!['VARC', 'DILR'].includes(section)) fail(`${path}.section`, 'Use VARC or DILR')
    if (!kinds[section]?.includes(row.kind)) fail(`${path}.kind`, 'Kind does not match section')
    if (!trimmed(row.body_md)) fail(`${path}.body_md`, 'Passage or set text is required')
    const id = makeId()
    if (ref) references.set(ref, { id, section })
    return {
      id, section, kind: row.kind, title: trimmed(row.title), body_md: trimmed(row.body_md),
      image_urls: images(row.image_urls, `${path}.image_urls`),
      topic: topic(section, row.topic, `${path}.topic`),
      difficulty: difficulty(row.difficulty, `${path}.difficulty`),
    }
  })

  const positions = new Set()
  const questions = rawQuestions.map((sourceRow, index) => {
    const path = `questions[${index}]`
    const row = isRecord(sourceRow) ? sourceRow : {}
    if (!isRecord(sourceRow)) fail(path, 'Expected an object')
    const section = row.section
    if (!CAT_SECTIONS.includes(section)) fail(`${path}.section`, 'Use VARC, DILR, or QA')
    const order = row.order_in_section
    if (!Number.isInteger(order) || order < 1) fail(`${path}.order_in_section`, 'Use a positive integer')
    const position = `${section}:${order}`
    if (positions.has(position)) fail(`${path}.order_in_section`, 'Duplicate order in section')
    positions.add(position)
    const stem = trimmed(row.stem_md)
    if (!stem) fail(`${path}.stem_md`, 'Question text is required')
    const ref = trimmed(row.stimulus_ref)
    const linked = ref ? references.get(ref) : null
    if (ref && !linked) fail(`${path}.stimulus_ref`, 'No stimulus has this reference')
    if (linked && linked.section !== section) fail(`${path}.stimulus_ref`, 'Stimulus belongs to another section')
    if (!['MCQ', 'TITA'].includes(row.qtype)) fail(`${path}.qtype`, 'Use MCQ or TITA')
    const normalized = {
      id: makeId(), section, order_in_section: order, stimulus_id: linked?.id || null,
      qtype: row.qtype, stem_md: stem, image_urls: images(row.image_urls, `${path}.image_urls`),
      topic: topic(section, row.topic, `${path}.topic`),
      subtopic: trimmed(row.subtopic) || null,
      difficulty: difficulty(row.difficulty, `${path}.difficulty`),
      solution_md: trimmed(row.solution_md) || null,
      solution_video_url: url(row.solution_video_url, `${path}.solution_video_url`),
      source_note: trimmed(row.source_note) || null,
    }
    if (row.qtype === 'MCQ') {
      if (!Array.isArray(row.options) || row.options.length !== 4 ||
        row.options.some((option) => !trimmed(option))) fail(`${path}.options`, 'MCQ needs four nonempty options')
      if (!Number.isInteger(row.correct_option) || row.correct_option < 0 || row.correct_option > 3) fail(`${path}.correct_option`, 'Use an option index from 0 to 3')
      if (row.correct_tita != null || (Array.isArray(row.tita_alternatives) && row.tita_alternatives.length)) fail(path, 'MCQ cannot include TITA answers')
      normalized.options = Array.isArray(row.options) ? row.options.map(trimmed) : []
      normalized.correct_option = row.correct_option
      normalized.tita_alternatives = []
    }
    if (row.qtype === 'TITA') {
      if (row.options != null || row.correct_option != null) fail(path, 'TITA cannot include MCQ options or index')
      if (typeof row.correct_tita !== 'string' || !normalizeTitaAnswer(row.correct_tita, section)) fail(`${path}.correct_tita`, 'Valid TITA answer string is required')
      if (row.tita_alternatives != null && (!Array.isArray(row.tita_alternatives) ||
        row.tita_alternatives.some((answer) => typeof answer !== 'string' || !normalizeTitaAnswer(answer, section)))) {
        fail(`${path}.tita_alternatives`, 'Expected valid TITA answer strings')
      }
      normalized.correct_tita = trimmed(row.correct_tita)
      normalized.tita_alternatives = Array.isArray(row.tita_alternatives) ? row.tita_alternatives.map(trimmed) : []
    }
    return normalized
  })

  return {
    value: errors.length ? null : {
      paper: { title, source, year: paperRaw.year ?? null, slot: paperRaw.slot ?? null,
        section_time_seconds: duration, reserve_for_mocks: paperRaw.reserve_for_mocks ?? false },
      stimuli, questions,
    },
    errors,
  }
}
