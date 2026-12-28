export const CAT_TOPICS = Object.freeze({
  QA: Object.freeze([
    'Percentages', 'Profit-Loss-Discount', 'Ratio-Proportion', 'Averages',
    'Mixtures-Alligation', 'SI-CI', 'Time-Work', 'Time-Speed-Distance',
    'Linear-Quadratic Equations', 'Inequalities-Modulus', 'Functions-Graphs',
    'Logs-Surds-Indices', 'Progressions', 'Number System', 'Geometry',
    'Mensuration', 'Coordinate Geometry', 'P&C', 'Probability', 'Set Theory',
    'Maxima-Minima',
  ]),
  DILR: Object.freeze([
    'Tables-Charts', 'Arrangements', 'Distribution-Matching', 'Scheduling',
    'Games-Tournaments', 'Venn', 'Routes-Networks', 'Quant-based LR',
    'Truth-Liars', 'Other',
  ]),
  VARC: Object.freeze([
    'RC', 'Para-jumble', 'Odd sentence out', 'Para summary',
    'Sentence placement / Fill-in',
  ]),
})

function distance(left, right) {
  const a = left.toLowerCase()
  const b = right.toLowerCase()
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]
}

export function closestCatTopic(section, value) {
  const choices = CAT_TOPICS[section] || []
  if (!choices.length) return null
  return [...choices].sort((a, b) => distance(value, a) - distance(value, b) || a.localeCompare(b))[0]
}
