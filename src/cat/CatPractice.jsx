import { useEffect, useState } from 'react'
import { ArrowLeft, Play } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { CAT_SECTIONS } from './scoring.js'
import { PRACTICE_MODES, practiceChoices, selectPracticeQuestions } from './practice.js'
import { createCatAttemptSettings } from './settings.js'
import { createCatSession } from './session.js'

const panel = 'rounded-lg border border-white/10 bg-[#1a1d27]'
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#252b37] px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-40'
const primary = `${button} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const input = 'rounded-lg border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100 outline-none focus:border-blue-400'

function durationLabel(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  if (!minutes) return `${remainder} seconds`
  return remainder ? `${minutes}m ${remainder}s` : `${minutes} minutes`
}

export default function CatPracticePage() {
  const { paperId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [mode, setMode] = useState('sectional')
  const [section, setSection] = useState('QA')
  const [speedSection, setSpeedSection] = useState('QA')
  const [topics, setTopics] = useState([])
  const [count, setCount] = useState(10)
  const [stimulusIds, setStimulusIds] = useState([])
  const [hardCap, setHardCap] = useState(false)
  const [practiceTimers, setPracticeTimers] = useState(false)
  const [allowEarly, setAllowEarly] = useState(false)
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
      const failure = results.find((result) => result.error)
      if (failure) setError(failure.error.message)
      else setData({ paper: results[0].data, questions: results[1].data || [], stimuli: results[2].data || [] })
      setLoading(false)
    }).catch((cause) => { if (alive) { setError(cause.message); setLoading(false) } })
    return () => { alive = false }
  }, [paperId])

  const choices = data ? practiceChoices(data.questions, data.stimuli) : null
  const availableTopics = choices?.topics(speedSection) || []
  const matchingCount = choices?.speedQuestions(speedSection).filter((question) => topics.includes(question.topic || 'Uncategorized')).length || 0
  const groups = mode === 'dilr_set' ? choices?.dilrSets || [] : choices?.rcPassages || []
  const selectedSectionTime = pwdTime ? Math.round((data?.paper.section_time_seconds || 2400) * 4 / 3) : data?.paper.section_time_seconds || 2400

  const changeMode = (next) => {
    setMode(next)
    setError('')
    setPracticeTimers(next !== 'sectional')
    setAllowEarly(false)
    setStimulusIds([])
  }
  const toggleGroup = (id) => setStimulusIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 4 ? [...current, id] : current)
  const start = async () => {
    try {
      setStarting(true); setError('')
      const { data: latestPaper, error: paperError } = await supabase.from('cat_papers').select('reserve_for_mocks').eq('id', paperId).single()
      if (paperError) throw paperError
      if (latestPaper.reserve_for_mocks) throw new Error('This paper is reserved for mocks and cannot be used for practice.')
      const config = mode === 'sectional' ? { mode, section } :
        mode === 'topic_speed' ? { mode, section: speedSection, topics, count } :
          { mode, stimulusIds }
      const selection = selectPracticeQuestions(data.questions, data.stimuli, config)
      const untimed = mode === 'dilr_set' || mode === 'rc'
      const settings = createCatAttemptSettings(mode, {
        mode, sectionOrder: selection.sectionOrder,
        practiceTimers, timerAmberMs: amber * 1000, timerRedMs: red * 1000,
        allowEarlySectionSubmit: untimed || allowEarly,
        ...(mode === 'sectional' ? { sectionTimeSeconds: selectedSectionTime, pwdTime } : {}),
        ...(mode === 'topic_speed' ? { sectionTimeSeconds: count * 120, selectedTopics: topics, questionCount: count, hardQuestionCapMs: hardCap ? 120_000 : null } : {}),
        ...(untimed ? { untimed: true, selectedStimulusIds: stimulusIds } : {}),
      })
      const session = createCatSession(data.paper, selection.questions, selection.stimuli, settings)
      const { data: attempt, error: insertError } = await supabase.from('cat_attempts').insert({
        user_id: user.id, mode, paper_id: paperId, started_at: session.startedAt,
        settings, runtime_state: session, current_section: selection.sectionOrder[0],
        section_started_at: session.sectionStartedAt, section_deadline_at: session.sectionDeadlineAt,
      }).select('id').single()
      if (insertError) throw insertError
      sessionStorage.setItem(`cat-attempt-${attempt.id}`, JSON.stringify(session))
      navigate(`/cat/attempts/${attempt.id}`, { replace: true })
    } catch (cause) { setError(cause.message); setStarting(false) }
  }

  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-5xl items-center gap-3"><Link to="/cat" className={button}><ArrowLeft size={16} /> CAT papers</Link><h1 className="text-xl font-bold">Practice Setup</h1></div></header>
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      {loading ? <p className="text-slate-400">Loading practice questions...</p> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">{error}</div> : null}
      {data?.paper.reserve_for_mocks ? <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200">This paper is reserved for mocks and cannot be used for practice.</div> : null}
      {data && !data.paper.reserve_for_mocks ? <>
        <div><h2 className="text-2xl font-bold">{data.paper.title}</h2><p className="mt-1 text-sm text-slate-400">Practice from this paper</p></div>
        <div role="group" aria-label="Practice mode" className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#111827] p-1">{Object.entries(PRACTICE_MODES).filter(([value]) => value !== 'tag_drill').map(([value, label]) => <button key={value} type="button" aria-pressed={mode === value} className={`rounded px-3 py-2 text-sm font-semibold ${mode === value ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10'}`} onClick={() => changeMode(value)}>{label}</button>)}</div>
        <div className={`${panel} space-y-5 p-5`}>
          {mode === 'sectional' ? <><div><h3 className="mb-3 font-semibold">Section</h3><div className="flex flex-wrap gap-2">{CAT_SECTIONS.map((value) => <button key={value} type="button" aria-pressed={section === value} onClick={() => setSection(value)} className={`${button} ${section === value ? '!border-blue-500 !bg-blue-950/40' : ''}`}>{value} <span className="text-xs text-slate-400">{choices.prepared.questions.filter((question) => question.section === value).length}</span></button>)}</div></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pwdTime} onChange={(event) => setPwdTime(event.target.checked)} className="accent-blue-500" /> PwD time accommodation</label><p className="text-sm text-slate-400">{durationLabel(selectedSectionTime)} · {choices.prepared.questions.filter((question) => question.section === section).length} questions</p></> : null}
          {mode === 'topic_speed' ? <><div><h3 className="mb-3 font-semibold">Question bank</h3><div className="flex gap-2">{[['QA', 'Quant'], ['VARC', 'Verbal Ability']].map(([value, label]) => <button key={value} type="button" aria-pressed={speedSection === value} onClick={() => { setSpeedSection(value); setTopics([]) }} className={`${button} ${speedSection === value ? '!border-blue-500 !bg-blue-950/40' : ''}`}>{label}</button>)}</div></div><div><h3 className="mb-2 font-semibold">Topics</h3>{availableTopics.length ? <div className="flex flex-wrap gap-2">{availableTopics.map((value) => <label key={value} className="flex cursor-pointer items-center gap-2 rounded border border-white/10 px-3 py-2 text-sm"><input type="checkbox" checked={topics.includes(value)} onChange={() => setTopics((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} className="accent-blue-500" />{value}</label>)}</div> : <p className="text-sm text-slate-400">No valid topics in this paper.</p>}</div><div className="flex flex-wrap items-center gap-5"><label className="text-sm">Questions <input aria-label="Question count" type="number" min="1" max="100" value={count} onChange={(event) => setCount(Number(event.target.value))} className={`${input} ml-2 w-20`} /></label><span className="text-sm text-slate-400">{matchingCount} available · {durationLabel(count * 120)} total</span></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hardCap} onChange={(event) => setHardCap(event.target.checked)} className="accent-blue-500" /> Hard 2-minute cap per question</label></> : null}
          {mode === 'dilr_set' || mode === 'rc' ? <><div><h3 className="font-semibold">{mode === 'dilr_set' ? 'Choose DILR sets' : 'Choose RC passages'}</h3><p className="mt-1 text-sm text-slate-400">Select 1–4. {mode === 'dilr_set' ? 'The 10-minute target turns amber after 10 minutes and red after 12.' : 'Time is recorded separately for each passage.'}</p></div>{groups.length ? <div className="grid gap-2 sm:grid-cols-2">{groups.map((group) => <label key={group.id} className={`flex cursor-pointer items-center gap-3 rounded border p-3 ${stimulusIds.includes(group.id) ? 'border-blue-500 bg-blue-950/20' : 'border-white/10'}`}><input type="checkbox" checked={stimulusIds.includes(group.id)} disabled={!stimulusIds.includes(group.id) && stimulusIds.length >= 4} onChange={() => toggleGroup(group.id)} className="accent-blue-500" /><span className="min-w-0"><span className="block truncate font-semibold">{group.title || (mode === 'rc' ? 'Passage' : 'Set')}</span><span className="text-xs text-slate-400">{choices.prepared.questions.filter((question) => question.stimulus_id === group.id).length} questions</span></span></label>)}</div> : <p className="text-sm text-slate-400">No valid {mode === 'rc' ? 'passages' : 'sets'} in this paper.</p>}<p className="text-sm text-slate-400">Untimed · {stimulusIds.length} selected</p></> : null}
        </div>
        {choices.prepared.errors.length ? <p className="rounded border border-amber-500/30 bg-amber-950/20 p-3 text-sm text-amber-200">{choices.prepared.errors.length} malformed question{choices.prepared.errors.length === 1 ? '' : 's'} will be skipped.</p> : null}
        <div className={`${panel} space-y-3 p-5`}><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={practiceTimers} onChange={(event) => setPracticeTimers(event.target.checked)} className="accent-blue-500" /> Practice timers</label>{practiceTimers ? <div className="flex flex-wrap gap-3"><label className="text-sm text-slate-300">Amber after (seconds)<input type="number" min="1" value={amber} onChange={(event) => setAmber(Number(event.target.value))} className={`${input} ml-2 w-20`} /></label><label className="text-sm text-slate-300">Red after (seconds)<input type="number" min="2" value={red} onChange={(event) => setRed(Number(event.target.value))} className={`${input} ml-2 w-20`} /></label></div> : null}{mode === 'sectional' || mode === 'topic_speed' ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allowEarly} onChange={(event) => setAllowEarly(event.target.checked)} className="accent-blue-500" /> Allow early finish</label> : null}</div>
        <button type="button" className={primary} onClick={start} disabled={starting}>{starting ? 'Starting...' : `Start ${PRACTICE_MODES[mode]}`} <Play size={16} /></button>
      </> : null}
    </main>
  </div>
}
