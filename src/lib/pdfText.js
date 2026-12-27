const decoder = new TextDecoder('latin1')

function decodePdfString(value) {
  return value
    .replace(/\\([nrtbf()\\])/g, (_, char) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' })[char] || char)
    .replace(/\\([0-7]{1,3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)))
}

function textFromOperators(raw) {
  const blocks = raw.match(/BT[\s\S]*?ET/g) || []
  return blocks
    .flatMap((block) => block.match(/\((?:\\.|[^\\()])*\)/g) || [])
    .map((token) => decodePdfString(token.slice(1, -1)))
    .join('\n')
}

export async function extractPdfText(buffer) {
  const bytes = new Uint8Array(buffer)
  const raw = decoder.decode(bytes)
  const streams = [raw]
  const marker = /\bstream\r?\n/g

  for (const match of raw.matchAll(marker)) {
    const start = match.index + match[0].length
    const dictionaryEnd = raw.lastIndexOf('>>', match.index)
    const dictionaryStart = raw.lastIndexOf('<<', dictionaryEnd)
    const dictionary = raw.slice(dictionaryStart, dictionaryEnd + 2)
    if (!/\/FlateDecode\b/.test(dictionary)) continue

    const endMarker = raw.indexOf('endstream', start)
    if (endMarker < 0) continue
    const declaredLength = Number(dictionary.match(/\/Length\s+(\d+)\s*(?:\/|>>)/)?.[1])
    const candidates = Number.isFinite(declaredLength) && declaredLength > 0
      ? [start + declaredLength, endMarker]
      : [endMarker]

    for (const end of candidates) {
      try {
        const compressed = bytes.subarray(start, end)
        const inflated = await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
        streams.push(decoder.decode(inflated))
        break
      } catch { /* unsupported or malformed stream */ }
    }
  }

  return streams.map(textFromOperators).filter(Boolean).join('\n')
    .split('')
    .map((char) => {
      const code = char.charCodeAt(0)
      return code < 32 && char !== '\n' && char !== '\r' && char !== '\t' ? ' ' : char
    })
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
