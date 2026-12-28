import { useEffect, useState } from 'react'
import { ArrowLeft, Play, RefreshCw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { loadCatPages } from './data.js'
import { buildDrillPool, drillOptions, selectTagDrill } from './drills.js'
import { CAT_SECTIONS } from './scoring.js'
import { createCatAttemptSettings } from './settings.js'
import { createCatSession } from './session.js'

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-40'
const primary = `${button} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const input = 'rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100'

async function loadPool() {
  const [papers, questions, stimuli, responses] = await Promise.all([
    loadCatPages(() => supabase.from('cat_papers').select('id,source,reserve_for_mocks').order('id')),
    loadCatPages(() => supabase.from('cat_questions').select('*').order('id')),
    loadCatPages(() => supabase.from('cat_stimuli').select('*').order('id')),
    loadCatPages(() => supabase.from('cat_responses').select('attempt_id,question_id,is_correct').order('attempt_id').order('question_id')),
  ])
  return buildDrillPool(papers, questions, stimuli, responses)
}

function ChoiceList({ label, values, selected, onChange }) {
  return <fieldset className="space-y-2"><legend className="font-semibold">{label}</legend><div className="flex flex-wrap gap-2">{values.map((value) => <label key={value} className="flex cursor-pointer items-center gap-2 rounded border border-white/10 px-3 py-2 text-sm hover:border-blue-500"><input type="checkbox" checked={selected.includes(value)} onChange={() => onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value])} className="accent-blue-500" />{value}</label>)}</div>{!values.length ? <p className="text-sm text-slate-400">No tags available for this selection.</p> : null}</fieldset>
}

export default function CatDrill() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pool, setPool] = useState(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [section, setSection] = useState('QA')
  const [area, setArea] = useState('')
  const [topics, setTopics] = useState([])
  const [subtopics, setSubtopics] = useState([])
  const [source, setSource] = useState('Both')
  const [count, setCount] = useState(10)
  const [includeWrong, setIncludeWrong] = useState(false)

  const refresh = async () => {
    setLoading(true); setError('')
    try { setPool(await loadPool()) } catch (cause) { setError(cause.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])

  const options = pool ? drillOptions(pool, section, source, area) : null
  const config = { section, area, topics, subtopics, source, count, includeWrong }
  let selection = null
  let selectionError = ''
  if (pool) {
    try { selection = selectTagDrill(pool, config) } catch (cause) { selectionError = cause.message }
  }
  const start = async () => {
    setStarting(true); setError('')
    try {
      const latest = await loadPool()
      const chosen = selectTagDrill(latest, config)
      if (!chosen.questions.length) throw new Error('No eligible questions remain. Refresh the filters and try again.')
      const settings = createCatAttemptSettings('tag_drill', {
        mode: 'tag_drill', sectionOrder: chosen.sectionOrder, untimed: true,
        allowEarlySectionSubmit: true, section, area, topics, subtopics, source, includeWrong,
        requestedCount: count,
      })
      const session = createCatSession({ id: null, title: `${section} Tag Drill` }, chosen.questions, chosen.stimuli, settings)
      const { data: attempt, error: insertError } = await supabase.from('cat_attempts').insert({
        user_id: user.id, mode: 'tag_drill', paper_id: null, started_at: session.startedAt,
        settings, runtime_state: session, current_section: section,
        section_started_at: session.sectionStartedAt, section_deadline_at: null,
      }).select('id').single()
      if (insertError) throw insertError
      sessionStorage.setItem(`cat-attempt-${attempt.id}`, JSON.stringify(session))
      navigate(`/cat/attempts/${attempt.id}`, { replace: true })
    } catch (cause) { setError(cause.message); setStarting(false) }
  }

  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-5xl items-center gap-3"><Link to="/cat" className={button}><ArrowLeft size={16} /> CAT papers</Link><h1 className="text-xl font-bold">Build a drill</h1></div></header>
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      {error ? <div role="alert" className="rounded border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">{error}</div> : null}
      {loading ? <p className="text-slate-400">Loading question bank...</p> : null}
      {pool && !loading ? <>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-400">Questions from all non-reserved papers</p><button type="button" className={button} onClick={refresh} aria-label="Refresh question bank" title="Refresh question bank"><RefreshCw size={16} /></button></div>
        <section className="space-y-6 border-y border-white/10 py-5">
          <div><h2 className="mb-2 font-semibold">Section</h2><div role="group" aria-label="Drill section" className="flex flex-wrap gap-2">{CAT_SECTIONS.map((value) => <button key={value} type="button" aria-pressed={section === value} className={`${button} ${section === value ? '!border-blue-500 !bg-blue-950/40' : ''}`} onClick={() => { setSection(value); setArea(''); setTopics([]); setSubtopics([]) }}>{value}</button>)}</div></div>
          <div><label className="block font-semibold" htmlFor="drill-source">Source</label><select id="drill-source" className={`${input} mt-2 min-w-48`} value={source} onChange={(event) => { setSource(event.target.value); setArea(''); setTopics([]); setSubtopics([]) }}><option>Both</option><option>PYQ only</option><option>Generated only</option></select></div>
          <div><label className="block font-semibold" htmlFor="drill-area">Area</label><select id="drill-area" className={`${input} mt-2 min-w-48`} value={area} onChange={(event) => { setArea(event.target.value); setTopics([]); setSubtopics([]) }}><option value="">All areas</option>{options.areas.map((value) => <option key={value}>{value}</option>)}</select></div>
          <ChoiceList label="Topics (optional)" values={options.topics} selected={topics} onChange={(value) => { setTopics(value); setSubtopics([]) }} />
          <ChoiceList label="Subtopics (optional)" values={options.subtopics.filter((value) => !topics.length || pool.questions.some((question) => question.section === section && topics.includes(question.topic || 'Uncategorized') && question.subtopic === value))} selected={subtopics} onChange={setSubtopics} />
          <div className="flex flex-wrap items-center gap-5"><label className="font-semibold" htmlFor="drill-count">Questions</label><input id="drill-count" type="number" min="1" max="100" value={count} onChange={(event) => setCount(Number(event.target.value))} className={`${input} w-24`} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeWrong} onChange={(event) => setIncludeWrong(event.target.checked)} className="accent-blue-500" /> Include previously wrong questions</label></div>
        </section>
        <div className="flex flex-wrap items-center justify-between gap-4"><div className="text-sm text-slate-300">{selectionError || <><strong>{selection.availableCount}</strong> questions match across {selection.availableGroups} {section === 'QA' ? 'questions' : 'questions or whole groups'}. <strong>{selection.questions.length}</strong> will be drawn.</>}{section !== 'QA' ? <p className="mt-1 text-xs text-slate-400">Passages and sets stay together, so the drawn total may differ from your target.</p> : null}</div><button type="button" className={primary} disabled={starting || !selection?.questions.length} onClick={start}><Play size={16} /> {starting ? 'Starting...' : 'Start drill'}</button></div>
        {pool.skipped.length ? <p className="text-xs text-amber-300">{pool.skipped.length} malformed questions were excluded.</p> : null}
      </> : null}
    </main>
  </div>
}
