import { useEffect, useState } from 'react'
import { ArrowLeft, Clock3, RotateCcw } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { evaluateRevisit, reviewCandidates, REVISIT_LIMIT_MS } from './analytics.js'
import { formatElapsedMs } from './results.js'
import CatMarkdown from './CatMarkdown.jsx'

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:opacity-40'
const primary = `${button} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const panel = 'rounded border border-white/10 bg-[#1a1d27]'

function correctLabel(question) {
  if (question.qtype === 'MCQ') return `${String.fromCharCode(65 + question.correct_option)}. ${question.options?.[question.correct_option] || ''}`
  return question.correct_tita
}

export default function CatRevisit() {
  const { attemptId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', attempt: null, rows: [] })
  const [answer, setAnswer] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_attempts').select('id,finished_at,runtime_state').eq('id', attemptId).single(),
      supabase.from('cat_responses').select('*').eq('attempt_id', attemptId),
    ]).then(([attempt, rows]) => {
      if (alive) setState({ loading: false, error: attempt.error?.message || rows.error?.message || '', attempt: attempt.data, rows: rows.data || [] })
    }).catch((error) => { if (alive) setState({ loading: false, error: error.message, attempt: null, rows: [] }) })
    return () => { alive = false }
  }, [attemptId, refresh])
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  const candidates = reviewCandidates(state.attempt, state.rows)
  const index = Math.max(0, candidates.findIndex((item) => item.question.id === searchParams.get('question')))
  const current = candidates[Math.min(index, candidates.length - 1)]
  const question = current?.question
  const row = current?.row
  const completed = Boolean(row?.revisit_completed_at || row?.revisit_solved != null)
  const elapsedMs = row?.revisit_started_at ? Math.max(0, now - Date.parse(row.revisit_started_at)) : 0
  const solved = candidates.filter((item) => item.row.revisit_solved === true).length
  const qaSolved = candidates.filter((item) => item.question.section === 'QA' && item.row.revisit_solved === true).length
  const stimulus = question?.stimulus_id ? state.attempt?.runtime_state?.stimuli?.find((item) => item.id === question.stimulus_id) : null
  const answerReady = question?.qtype === 'TITA' ? typeof answer === 'string' && Boolean(answer.trim()) : answer !== null
  const replaceRow = (updated) => setState((currentState) => ({ ...currentState,
    rows: currentState.rows.map((item) => item.question_id === updated.question_id ? updated : item) }))
  const select = (position) => { setSearchParams({ question: candidates[position].question.id }, { replace: true, preventScrollReset: true }); setAnswer(null); setActionError('') }

  const start = async () => {
    if (!row || completed) return
    setBusy(true); setActionError('')
    const { data, error } = await supabase.from('cat_responses')
      .update({ revisit_started_at: new Date().toISOString() })
      .eq('attempt_id', attemptId).eq('question_id', question.id)
      .is('revisit_started_at', null).select('*')
    setBusy(false)
    if (error) setActionError(error.message)
    else if (data?.[0]) replaceRow(data[0])
    else setRefresh((value) => value + 1)
  }
  const submit = async () => {
    if (!row?.revisit_started_at || completed || !answerReady) return
    const completedAt = new Date()
    const elapsed = completedAt.getTime() - Date.parse(row.revisit_started_at)
    const submittedAnswer = question.qtype === 'TITA' ? answer.trim() : answer
    const evaluation = evaluateRevisit(question, submittedAnswer, elapsed)
    setBusy(true); setActionError('')
    const { data, error } = await supabase.from('cat_responses').update({
      revisit_answer_given: submittedAnswer, revisit_time_ms: evaluation.elapsedMs,
      revisit_solved: evaluation.solved, revisit_completed_at: completedAt.toISOString(),
    }).eq('attempt_id', attemptId).eq('question_id', question.id)
      .is('revisit_completed_at', null).select('*')
    setBusy(false)
    if (error) setActionError(error.message)
    else if (data?.[0]) replaceRow(data[0])
    else setRefresh((value) => value + 1)
  }

  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3"><Link to={`/cat/results/${attemptId}`} className={button}><ArrowLeft size={16} /> Results</Link><h1 className="text-xl font-bold">Skipped Question Review</h1></div></header>
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      {state.loading ? <p className="text-slate-400">Loading review...</p> : null}
      {state.error || actionError ? <div role="alert" className="flex flex-wrap justify-between gap-3 rounded border border-red-500/40 bg-red-950/30 p-4 text-red-200"><span>{actionError || state.error}</span><button type="button" className={button} onClick={() => setRefresh((value) => value + 1)}><RotateCcw size={16} /> Retry</button></div> : null}
      {!state.loading && !state.error && !state.attempt?.finished_at ? <p className="text-slate-400">Finish the attempt before reviewing skipped questions.</p> : null}
      {state.attempt?.finished_at ? <>
        <div className="flex flex-wrap items-baseline justify-between gap-3"><div><h2 className="text-lg font-semibold">{state.attempt.runtime_state?.paper?.title || 'CAT attempt'}</h2><p className="text-sm text-slate-400">The original answers and score stay unchanged. Time starts when you open each skipped question.</p></div><div className="text-sm text-blue-200">Skipped but solvable: <strong>{solved}</strong> · +{solved * 3} left on the table <span className="text-slate-400">(QA {qaSolved})</span></div></div>
        {!candidates.length ? <div className="border-t border-white/10 py-12 text-center text-slate-400">No skipped questions to review.</div> : <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]"><aside className={`${panel} h-fit max-h-[70vh] overflow-auto p-2`}><div className="px-2 py-2 text-xs text-slate-400">{candidates.filter((item) => item.row.revisit_completed_at || item.row.revisit_solved != null).length} / {candidates.length} reviewed</div>{candidates.map((item, position) => <button key={item.question.id} type="button" className={`mb-1 w-full border-l-4 px-3 py-3 text-left text-sm hover:bg-white/5 ${position === index ? 'border-blue-500 bg-blue-950/30' : 'border-transparent'}`} onClick={() => select(position)}><span className="block font-semibold">{item.question.section} {item.question.order_in_section}</span><span className="text-xs text-slate-400">{item.row.revisit_solved === true ? 'Solved under 2:00' : item.row.revisit_completed_at || item.row.revisit_solved != null ? 'Reviewed' : item.row.revisit_started_at ? 'In progress' : 'Not reviewed'}</span></button>)}</aside>
          {question ? <section className={`${panel} min-w-0 space-y-5 p-5`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{question.section} · Question {question.order_in_section}</h3><p className="text-xs text-slate-400">{question.topic || 'Uncategorized'}</p></div>{row.revisit_started_at ? <span className={`flex items-center gap-2 font-mono text-lg tabular-nums ${elapsedMs >= REVISIT_LIMIT_MS ? 'text-red-300' : elapsedMs >= 90_000 ? 'text-amber-300' : 'text-slate-100'}`}><Clock3 size={17} /> {formatElapsedMs(completed ? row.revisit_time_ms : elapsedMs)}</span> : null}</div>
            {stimulus ? <div className="border-b border-white/10 pb-4"><h4 className="mb-2 font-semibold text-blue-200">{stimulus.title || 'Passage / Set'}</h4><CatMarkdown>{stimulus.body_md}</CatMarkdown>{stimulus.image_urls?.map((url) => <img key={url} src={url} alt="Passage illustration" className="mt-3 max-h-80 max-w-full object-contain" />)}</div> : null}
            <CatMarkdown>{question.stem_md}</CatMarkdown>{question.image_urls?.map((url) => <img key={url} src={url} alt="Question illustration" className="max-h-80 max-w-full object-contain" />)}
            {!row.revisit_started_at && !completed ? <button type="button" className={primary} disabled={busy} onClick={start}>Start stopwatch</button> : null}
            {row.revisit_started_at && !completed ? <><div className="space-y-2">{question.qtype === 'MCQ' ? question.options?.map((option, optionIndex) => <label key={optionIndex} className="flex cursor-pointer items-start gap-3 rounded border border-white/10 p-3 hover:bg-white/5"><input type="radio" name={`revisit-${question.id}`} checked={answer === optionIndex} onChange={() => setAnswer(optionIndex)} className="mt-1 accent-blue-500" /><span className="text-slate-400">{String.fromCharCode(65 + optionIndex)}.</span><CatMarkdown className="min-w-0 flex-1 [&_p]:!my-0">{option}</CatMarkdown></label>) : <label className="block text-sm text-slate-300">Your answer<input aria-label="Review answer" className="mt-2 w-full max-w-sm rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100" value={answer ?? ''} onChange={(event) => setAnswer(event.target.value)} /></label>}</div><button type="button" className={primary} disabled={busy || !answerReady} onClick={submit}>Submit review answer</button></> : null}
            {completed ? <div className="space-y-2 border-t border-white/10 pt-4"><p className={`font-semibold ${row.revisit_solved ? 'text-emerald-300' : 'text-slate-300'}`}>{row.revisit_solved ? 'Solved under 2:00 · +3 left on the table' : 'Reviewed · not counted as solvable under 2:00'}</p><p className="text-sm text-slate-300">Your review answer: {row.revisit_answer_given == null ? 'Not recorded' : question.qtype === 'MCQ' ? `${String.fromCharCode(65 + Number(row.revisit_answer_given))}. ${question.options?.[Number(row.revisit_answer_given)] || ''}` : String(row.revisit_answer_given)}</p><p className="text-sm text-slate-300">Correct answer: {correctLabel(question)}</p>{question.solution_md ? <CatMarkdown>{question.solution_md}</CatMarkdown> : null}{index < candidates.length - 1 ? <button type="button" className={`${button} mt-3`} onClick={() => select(index + 1)}>Next skipped question</button> : null}</div> : null}
          </section> : null}</div>}
      </> : null}
    </main>
  </div>
}
