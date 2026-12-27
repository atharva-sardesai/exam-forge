import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { createPreloadedBanks } from '../src/data/preloadedBanks.js'

const env = { ...process.env }
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !env[match[1]]) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
  }
}

const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
const secretKey = env.SUPABASE_SECRET_KEY
if (!url || !secretKey) {
  console.error('Set the Supabase project URL and SUPABASE_SECRET_KEY in .env before repairing seed answers.')
  process.exit(1)
}

const supabase = createClient(url, secretKey, { auth: { persistSession: false } })
const banks = createPreloadedBanks()

async function inspect() {
  const { data: exams, error: examsError } = await supabase.from('exams').select('id,name,is_preloaded').eq('is_preloaded', true)
  if (examsError) throw examsError

  const repairs = []
  for (const bank of banks) {
    const matches = exams.filter((exam) => exam.name === bank.name)
    if (matches.length !== 1) throw new Error(`Expected one preloaded exam named "${bank.name}"; found ${matches.length}.`)
    const exam = matches[0]
    const { data: questions, error: questionsError } = await supabase.from('questions')
      .select('id,question_text,options,correct,created_by')
      .eq('exam_id', exam.id)
      .is('created_by', null)
    if (questionsError) throw questionsError
    if (questions.length !== bank.questions.length) {
      throw new Error(`${bank.name}: expected ${bank.questions.length} system questions; found ${questions.length}.`)
    }

    const byText = new Map(questions.map((question) => [question.question_text, question]))
    if (byText.size !== questions.length) throw new Error(`${bank.name}: duplicate question text; repair stopped.`)

    for (const expected of bank.questions) {
      const current = byText.get(expected.question)
      if (!current) throw new Error(`${bank.name}: an expected question is missing; repair stopped.`)
      const expectedAnswer = expected.options[expected.correct[0]]
      const currentAnswer = current.options?.[current.correct?.[0]]
      const sameOptions = JSON.stringify([...current.options].sort()) === JSON.stringify([...expected.options].sort())
      if (!sameOptions || currentAnswer !== expectedAnswer) {
        throw new Error(`${bank.name}: a question differs from the seeded answer or options; repair stopped.`)
      }
      if (JSON.stringify(current.options) !== JSON.stringify(expected.options) || JSON.stringify(current.correct) !== JSON.stringify(expected.correct)) {
        repairs.push({ id: current.id, examId: exam.id, options: expected.options, correct: expected.correct })
      }
    }
  }
  return repairs
}

async function main() {
  const repairs = await inspect()
  console.log(`Preflight passed: ${banks.length} preloaded banks, ${repairs.length} questions need answer-position repair.`)
  if (!process.argv.includes('--apply')) {
    console.log('Dry run only. Pass --apply to update these questions in place.')
    return
  }

  for (let start = 0; start < repairs.length; start += 8) {
    await Promise.all(repairs.slice(start, start + 8).map(async (repair) => {
      const { data, error } = await supabase.from('questions')
        .update({ options: repair.options, correct: repair.correct })
        .eq('id', repair.id)
        .eq('exam_id', repair.examId)
        .is('created_by', null)
        .select('id')
        .single()
      if (error || !data) throw error || new Error(`Question ${repair.id} was not updated.`)
    }))
  }

  const remaining = await inspect()
  if (remaining.length) throw new Error(`${remaining.length} questions still need repair. Rerun this command.`)
  console.log(`Verified: ${repairs.length} questions updated in place; custom exams, notes, and question IDs were preserved.`)
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
