import assert from 'node:assert/strict'
import test from 'node:test'
import { deflateSync } from 'node:zlib'
import { extractPdfText } from '../src/lib/pdfText.js'

function arrayBuffer(bytes) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

test('extracts uncompressed PDF text operators', async () => {
  const pdf = Buffer.from('%PDF-1.4\nBT (Hello world) Tj ET', 'latin1')
  assert.equal(await extractPdfText(arrayBuffer(pdf)), 'Hello world')
})

test('extracts Flate-compressed PDF text streams', async () => {
  const compressed = deflateSync(Buffer.from('BT (Compressed notes) Tj ET', 'latin1'))
  const pdf = Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj', 'latin1'),
  ])
  assert.equal(await extractPdfText(arrayBuffer(pdf)), 'Compressed notes')
})
