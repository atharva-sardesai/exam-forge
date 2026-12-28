import { CAT_SECTIONS } from './scoring.js'

const markerPattern = /\[(?:FIGURE NEEDED|UNREADABLE)[^\]]*\]/gi
const figurePattern = /^(VARC|DILR|QA)-Q(\d+)(?:-(\d+))?\.(png|jpe?g)$/i

export function partTitle(title) {
  const match = String(title || '').match(/^(.*?)\s+\(Part\s+(\d+)\)$/i)
  return match ? { base: match[1].trim(), number: Number(match[2]) } : { base: String(title || '').trim(), number: 1 }
}

export function mergeCatParts(parts) {
  if (!parts.length) throw new Error('No paper files to merge')
  const ordered = [...parts].sort((a, b) => partTitle(a.data?.paper?.title).number - partTitle(b.data?.paper?.title).number)
  const baseTitle = partTitle(ordered[0].data?.paper?.title).base
  if (!ordered[0].data?.paper || !baseTitle) throw new Error('Paper title is required')
  if (partTitle(ordered[0].data?.paper?.title).number !== 1) throw new Error(`Part 1 is missing for "${baseTitle}"`)
  const seen = new Set()
  const combined = structuredClone(ordered[0].data)
  combined.paper.title = baseTitle
  combined.stimuli = []
  combined.questions = []
  const maxOrder = Object.fromEntries(CAT_SECTIONS.map((section) => [section, 0]))
  for (const part of ordered) {
    const { base, number } = partTitle(part.data?.paper?.title)
    if (base !== baseTitle || seen.has(number)) throw new Error(`Duplicate or mismatched part in "${part.file}"`)
    seen.add(number)
    if (part.data.version !== combined.version ||
      ['source', 'year', 'slot', 'section_time_seconds'].some((key) =>
        part.data.paper[key] != null && combined.paper[key] != null && part.data.paper[key] !== combined.paper[key])) {
      throw new Error(`Paper metadata differs in "${part.file}"`)
    }
    if (!Array.isArray(part.data.stimuli) || !Array.isArray(part.data.questions)) {
      throw new Error(`Stimuli and questions must be arrays in "${part.file}"`)
    }
    const localRefs = new Set(part.data.stimuli.map((item) => item?.ref).filter(Boolean))
    const starts = Object.fromEntries(CAT_SECTIONS.map((section) => [section,
      Math.min(...part.data.questions.filter((item) => item?.section === section).map((item) => item.order_in_section))]))
    const offsets = Object.fromEntries(CAT_SECTIONS.map((section) => [section,
      number > 1 && Number.isFinite(starts[section]) && starts[section] <= maxOrder[section] ? maxOrder[section] : 0]))
    const prefix = number === 1 ? '' : `part${number}:`
    combined.stimuli.push(...part.data.stimuli.map((item) => ({ ...item, ref: `${prefix}${item.ref}` })))
    for (const item of part.data.questions) {
      const order = Number.isInteger(item?.order_in_section) ? item.order_in_section + (offsets[item.section] || 0) : item?.order_in_section
      combined.questions.push({ ...item, order_in_section: order,
        stimulus_ref: item?.stimulus_ref && localRefs.has(item.stimulus_ref) ? `${prefix}${item.stimulus_ref}` : item?.stimulus_ref })
      if (Number.isInteger(order) && CAT_SECTIONS.includes(item.section)) maxOrder[item.section] = Math.max(maxOrder[item.section], order)
    }
  }
  return combined
}

export function planCatFigures(value, files) {
  const attachments = []
  const unmatched = []
  for (const file of files) {
    const match = file.match(figurePattern)
    if (!match) {
      unmatched.push({ file, reason: 'Use SECTION-Qn.png or SECTION-Qfrom-to.png (jpg/jpeg also accepted)' })
      continue
    }
    const section = match[1].toUpperCase()
    const from = Number(match[2])
    const to = match[3] ? Number(match[3]) : from
    const selected = value.questions.filter((question) => question.section === section &&
      question.order_in_section >= from && question.order_in_section <= to)
    if (from < 1 || to < from || selected.length !== to - from + 1) {
      unmatched.push({ file, reason: 'No complete question range matches this filename' })
      continue
    }
    const stimulusIds = new Set(selected.map((question) => question.stimulus_id).filter(Boolean))
    if (to > from && (stimulusIds.size !== 1 || selected.some((question) => !question.stimulus_id))) {
      unmatched.push({ file, reason: 'A range must belong to one shared passage or set' })
      continue
    }
    const targetType = to > from ? 'stimulus' : 'question'
    attachments.push({ file, section, from, to, targetType,
      targetId: to > from ? [...stimulusIds][0] : selected[0].id })
  }
  return { attachments, unmatched }
}

export function attachCatFigure(value, attachment, url) {
  const rows = attachment.targetType === 'stimulus' ? value.stimuli : value.questions
  const target = rows.find((row) => row.id === attachment.targetId)
  if (!target) throw new Error(`Figure target vanished: ${attachment.file}`)
  target.image_urls = [...(target.image_urls || []), url]
  const field = attachment.targetType === 'stimulus' ? 'body_md' : 'stem_md'
  target[field] = target[field].replace(/\[FIGURE NEEDED[^\]]*\]/gi, '').replace(/\n{3,}/g, '\n\n').trim()
}

export function remainingCatMarkers(value) {
  const result = []
  const orders = (stimulusId) => value.questions.filter((question) => question.stimulus_id === stimulusId)
    .map((question) => `${question.section} Q${question.order_in_section}`)
  for (const stimulus of value.stimuli) {
    const markers = stimulus.body_md.match(markerPattern) || []
    for (const marker of markers) result.push({ location: orders(stimulus.id).join(', ') || `${stimulus.section} stimulus`, marker })
  }
  for (const question of value.questions) {
    const markers = `${question.stem_md}\n${question.solution_md || ''}`.match(markerPattern) || []
    for (const marker of markers) result.push({ location: `${question.section} Q${question.order_in_section}`, marker })
  }
  return result
}
