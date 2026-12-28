import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BarChart3, Calculator, Check, ChevronLeft, Clock3, ListFilter, LogOut, Play, RotateCcw } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { CAT_SECTIONS, CAT_STATUS, scoreCatAttempt, scoreCatResponse } from './scoring.js'
import { createCatAttemptSettings } from './settings.js'
import { catSessionReducer, createCatSession, overallElapsedMs, paletteCounts, prepareCatQuestions, questionElapsedMs, responseFor, sectionQuestions, sectionRemainingSeconds, stimulusElapsedMs } from './session.js'
import { PRACTICE_MODES, setTargetBand } from './practice.js'
import CatMarkdown from './CatMarkdown.jsx'

const CatCalculator = lazy(() => import('./CatCalculator.jsx'))
const CatAnalytics = lazy(() => import('./CatResults.jsx'))
const CatPractice = lazy(() => import('./CatPractice.jsx'))
const CatDrill = lazy(() => import('./CatDrill.jsx'))
const CatAdmin = lazy(() => import('./CatAdmin.jsx'))
const CatDashboard = lazy(() => import('./CatDashboard.jsx'))
const CatRevisit = lazy(() => import('./CatRevisit.jsx'))
const panel = 'rounded-lg border border-white/10 bg-[#1a1d27]'
const action = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#252b37] px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-40'
const primary = `${action} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const input = 'rounded-lg border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100 outline-none focus:border-blue-400'

function duration(seconds) {
  const total = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(total / 3600)).padStart(2, '0')}:${String(Math.floor(total / 60) % 60).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function sectionClock(seconds) {
  const total = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function sectionTimeLabel(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  if (!minutes) return `${remainder} seconds`
  return remainder ? `${minutes}m ${remainder}s` : `${minutes} minutes`
}

function Frame({ children }) {
  return <div className="min-h-screen bg-[#0f1117] font-sans text-slate-100">{children}</div>
}

function Loading() { return <Frame><div className="mx-auto max-w-6xl p-6 text-slate-400">Loading CAT practice...</div></Frame> }
function Problem({ message }) { return <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">{message}</div> }

export function CatLibraryPage() {
  const { user } = useAuth()
  const [state, setState] = useState({ loading: true, papers: [], attempts: [], recent: [], admin: false, error: '' })
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_papers').select('id,title,year,slot,source,reserve_for_mocks,section_time_seconds,created_at').order('created_at', { ascending: false }),
      supabase.from('cat_attempts').select('id,paper_id,started_at,current_section').is('finished_at', null).order('started_at', { ascending: false }),
      supabase.from('cat_attempts').select('id,paper_id,finished_at,total_score').not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(5),
      supabase.from('cat_admins').select('user_id').eq('user_id', user.id).limit(1),
    ]).then(([papers, attempts, recent, admin]) => {
      if (alive) setState({ loading: false, papers: papers.data || [], attempts: attempts.data || [], recent: recent.data || [], admin: Boolean(admin.data?.length), error: papers.error?.message || attempts.error?.message || recent.error?.message || admin.error?.message || '' })
    }).catch((cause) => { if (alive) setState({ loading: false, papers: [], attempts: [], recent: [], admin: false, error: cause.message }) })
    return () => { alive = false }
  }, [user.id])
  return <Frame>
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-6xl items-center gap-4"><Link to="/" className={action}><ArrowLeft size={16} /> Exams</Link><h1 className="text-xl font-bold">CAT Practice</h1></div></header>
    <main className="mx-auto max-w-6xl px-4 py-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">CAT Papers</h2><div className="flex flex-wrap gap-2"><Link to="/cat/drills/new" className={primary}><Play size={16} /> Build a drill</Link><Link to="/cat/analytics" className={action}><BarChart3 size={16} /> Analytics</Link><Link to="/cat/slow-log" className={action}><ListFilter size={16} /> Slow Log</Link>{state.admin ? <Link to="/cat/manage" className={action}>Edit CAT Bank</Link> : null}</div></div>
      {state.loading ? <p className="mt-5 text-slate-400">Loading papers...</p> : null}
      {state.error ? <Problem message={state.error} /> : null}
      {state.attempts.length ? <section className="mt-5 border-b border-white/10 pb-6"><h3 className="mb-3 font-semibold">Continue practice</h3><div className="grid gap-2 md:grid-cols-2">{state.attempts.map((attempt) => <Link key={attempt.id} to={`/cat/attempts/${attempt.id}`} aria-label={`Continue ${state.papers.find((paper) => paper.id === attempt.paper_id)?.title || 'CAT mock'}, ${attempt.current_section || 'complete'}`} className={`${panel} flex items-center justify-between gap-3 p-4 hover:border-blue-500`}><span>{state.papers.find((paper) => paper.id === attempt.paper_id)?.title || 'CAT mock'}<span className="ml-2 text-sm text-slate-400">{attempt.current_section || 'Complete'}</span></span><Play size={16} className="shrink-0 text-blue-300" /></Link>)}</div></section> : null}
      {!state.loading && !state.error && !state.papers.length ? <div className="mt-5 border-t border-white/10 py-12 text-center text-slate-400">No CAT papers are published yet.</div> : null}
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {state.papers.map((paper) => <div key={paper.id} className={`${panel} p-5`}>
          <div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-bold">{paper.title}</h3><p className="mt-1 text-sm text-slate-400">{paper.source === 'PYQ' ? 'Past paper' : 'Custom'}{paper.year ? ` · ${paper.year}` : ''}{paper.slot ? ` · Slot ${paper.slot}` : ''}{paper.reserve_for_mocks ? ' · Reserved for mocks' : ''}</p></div></div>
          <p className="mt-3 text-sm text-slate-400">{sectionTimeLabel(paper.section_time_seconds)} per section</p>
          <div className="mt-5 flex flex-wrap gap-2"><Link className={primary} to={`/cat/papers/${paper.id}/instructions`}><Play size={16} /> Configure Mock</Link>{!paper.reserve_for_mocks ? <Link className={action} to={`/cat/papers/${paper.id}/practice`}>Practice Modes</Link> : null}</div>
        </div>)}
      </div>
      {state.recent.length ? <section className="mt-8 border-t border-white/10 pt-5"><h2 className="mb-3 text-lg font-semibold">Recent Results</h2><div className="divide-y divide-white/10">{state.recent.map((attempt) => <Link key={attempt.id} to={`/cat/results/${attempt.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:text-blue-200"><span className="min-w-0 truncate">{state.papers.find((paper) => paper.id === attempt.paper_id)?.title || 'CAT mock'} <span className="ml-2 text-slate-400">{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(attempt.finished_at))}</span></span><strong className="shrink-0">{attempt.total_score} marks</strong></Link>)}</div></section> : null}
    </main>
  </Frame>
}

export function CatInstructionsPage() {
  const { paperId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [practiceTimers, setPracticeTimers] = useState(false)
  const [pwdTime, setPwdTime] = useState(false)
  const [amber, setAmber] = useState(90)
  const [red, setRed] = useState(120)
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_papers').select('*').eq('id', paperId).single(),
      supabase.from('cat_questions').select('*').eq('paper_id', paperId).order('order_in_section'),
      supabase.from('cat_stimuli').select('*').eq('paper_id', paperId),
    ]).then((results) => {
      if (!alive) return
      const failure = results.find((item) => item.error)
      if (failure) setError(failure.error.message)
      else setData({ paper: results[0].data, questions: results[1].data || [], stimuli: results[2].data || [] })
      setLoading(false)
    }).catch((cause) => { if (alive) { setError(cause.message); setLoading(false) } })
    return () => { alive = false }
  }, [paperId])
  if (loading) return <Loading />
  const prepared = prepareCatQuestions(data?.questions, data?.stimuli)
  const counts = Object.fromEntries(CAT_SECTIONS.map((section) => [section, prepared.questions.filter((question) => question.section === section).length]))
  const ready = CAT_SECTIONS.every((section) => counts[section] > 0)
  const practiceReady = CAT_SECTIONS.some((section) => counts[section] > 0) && !data?.paper.reserve_for_mocks
  const start = async () => {
    try {
      setStarting(true); setError('')
      const settings = createCatAttemptSettings('full_mock', { practiceTimers, pwdTime, timerAmberMs: amber * 1000, timerRedMs: red * 1000, sectionTimeSeconds: pwdTime ? Math.round(data.paper.section_time_seconds * 4 / 3) : data.paper.section_time_seconds })
      const session = createCatSession(data.paper, data.questions, data.stimuli, settings)
      const { data: attempt, error: insertError } = await supabase.from('cat_attempts').insert({
        user_id: user.id, mode: 'full_mock', paper_id: paperId, started_at: session.startedAt,
        settings, runtime_state: session, current_section: 'VARC', section_started_at: session.sectionStartedAt,
        section_deadline_at: session.sectionDeadlineAt,
      }).select('id').single()
      if (insertError) throw insertError
      sessionStorage.setItem(`cat-attempt-${attempt.id}`, JSON.stringify(session))
      navigate(`/cat/attempts/${attempt.id}`, { replace: true })
    } catch (cause) { setError(cause.message); setStarting(false) }
  }
  return <Frame>
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-5xl items-center gap-4"><Link to="/cat" className={action}><ArrowLeft size={16} /> Papers</Link><h1 className="text-xl font-bold">Mock Instructions</h1></div></header>
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-7">
      {error ? <Problem message={error} /> : null}
      {data ? <>
        <div><h2 className="text-2xl font-bold">{data.paper.title}</h2><p className="mt-2 text-slate-400">VARC → DILR → QA. Each section has {sectionTimeLabel(pwdTime ? Math.round(data.paper.section_time_seconds * 4 / 3) : data.paper.section_time_seconds)}; the paper ends when QA time expires.</p></div>
        <div className="grid gap-3 sm:grid-cols-3">{CAT_SECTIONS.map((section) => <div key={section} className={`${panel} p-4`}><div className="text-sm text-slate-400">{section}</div><div className="mt-1 text-2xl font-bold">{counts[section]} <span className="text-sm font-normal text-slate-400">questions</span></div></div>)}</div>
        {prepared.errors.length ? <div className="rounded border border-amber-500/30 bg-amber-950/20 p-4 text-sm text-amber-200">{prepared.errors.length} malformed question{prepared.errors.length === 1 ? '' : 's'} will be skipped.</div> : null}
        {!ready ? <div className="space-y-2"><Problem message={practiceReady ? 'A Full Mock needs valid questions in VARC, DILR, and QA. This paper can still be used for Sectional practice.' : 'A Full Mock needs valid questions in VARC, DILR, and QA.'} />{practiceReady ? <Link to={`/cat/papers/${paperId}/practice`} className={action}>Open Practice Modes</Link> : null}</div> : null}
        <div className={`${panel} space-y-4 p-5`}>
          <h3 className="font-semibold">Exam rules</h3>
          <p className="text-sm leading-6 text-slate-300">Sections advance automatically when their timers expire. You cannot jump to another section or submit early. Use Save & Next to record an answer; selecting an option alone does not save it. Palette navigation discards an unsaved draft.</p>
          <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={pwdTime} onChange={(event) => setPwdTime(event.target.checked)} className="h-4 w-4 accent-blue-500" /><span className="font-medium">PwD time accommodation</span><span className="text-sm text-slate-400">{sectionTimeLabel(Math.round(data.paper.section_time_seconds * 4 / 3))} per section</span></label>
          <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={practiceTimers} onChange={(event) => setPracticeTimers(event.target.checked)} className="h-4 w-4 accent-blue-500" /><span className="font-medium">Practice timers</span></label>
          {practiceTimers ? <><p className="text-sm text-slate-400">Show overall elapsed time and a cumulative stopwatch for the current question. Timing is recorded either way.</p><div className="flex flex-wrap gap-4">
            <label className="text-sm text-slate-300">Amber after (seconds)<input className={`${input} ml-2 w-24`} type="number" min="1" value={amber} onChange={(event) => setAmber(Number(event.target.value))} /></label>
            <label className="text-sm text-slate-300">Red after (seconds)<input className={`${input} ml-2 w-24`} type="number" min="2" value={red} onChange={(event) => setRed(Number(event.target.value))} /></label>
          </div></> : null}
        </div>
        <button type="button" className={primary} disabled={!ready || starting} onClick={start}>{starting ? 'Starting...' : 'Begin Full Mock'} <Play size={16} /></button>
      </> : null}
    </main>
  </Frame>
}

const statusStyle = {
  [CAT_STATUS.NOT_VISITED]: 'border-slate-600 bg-[#252b37] text-slate-200',
  [CAT_STATUS.NOT_ANSWERED]: 'border-red-500 bg-red-900/50 text-red-100',
  [CAT_STATUS.ANSWERED]: 'border-green-500 bg-green-900/50 text-green-100',
  [CAT_STATUS.MARKED_FOR_REVIEW]: 'border-violet-400 bg-violet-900/50 text-violet-100',
  [CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW]: 'border-violet-400 bg-violet-900/50 text-violet-100',
}
const statusLabel = {
  [CAT_STATUS.NOT_VISITED]: 'Not visited', [CAT_STATUS.NOT_ANSWERED]: 'Not answered',
  [CAT_STATUS.ANSWERED]: 'Answered', [CAT_STATUS.MARKED_FOR_REVIEW]: 'Marked for review',
  [CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW]: 'Answered + review',
}

function Keypad({ value, onChange }) {
  const press = (key) => {
    const current = String(value ?? '')
    if (key === 'Clear') onChange('')
    else if (key === '⌫') onChange(current.slice(0, -1))
    else if (key === '-' && !current.includes('-')) onChange(`-${current}`)
    else if (key === '.' && !current.includes('.')) onChange(`${current || '0'}.`)
    else if (/^\d$/.test(key)) onChange(`${current}${key}`)
  }
  return <div className="max-w-[260px]"><input aria-label="Numeric answer" readOnly onKeyDown={(event) => event.preventDefault()} value={value ?? ''} placeholder="Use keypad below" className={`${input} w-full font-mono text-xl`} /><div className="mt-2 grid grid-cols-3 gap-1.5">{['7','8','9','4','5','6','1','2','3','-','0','.','⌫','Clear'].map((key) => <button type="button" key={key} onClick={() => press(key)} className={`${action} min-w-0 px-2 ${key === 'Clear' ? 'col-span-2' : ''}`}>{key}</button>)}</div></div>
}

function ExamBody({ session, dispatch, now, candidate, onExit }) {
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const section = (session.sectionOrder || CAT_SECTIONS)[session.currentSectionIndex]
  const mode = session.settings.mode || 'full_mock'
  const modeLabel = mode === 'full_mock' ? 'Full Mock' : PRACTICE_MODES[mode]
  const questions = sectionQuestions(session)
  const question = questions.find((item) => item.id === session.currentQuestionId)
  const stimulus = question?.stimulus_id ? session.stimuli.find((item) => item.id === question.stimulus_id) : null
  const counts = paletteCounts(session)
  const index = questions.findIndex((item) => item.id === question?.id)
  const questionSeconds = questionElapsedMs(session, now) / 1000
  const tone = questionSeconds * 1000 >= session.settings.timerRedMs ? 'text-red-400' : questionSeconds * 1000 >= session.settings.timerAmberMs ? 'text-amber-400' : 'text-slate-100'
  const groupIds = session.settings.selectedStimulusIds || []
  const groups = groupIds.map((id) => session.stimuli.find((item) => item.id === id)).filter(Boolean)
  const activeGroup = groups.find((item) => item.id === question?.stimulus_id)
  const activeGroupMs = activeGroup ? stimulusElapsedMs(session, activeGroup.id, now) : 0
  const groupColors = { green: 'text-emerald-400', amber: 'text-amber-400', red: 'text-red-400' }
  const groupTone = mode === 'dilr_set' ? groupColors[setTargetBand(activeGroupMs)] : 'text-blue-200'
  const capRemaining = session.settings.hardQuestionCapMs ? Math.max(0, Math.ceil((session.settings.hardQuestionCapMs - questionElapsedMs(session, now)) / 1000)) : null
  const summary = session.pendingSummaries[0]
  return <Frame>
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-3"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
      <div><div className="text-lg font-bold">{session.paper.title}</div><div className="text-xs text-slate-400">{candidate || 'Candidate'} · {modeLabel}</div></div>
      <div className="flex flex-wrap items-center gap-3"><span className="rounded border border-blue-500/40 px-3 py-2 font-semibold text-blue-200">{section}</span><span className="flex items-center gap-1 font-mono text-xl font-semibold tabular-nums text-white"><Clock3 size={17} /> {session.sectionDeadlineAt ? sectionClock(sectionRemainingSeconds(session, now)) : duration(overallElapsedMs(session, now) / 1000)}</span>{session.settings.practiceTimers ? <>{session.sectionDeadlineAt ? <span className="text-xs text-slate-400">Overall {duration(overallElapsedMs(session, now) / 1000)}</span> : null}<span className={`text-xs font-semibold ${tone}`}>Question {duration(questionSeconds)}</span></> : null}{capRemaining !== null ? <span className="text-xs font-semibold text-amber-300">Cap {sectionClock(capRemaining)}</span> : null}{activeGroup ? <span className={`text-xs font-semibold ${groupTone}`}>{mode === 'rc' ? 'Passage' : 'Set'} {groups.indexOf(activeGroup) + 1}: {duration(activeGroupMs / 1000)}</span> : null}<button type="button" className={action} onClick={() => setCalculatorOpen((value) => !value)}><Calculator size={16} /> Calculator</button><button type="button" className={action} onClick={onExit}><LogOut size={16} /> Exit</button></div>
    </div></header>
    {session.skippedQuestions.length ? <div className="mx-auto max-w-[1500px] px-4 pt-3 text-xs text-amber-300">{session.skippedQuestions.length} malformed question{session.skippedQuestions.length === 1 ? '' : 's'} skipped.</div> : null}
    <main className="mx-auto grid max-w-[1500px] gap-4 px-4 py-4 xl:grid-cols-[minmax(0,1fr)_255px]">
      <div className={`${panel} min-w-0 overflow-hidden`}>
        {question ? <><div className="border-b border-white/10 px-5 py-3 text-sm text-slate-400">{section} · Question {index + 1} of {questions.length} · {question.qtype}</div>
          <div className={`grid min-h-[450px] ${stimulus ? 'lg:grid-cols-2' : ''}`}>
            {stimulus ? <div className="max-h-[65vh] overflow-y-auto border-b border-white/10 p-5 lg:border-b-0 lg:border-r"><h2 className="font-semibold text-blue-200">{stimulus.title || 'Passage / Set'}</h2><CatMarkdown>{stimulus.body_md}</CatMarkdown>{(stimulus.image_urls || []).map((url) => <img key={url} src={url} alt="Passage illustration" className="my-3 max-w-full" />)}</div> : null}
            <div className="max-h-[65vh] overflow-y-auto p-5"><CatMarkdown>{question.stem_md}</CatMarkdown>{(question.image_urls || []).map((url) => <img key={url} src={url} alt="Question illustration" className="my-3 max-w-full" />)}
              {question.qtype === 'MCQ' ? <div className="mt-6 space-y-2">{question.options.map((option, optionIndex) => <label key={optionIndex} className={`flex cursor-pointer items-start gap-3 rounded border p-3 ${session.draftAnswer === optionIndex ? 'border-blue-400 bg-blue-950/30' : 'border-white/10 hover:border-slate-500'}`}><input type="radio" name={`answer-${question.id}`} checked={session.draftAnswer === optionIndex} onChange={() => dispatch({ type: 'DRAFT', value: optionIndex })} className="mt-1 accent-blue-500" /><span><span className="mr-2 text-slate-400">{String.fromCharCode(65 + optionIndex)}.</span><CatMarkdown className="inline [&_p]:inline">{option}</CatMarkdown></span></label>)}</div> : <div className="mt-6"><Keypad value={session.draftAnswer} onChange={(value) => dispatch({ type: 'DRAFT', value })} /></div>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-4"><button type="button" className={action} disabled={index === 0 || (session.settings.hardQuestionCapMs && responseFor(session, questions[index - 1]?.id).time_spent_ms >= session.settings.hardQuestionCapMs)} onClick={() => dispatch({ type: 'GO', questionId: questions[index - 1]?.id })}><ChevronLeft size={16} /> Previous</button><button type="button" className={action} onClick={() => dispatch({ type: 'CLEAR' })}><RotateCcw size={16} /> Clear Response</button><div className="flex-1" />{session.settings.allowEarlySectionSubmit ? <button type="button" className={action} onClick={() => setConfirmFinish(true)}>Finish Practice</button> : null}<button type="button" className={action} onClick={() => dispatch({ type: 'MARK_NEXT' })}>Mark for Review & Next</button><button type="button" className={primary} onClick={() => dispatch({ type: 'SAVE_NEXT' })}>Save & Next</button></div>
        </> : <div className="p-8 text-slate-400">Preparing section...</div>}
      </div>
      <aside className={`${panel} h-fit p-4`}><h2 className="font-semibold">Question Palette</h2>{groups.length ? <div className="mt-3 space-y-1 border-b border-white/10 pb-3">{groups.map((group, groupIndex) => { const elapsed = stimulusElapsedMs(session, group.id, now); const band = mode === 'dilr_set' ? groupColors[setTargetBand(elapsed)] : 'text-blue-200'; return <div key={group.id} className="flex justify-between gap-2 text-xs"><span className="truncate text-slate-300">{mode === 'rc' ? 'Passage' : 'Set'} {groupIndex + 1}</span><span className={`font-mono ${band}`}>{duration(elapsed / 1000)}</span></div> })}</div> : null}<div className="mt-4 grid grid-cols-6 gap-2">{questions.map((item, number) => { const status = responseFor(session, item.id).final_status; const locked = Boolean(session.settings.hardQuestionCapMs && responseFor(session, item.id).time_spent_ms >= session.settings.hardQuestionCapMs); return <button key={item.id} type="button" disabled={locked} aria-label={`Question ${number + 1}: ${statusLabel[status]}${locked ? ', time cap reached' : ''}`} onClick={() => dispatch({ type: 'GO', questionId: item.id })} className={`relative aspect-square rounded border text-sm font-semibold ${statusStyle[status]} ${item.id === question?.id ? 'outline-2 outline-offset-2 outline-blue-400' : ''} ${locked ? 'opacity-50' : ''}`}>{number + 1}{status === CAT_STATUS.ANSWERED_MARKED_FOR_REVIEW ? <Check size={10} className="absolute bottom-0 right-0 text-green-300" /> : null}</button> })}</div>
        <div className="mt-5 space-y-2 border-t border-white/10 pt-4">{Object.values(CAT_STATUS).map((status) => <div key={status} className="flex items-center gap-2 text-xs text-slate-300"><span className={`h-4 w-4 rounded border ${statusStyle[status]}`} /> <span className="flex-1">{statusLabel[status]}</span><strong>{counts[status]}</strong></div>)}</div>
        <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-slate-400">{mode === 'full_mock' ? 'The next section begins automatically at 00:00. You cannot return to earlier sections.' : session.sectionDeadlineAt ? 'This practice ends when its timer reaches 00:00.' : 'Finish Practice when you are done.'}</p>
      </aside>
    </main>
    {summary ? <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 p-4"><div className={`${panel} w-full max-w-md p-6 shadow-2xl`}><h2 className="text-xl font-bold">{summary.section} complete</h2><p className="mt-2 text-sm text-slate-400">{session.sectionDeadlineAt && session.status !== 'completed' ? 'Time has expired. This section is locked.' : 'Practice complete.'}</p><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div>Answered: {summary.counts.ANSWERED + summary.counts.ANSWERED_MARKED_FOR_REVIEW}</div><div>Unanswered: {summary.counts.NOT_ANSWERED + summary.counts.NOT_VISITED + summary.counts.MARKED_FOR_REVIEW}</div></div><button type="button" className={`${primary} mt-6 w-full`} onClick={() => dispatch({ type: 'DISMISS_SUMMARY' })}>{session.status === 'completed' && session.pendingSummaries.length === 1 ? 'View Completion' : `Continue to ${(session.sectionOrder || CAT_SECTIONS)[session.currentSectionIndex]}`}</button>{session.status !== 'completed' ? <button type="button" className={`${action} mt-2 w-full`} onClick={onExit}><LogOut size={16} /> Exit</button> : null}</div></div> : null}
    {confirmFinish ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"><div role="dialog" aria-label="Finish practice" className={`${panel} w-full max-w-sm p-6`}><h2 className="text-lg font-bold">Finish practice now?</h2><p className="mt-2 text-sm text-slate-400">Your current unsaved draft will not count.</p><div className="mt-5 flex justify-end gap-2"><button type="button" className={action} onClick={() => setConfirmFinish(false)}>Keep practicing</button><button type="button" className={primary} onClick={() => { setConfirmFinish(false); dispatch({ type: 'FINISH' }) }}>Finish now</button></div></div></div> : null}
    {calculatorOpen ? <Suspense fallback={null}><CatCalculator onClose={() => setCalculatorOpen(false)} /></Suspense> : null}
  </Frame>
}

export function CatAttemptPage() {
  const { attemptId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [session, setSession] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [finished, setFinished] = useState(false)
  const [retryCompletion, setRetryCompletion] = useState(0)
  const [exitOpen, setExitOpen] = useState(false)
  const [exiting, setExiting] = useState(false)
  const loaded = useRef(false)
  const completionAttempted = useRef(false)
  const exitInProgress = useRef(false)
  const queue = useRef(Promise.resolve())
  useEffect(() => {
    let alive = true
    supabase.from('cat_attempts').select('*').eq('id', attemptId).single().then(({ data, error: loadError }) => {
      if (!alive) return
      if (loadError) { setError(loadError.message); return }
      const remote = data.runtime_state
      let local = null
      try { local = JSON.parse(sessionStorage.getItem(`cat-attempt-${attemptId}`)) } catch { /* use server snapshot */ }
      const restored = !data.finished_at && local?.updatedAt > remote?.updatedAt ? local : remote
      if (!restored?.questions || !restored?.settings) { setError('Attempt state is unavailable.'); return }
      loaded.current = true
      setFinished(Boolean(data.finished_at))
      const expired = catSessionReducer(restored, { type: 'EXPIRE', now: Date.now() })
      const resumed = data.finished_at ? expired : catSessionReducer(expired, { type: 'RESUME', now: Date.now() })
      setSession(data.finished_at ? { ...resumed, pendingSummaries: [] } : resumed)
    }).catch((cause) => { if (alive) setError(cause.message) })
    return () => { alive = false }
  }, [attemptId])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const dueForSection = session?.sectionDeadlineAt && Date.now() >= Date.parse(session.sectionDeadlineAt)
    const dueForCap = session?.status === 'active' && session.currentQuestionId && session.settings.hardQuestionCapMs &&
      questionElapsedMs(session, Date.now()) >= session.settings.hardQuestionCapMs
    if (!exitInProgress.current && session?.status === 'active' && (dueForSection || dueForCap)) {
      setSession((current) => catSessionReducer(current, { type: 'EXPIRE', now: Date.now() }))
    }
  }, [now, session])
  useEffect(() => {
    if (!loaded.current || !session || exitInProgress.current) return
    sessionStorage.setItem(`cat-attempt-${attemptId}`, JSON.stringify(session))
    queue.current = queue.current.then(async () => {
      const { error: saveError } = await supabase.from('cat_attempts').update({
        runtime_state: session, current_section: session.status === 'active' ? (session.sectionOrder || CAT_SECTIONS)[session.currentSectionIndex] : null,
        section_started_at: session.sectionStartedAt, section_deadline_at: session.sectionDeadlineAt,
      }).eq('id', attemptId)
      if (saveError) throw saveError
    }).catch((cause) => setError(`Progress could not sync: ${cause.message}`))
  }, [session, attemptId])
  const dispatch = (action) => { if (!exitInProgress.current) setSession((current) => catSessionReducer(current, { ...action, now: Date.now() })) }
  const exitAttempt = async (discard) => {
    if (!session || exitInProgress.current) return
    exitInProgress.current = true
    setExiting(true); setError('')
    let exited = false
    try {
      await queue.current
      if (discard) {
        const { error: deleteError } = await supabase.from('cat_attempts').delete().eq('id', attemptId).select('id').single()
        if (deleteError) throw deleteError
        sessionStorage.removeItem(`cat-attempt-${attemptId}`)
      } else {
        const paused = catSessionReducer(session, { type: 'LEAVE', now: Date.now() })
        const { error: saveError } = await supabase.from('cat_attempts').update({
          runtime_state: paused,
          current_section: paused.status === 'active' ? (paused.sectionOrder || CAT_SECTIONS)[paused.currentSectionIndex] : null,
          section_started_at: paused.sectionStartedAt,
          section_deadline_at: paused.sectionDeadlineAt,
        }).eq('id', attemptId).select('id').single()
        if (saveError) throw saveError
        sessionStorage.setItem(`cat-attempt-${attemptId}`, JSON.stringify(paused))
      }
      loaded.current = false
      exited = true
      navigate('/cat')
    } catch (cause) {
      setError(`Could not exit: ${cause.message}`)
      setExitOpen(false)
    } finally {
      if (!exited) {
        exitInProgress.current = false
        setExiting(false)
      }
    }
  }
  useEffect(() => {
    if (!session || session.status !== 'completed' || finished || completionAttempted.current || exitInProgress.current) return
    completionAttempted.current = true
    const finalize = async () => {
      setSaving(true); setError('')
      try {
        await queue.current
        const score = scoreCatAttempt(session.questions, session.responses)
        const rows = session.questions.map((question) => {
          const response = responseFor(session, question.id)
          const result = scoreCatResponse(question, response)
          return {
            attempt_id: attemptId, question_id: question.id, final_status: response.final_status,
            answer_given: response.answer_given, is_correct: result.isCorrect, marks: result.marks,
            time_spent_ms: response.time_spent_ms, visit_count: response.visit_count,
            first_seen_at: response.first_seen_at, answered_at: response.answered_at,
            question_snapshot: question,
          }
        })
        const { error: responseError } = await supabase.from('cat_responses').upsert(rows, { onConflict: 'attempt_id,question_id' })
        if (responseError) throw responseError
        const { error: finishError } = await supabase.from('cat_attempts').update({ finished_at: session.finishedAt, section_scores: score.sections, total_score: score.total.netMarks }).eq('id', attemptId)
        if (finishError) throw finishError
        setFinished(true)
      } catch (cause) { setError(cause.message) } finally { setSaving(false) }
    }
    finalize()
  }, [session, attemptId, finished, retryCompletion])
  useEffect(() => {
    if (finished && session?.status === 'completed' && !session.pendingSummaries.length) {
      navigate(`/cat/results/${attemptId}`, { replace: true })
    }
  }, [finished, session, navigate, attemptId])
  if (!session) return <Frame><main className="mx-auto max-w-5xl p-6">{error ? <Problem message={error} /> : <p className="text-slate-400">Loading attempt...</p>}</main></Frame>
  if (session.status === 'completed' && !session.pendingSummaries.length) {
    const score = scoreCatAttempt(session.questions, session.responses)
    return <Frame><main className="mx-auto max-w-3xl space-y-5 px-4 py-10"><h1 className="text-2xl font-bold">{session.settings.mode === 'full_mock' || !session.settings.mode ? 'Full Mock' : PRACTICE_MODES[session.settings.mode]} Complete</h1><p className="text-slate-400">Your practice has ended.</p>{error ? <Problem message={error} /> : null}<div className="grid gap-3 sm:grid-cols-3">{(session.sectionOrder || CAT_SECTIONS).map((item) => <div key={item} className={`${panel} p-4`}><div className="text-sm text-slate-400">{item}</div><div className="mt-1 text-2xl font-bold">{score.sections[item].netMarks}</div><div className="text-xs text-slate-400">{score.sections[item].attempted} attempted</div></div>)}</div><div className="text-lg font-semibold">Total: {score.total.netMarks} marks</div>{saving || finished ? <span className="text-sm text-slate-400">{saving ? 'Saving completed attempt...' : 'Opening results...'}</span> : <button type="button" className={primary} onClick={() => { completionAttempted.current = false; setRetryCompletion((value) => value + 1) }}>Retry saving</button>}</main></Frame>
  }
  return <><ExamBody session={session} dispatch={dispatch} now={now} candidate={profile?.display_name} onExit={() => setExitOpen(true)} />{error ? <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-xl"><Problem message={error} /></div> : null}{exitOpen ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"><div role="dialog" aria-label="Exit CAT attempt" className={`${panel} w-full max-w-md p-6 shadow-2xl`}><h2 className="text-lg font-bold">Exit this attempt?</h2><p className="mt-2 text-sm text-slate-300">Leaving saves your progress. The section countdown continues, but time on the current question stops until you return.</p><p className="mt-2 text-sm text-slate-400">Full Mock sections advance only when their timers expire. To open DILR or QA directly, start a Sectional practice from CAT papers.</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className={action} disabled={exiting} onClick={() => setExitOpen(false)}>Keep testing</button><button type="button" className={action} disabled={exiting} onClick={() => exitAttempt(false)}>{exiting ? 'Exiting...' : 'Leave and resume later'}</button><button type="button" className={`${action} !border-red-500/40 !text-red-200 hover:!bg-red-950/30`} disabled={exiting} onClick={() => exitAttempt(true)}>Discard attempt</button></div></div></div> : null}</>
}

export default function CatMode({ screen }) {
  if (screen === 'library') return <CatLibraryPage />
  if (screen === 'instructions') return <CatInstructionsPage />
  if (screen === 'practice') return <Suspense fallback={<Loading />}><CatPractice /></Suspense>
  if (screen === 'drill') return <Suspense fallback={<Loading />}><CatDrill /></Suspense>
  if (screen === 'admin' || screen === 'admin-paper') return <Suspense fallback={<Loading />}><CatAdmin screen={screen === 'admin-paper' ? 'paper' : 'bank'} /></Suspense>
  if (screen === 'analytics') return <Suspense fallback={<Loading />}><CatDashboard /></Suspense>
  if (screen === 'revisit') return <Suspense fallback={<Loading />}><CatRevisit /></Suspense>
  if (screen === 'results' || screen === 'slow-log') return <Suspense fallback={<Loading />}><CatAnalytics screen={screen} /></Suspense>
  return <CatAttemptPage />
}
