import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { validateCatImport } from '../src/cat/import.js'

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
}

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
if (!url || !secret) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SECRET_KEY before seeding the CAT sample.')
  process.exit(1)
}

const client = createClient(url, secret, { auth: { persistSession: false } })
const sample = JSON.parse(readFileSync(new URL('./sample-cat-paper.json', import.meta.url), 'utf8'))
const paperId = 'c4a7c4a7-0000-4000-8000-000000000001'
let nextId = 1000
const makeId = () => `c4a7c4a7-0000-4000-8000-${String(++nextId).padStart(12, '0')}`

async function seed() {
  const { data: existing, error: lookupError } = await client.from('cat_papers').select('id').eq('title', sample.paper.title).limit(1)
  if (lookupError) throw lookupError
  if (existing.length) {
    console.log('CAT dummy paper already exists; left it unchanged.')
    return
  }
  const { data: topicRows, error: topicError } = await client.from('cat_topics').select('section,name')
  if (topicError) throw topicError
  const { value, errors } = validateCatImport(sample, topicRows, makeId)
  if (errors.length) throw new Error(`Sample validation failed: ${errors.map((item) => `${item.path}: ${item.message}`).join('; ')}`)

  const { error: paperError } = await client.from('cat_papers').insert({ id: paperId, ...value.paper })
  if (paperError) throw paperError
  try {
    const { error: stimulusError } = await client.from('cat_stimuli').insert(value.stimuli.map((item) => ({ ...item, paper_id: paperId })))
    if (stimulusError) throw stimulusError
    const { error: questionError } = await client.from('cat_questions').insert(value.questions.map((item) => ({ ...item, paper_id: paperId })))
    if (questionError) throw questionError
  } catch (cause) {
    await client.from('cat_questions').delete().eq('paper_id', paperId)
    await client.from('cat_stimuli').delete().eq('paper_id', paperId)
    await client.from('cat_papers').delete().eq('id', paperId)
    throw cause
  }
  console.log('Seeded the original CAT dummy paper: 5 VARC, 5 DILR, 5 QA.')
}

seed().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
