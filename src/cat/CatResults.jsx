import { useEffect, useState } from 'react'
import { ArrowLeft, BarChart3, BookOpen, Clock3, ListFilter, RotateCcw, Save } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { CAT_SECTIONS } from './scoring.js'
import { buildCatResult, buildSlowLog, formatElapsedMs } from './results.js'
import CatMarkdown from './CatMarkdown.jsx'
import { PRACTICE_MODES } from './practice.js'
import { loadCatPages } from './data.js'
import { reviewCandidates } from './analytics.js'

const panel = 'rounded-lg border border-white/10 bg-[#1a1d27]'
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151]'
const bandStyle = {
  green: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  orange: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  red: 'border-red-500/40 bg-red-500/10 text-red-300',
}

function Frame({ title, children, back = '/cat', backLabel = 'CAT papers', extra }) {
  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Link to={back} className={button}><ArrowLeft size={16} /> {backLabel}</Link><h1 className="text-xl font-bold">{title}</h1></div>{extra}</div></header>
    <main className="mx-auto max-w-6xl space-y-7 px-4 py-6">{children}</main>
  </div>
}

function Problem({ message, retry }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"><span>{message}</span>{retry ? <button type="button" className={button} onClick={retry}><RotateCcw size={16} /> Retry</button> : null}</div>
}

function Stat({ label, value }) {
  return <div className="min-w-0"><dt className="text-xs text-slate-400">{label}</dt><dd className="mt-0.5 font-semibold tabular-nums text-slate-100">{value}</dd></div>
}

function ScoreCard({ label, summary, total = false }) {
  return <div className={`${panel} p-4 ${total ? 'border-blue-500/50' : ''}`}>
    <div className="flex items-baseline justify-between gap-2"><h3 className="font-semibold text-blue-200">{label}</h3><span className="text-2xl font-bold tabular-nums">{summary.netMarks}<span className="ml-1 text-xs font-normal text-slate-400">/ {summary.maxMarks}</span></span></div>
    <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-4">
      <Stat label="Attempted" value={`${summary.attempted} / ${summary.questions}`} />
      <Stat label="Correct" value={summary.correct} />
      <Stat label="Wrong" value={summary.wrong} />
      <Stat label="Accuracy" value={`${summary.accuracyPercent.toFixed(1)}%`} />
      <Stat label="Unattempted" value={summary.unattempted} />
      <Stat label="Time used" value={formatElapsedMs(summary.timeUsedMs)} />
    </dl>
  </div>
}

function TimeBadge({ band, ms }) {
  return <span className={`inline-flex min-w-[60px] justify-center rounded border px-2 py-1 font-mono text-xs font-semibold tabular-nums ${bandStyle[band]}`}>{formatElapsedMs(ms)}</span>
}

function resultLabel(item) {
  if (!item.attempted) return 'Not attempted'
  return item.isCorrect ? 'Correct' : 'Wrong'
}

function AnswerDisplay({ item, answer }) {
  if (answer == null || answer === '') return <span className="text-slate-400">None</span>
  if (item.qtype === 'MCQ' && Number.isInteger(answer) && answer >= 0 && answer < 4) {
    return <div className="flex min-w-0 items-start gap-2"><strong>{`${String.fromCharCode(65 + answer)}. `}</strong><CatMarkdown className="min-w-0 [&_p]:!my-0">{item.options?.[answer] || ''}</CatMarkdown></div>
  }
  return <span className="break-words font-mono">{String(answer)}</span>
}

function visitsLabel(count) {
  return `${count} ${count === 1 ? 'visit' : 'visits'}`
}

export function CatResultsPage() {
  const { attemptId } = useParams()
  const location = useLocation()
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', attempt: null, rows: [] })
  const [lesson, setLesson] = useState('')
  const [lessonBusy, setLessonBusy] = useState(false)
  const [lessonMessage, setLessonMessage] = useState('')
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_attempts').select('id,paper_id,started_at,finished_at,mode,runtime_state,section_scores,total_score,key_lesson').eq('id', attemptId).single(),
      supabase.from('cat_responses').select('*').eq('attempt_id', attemptId),
    ]).then(([attempt, responses]) => {
      if (!alive) return
      setState({ loading: false, error: attempt.error?.message || responses.error?.message || '', attempt: attempt.data, rows: responses.data || [] })
    }).catch((error) => { if (alive) setState({ loading: false, error: error.message, attempt: null, rows: [] }) })
    return () => { alive = false }
  }, [attemptId, refresh])

  const attempt = state.attempt
  useEffect(() => { setLesson(attempt?.key_lesson || '') }, [attempt])
  const result = attempt?.finished_at ? buildCatResult(attempt, state.rows) : null
  const skipped = reviewCandidates(attempt, state.rows)
  const skippedSolved = skipped.filter((item) => item.row.revisit_solved === true).length
  const expectedCount = attempt?.runtime_state?.questions?.length || 0
  const shownSections = attempt?.runtime_state?.sectionOrder || CAT_SECTIONS
  const modeLabel = attempt?.mode === 'full_mock' ? 'Full Mock' : PRACTICE_MODES[attempt?.mode] || 'CAT Practice'
  const saveLesson = async () => {
    setLessonBusy(true); setLessonMessage('')
    const { data, error } = await supabase.from('cat_attempts').update({ key_lesson: lesson.trim() })
      .eq('id', attemptId).select('id,key_lesson').single()
    setLessonBusy(false)
    if (error) setLessonMessage(error.message)
    else { setState((current) => ({ ...current, attempt: { ...current.attempt, key_lesson: data.key_lesson } })); setLessonMessage('Lesson saved.') }
  }
  useEffect(() => {
    if (!result || !location.hash) return
    let id
    try { id = decodeURIComponent(location.hash.slice(1)) } catch { return }
    const target = document.getElementById(id)
    if (target?.tagName === 'DETAILS') {
      target.open = true
      target.scrollIntoView({ block: 'start' })
    }
  }, [result, location.hash])
  return <Frame title="CAT Results" extra={<div className="flex flex-wrap gap-2"><Link to="/cat/analytics" className={button}><BarChart3 size={16} /> Analytics</Link><Link to="/cat/slow-log" className={button}><Clock3 size={16} /> Slow Log</Link></div>}>
    {state.loading ? <p className="text-slate-400">Loading results...</p> : null}
    {state.error ? <Problem message={state.error} retry={() => setRefresh((value) => value + 1)} /> : null}
    {!state.loading && !state.error && !attempt?.finished_at ? <div className={`${panel} p-5`}><p className="text-slate-300">This mock is still in progress.</p><Link className={`${button} mt-4`} to={`/cat/attempts/${attemptId}`}>Return to mock</Link></div> : null}
    {result ? <>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">{attempt.runtime_state?.paper?.title || 'CAT Practice'}</h2><p className="mt-1 text-sm text-slate-400">{modeLabel} · Completed {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(attempt.finished_at))} · Raw marks, not scaled scores</p></div><span className="text-xs text-slate-500">{state.rows.length} responses recorded</span></div>
      {state.rows.length < expectedCount ? <Problem message={`Results are still syncing (${state.rows.length} of ${expectedCount} responses).`} retry={() => setRefresh((value) => value + 1)} /> : null}
      <section aria-label="Scorecard"><h2 className="mb-3 text-lg font-semibold">Scorecard</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{shownSections.map((section) => <ScoreCard key={section} label={section} summary={result.score.sections[section]} />)}<ScoreCard label="Total" summary={result.score.total} total /></div></section>
      <section aria-label="Post-mock review" className="border-y border-white/10 py-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Skipped but solvable</h2><p className="mt-1 text-sm text-slate-400">{skippedSolved} solved under 2:00 · +{skippedSolved * 3} marks left on the table · {skipped.length} skipped questions</p></div>{skipped.length ? <Link to={`/cat/results/${attemptId}/review`} className={button}>Review skipped questions</Link> : null}</div></section>
      <section aria-label="Key lesson" className="max-w-2xl space-y-2"><h2 className="text-lg font-semibold">Key lesson</h2><textarea aria-label="Key lesson" rows={3} maxLength={2000} className="w-full rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100 outline-none focus:border-blue-400" value={lesson} onChange={(event) => { setLesson(event.target.value); setLessonMessage('') }} /><div className="flex items-center gap-3"><button type="button" className={button} disabled={lessonBusy || lesson.trim() === (attempt.key_lesson || '')} onClick={saveLesson}><Save size={16} /> {lessonBusy ? 'Saving...' : 'Save lesson'}</button>{lessonMessage ? <span role={lessonMessage === 'Lesson saved.' ? 'status' : 'alert'} className="text-sm text-slate-300">{lessonMessage}</span> : null}</div></section>
      <section aria-label="Time per question"><div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-lg font-semibold">Time per question</h2><p className="text-sm text-slate-400">Cumulative time across visits; select a row to see the question.</p></div><div className="flex flex-wrap gap-2 text-xs"><TimeBadge band="green" ms={89_000} /><TimeBadge band="amber" ms={90_000} /><TimeBadge band="orange" ms={120_000} /><TimeBadge band="red" ms={181_000} /></div></div>
        <div className="mt-4 divide-y divide-white/10 border-y border-white/10">{result.items.map((item) => <details key={item.id} id={`question-${item.id}`} className="group scroll-mt-4 py-1"><summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded px-2 py-3 hover:bg-white/5 sm:grid-cols-[70px_minmax(0,1fr)_95px_70px_60px]">
          <span className="hidden text-sm font-bold text-blue-200 sm:block">{item.section} {item.order}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold sm:hidden">{item.section} {item.order} · {item.topic}</span><span className="hidden truncate text-sm font-semibold sm:block">{item.topic}</span><span className="block truncate text-xs text-slate-400">{item.stem_md}</span><span className="block text-xs text-slate-500 sm:hidden">{resultLabel(item)} · {visitsLabel(item.visitCount)} · {item.marks > 0 ? '+' : ''}{item.marks} marks</span></span><span className="hidden text-xs text-slate-300 sm:block">{resultLabel(item)}</span><span className="hidden text-xs text-slate-400 sm:block">{visitsLabel(item.visitCount)}</span><TimeBadge band={item.band} ms={item.timeSpentMs} />
        </summary><div className="max-w-4xl space-y-4 px-3 pb-5 pt-1">
          {item.stimulus ? <details className="border-b border-white/10 pb-3"><summary className="cursor-pointer py-2 text-sm font-semibold text-blue-200">View passage / set{item.stimulus.title ? `: ${item.stimulus.title}` : ''}</summary><CatMarkdown>{item.stimulus.body_md}</CatMarkdown>{(item.stimulus.image_urls || []).map((url) => <img key={url} src={url} alt="Passage illustration" loading="lazy" className="my-3 max-h-[70vh] max-w-full rounded border border-white/10 object-contain" />)}</details> : null}
          <CatMarkdown>{item.stem_md}</CatMarkdown>
          {item.imageUrls.map((url) => <img key={url} src={url} alt="Question illustration" loading="lazy" className="my-3 max-h-[70vh] max-w-full rounded border border-white/10 object-contain" />)}
          <p className="text-sm text-slate-400">{resultLabel(item)} · {item.marks > 0 ? '+' : ''}{item.marks} marks · {visitsLabel(item.visitCount)}</p>
          <div className="grid gap-4 border-t border-white/10 pt-4 text-sm sm:grid-cols-2"><div role="group" aria-label="Your answer"><div className="mb-1 text-xs font-semibold text-slate-400">Your answer</div><div className={item.attempted ? item.isCorrect ? 'text-emerald-300' : 'text-red-300' : 'text-slate-300'}><AnswerDisplay item={item} answer={item.answer} /></div></div><div role="group" aria-label="Correct answer"><div className="mb-1 text-xs font-semibold text-slate-400">Correct answer</div><div className="text-emerald-300"><AnswerDisplay item={item} answer={item.correctAnswer} /></div></div></div>
          <div className="border-t border-white/10 pt-4"><h3 className="text-sm font-semibold text-blue-200">Explanation</h3>{item.solutionMd.trim() ? <CatMarkdown>{item.solutionMd}</CatMarkdown> : <p className="mt-2 text-sm text-slate-400">No explanation was included with this question.</p>}</div>
        </div></details>)}</div>
      </section>
    </> : null}
  </Frame>
}

export function CatSlowLogPage() {
  const [refresh, setRefresh] = useState(0)
  const [topic, setTopic] = useState('')
  const [state, setState] = useState({ loading: true, error: '', items: [] })
  useEffect(() => {
    let alive = true
    Promise.all([
      loadCatPages(() => supabase.from('cat_attempts').select('id,paper_id,finished_at').not('finished_at', 'is', null).order('id')),
      loadCatPages(() => supabase.from('cat_responses').select('attempt_id,question_id,question_snapshot,is_correct,time_spent_ms,visit_count').gt('time_spent_ms', 90_000).order('attempt_id').order('question_id')),
      loadCatPages(() => supabase.from('cat_papers').select('id,title').order('id')),
    ]).then(([attempts, rows, papers]) => {
      if (!alive) return
      const names = new Map(papers.map((paper) => [paper.id, paper.title]))
      setState({ loading: false, error: '', items: buildSlowLog(attempts.map((attempt) => ({ ...attempt, paperTitle: names.get(attempt.paper_id) })), rows) })
    }).catch((error) => { if (alive) setState({ loading: false, error: error.message, items: [] }) })
    return () => { alive = false }
  }, [refresh])
  const topics = [...new Set(state.items.map((item) => item.topic))].sort()
  const visible = topic ? state.items.filter((item) => item.topic === topic) : state.items
  return <Frame title="Slow Log" extra={<Link to="/cat" className={button}><BookOpen size={16} /> Full Mocks</Link>}>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Time sinks</h2><p className="mt-1 text-sm text-slate-400">Questions over 2:00, plus wrong answers taking more than 1:30.</p></div><label className="flex items-center gap-2 text-sm text-slate-300"><ListFilter size={16} /> Topic<select aria-label="Filter by topic" className="min-w-[180px] rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100" value={topic} onChange={(event) => setTopic(event.target.value)}><option value="">All topics</option>{topics.map((name) => <option key={name} value={name}>{name}</option>)}</select></label></div>
    {state.loading ? <p className="text-slate-400">Loading slow log...</p> : null}
      {state.error ? <Problem message={state.error} retry={() => setRefresh((value) => value + 1)} /> : null}
    {!state.loading && !state.error ? <><p className="text-xs text-slate-500">{visible.length} of {state.items.length} questions</p>{visible.length ? <div className="divide-y divide-white/10 border-y border-white/10">{visible.map((item) => <div key={`${item.attemptId}-${item.questionId}`} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><Link className="font-semibold text-blue-200 hover:underline" to={`/cat/results/${item.attemptId}#question-${item.questionId}`}>{item.paperTitle} · {item.section} {item.order}</Link><p className="mt-1 truncate text-sm text-slate-300">{item.stem_md || 'Question text unavailable'}</p><p className="mt-1 text-xs text-slate-500">{item.topic} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(item.finishedAt))} · {visitsLabel(item.visitCount)}</p></div><div className="flex items-center gap-3"><span className="text-xs text-slate-400">{item.reason}</span><TimeBadge band={item.band} ms={item.timeSpentMs} /></div></div>)}</div> : <div className="border-t border-white/10 py-12 text-center text-slate-400">{topic ? 'No time sinks for this topic.' : 'No time sinks yet.'}</div>}</> : null}
  </Frame>
}

export default function CatAnalytics({ screen }) {
  return screen === 'slow-log' ? <CatSlowLogPage /> : <CatResultsPage />
}
