import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, FileJson, Plus, RefreshCw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { validateCatImport } from './import.js'
import CatPaperEditor from './CatPaperEditor.jsx'

const panel = 'rounded-lg border border-white/10 bg-[#1a1d27]'
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-40'
const primary = `${button} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const input = 'w-full rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100 outline-none focus:border-blue-400'

function Banner({ children, danger = false }) {
  return <div role={danger ? 'alert' : 'status'} className={`rounded border p-3 text-sm ${danger ? 'border-red-500/40 bg-red-950/30 text-red-200' : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'}`}>{children}</div>
}

function CatBank() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, papers: [], topics: [], error: '' })
  const [createOpen, setCreateOpen] = useState(false)
  const [paper, setPaper] = useState({ title: '', source: 'custom', year: '', slot: '', section_time_seconds: 2400, reserve_for_mocks: false })
  const [importValue, setImportValue] = useState(null)
  const [importName, setImportName] = useState('')
  const [importErrors, setImportErrors] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_papers').select('id,title,year,slot,source,reserve_for_mocks,section_time_seconds,created_at').order('created_at', { ascending: false }),
      supabase.from('cat_topics').select('section,name'),
    ]).then(([papers, topics]) => {
      if (alive) setState({ loading: false, papers: papers.data || [], topics: topics.data || [], error: papers.error?.message || topics.error?.message || '' })
    }).catch((cause) => { if (alive) setState({ loading: false, papers: [], topics: [], error: cause.message }) })
    return () => { alive = false }
  }, [refresh])

  const create = async () => {
    const title = paper.title.trim()
    const duration = Number(paper.section_time_seconds)
    const year = paper.year === '' ? null : Number(paper.year)
    const slot = paper.slot === '' ? null : Number(paper.slot)
    if (!title || !Number.isInteger(duration) || duration < 1 ||
      (year !== null && (!Number.isInteger(year) || year < 1990 || year > 2100)) ||
      (slot !== null && ![1, 2, 3].includes(slot))) {
      setError('Check the title, section duration, year, and slot.')
      return
    }
    setBusy(true); setError('')
    const { data, error: saveError } = await supabase.from('cat_papers').insert({
      title, source: paper.source, section_time_seconds: duration, year, slot, reserve_for_mocks: paper.reserve_for_mocks, created_by: user.id,
    }).select('id').single()
    setBusy(false)
    if (saveError) setError(saveError.message)
    else navigate(`/cat/manage/${data.id}`)
  }

  const stageFile = async (file) => {
    setImportValue(null); setImportErrors([]); setError('')
    if (!file) return
    setImportName(file.name)
    if (state.loading || state.error || !state.topics.length) {
      setImportErrors([{ path: 'topics', message: 'CAT topics are unavailable. Refresh the bank and try again.' }])
      return
    }
    try {
      const raw = JSON.parse(await file.text())
      const result = validateCatImport(raw, state.topics)
      setImportErrors(result.errors)
      setImportValue(result.value)
    } catch (cause) { setImportErrors([{ path: '$', message: `Invalid JSON: ${cause.message}` }]) }
  }

  const importPaper = async () => {
    if (!importValue) return
    setBusy(true); setError('')
    const { data, error: importError } = await supabase.rpc('import_cat_paper', { payload: importValue })
    setBusy(false)
    if (importError) setError(importError.message)
    else navigate(`/cat/manage/${data}`)
  }

  const visiblePapers = state.papers.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3"><Link to="/cat" className={button}><ArrowLeft size={16} /> CAT papers</Link><h1 className="text-xl font-bold">CAT Bank Editor</h1></div></header>
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {state.error ? <Banner danger>{state.error}</Banner> : null}
      {error ? <Banner danger>{error}</Banner> : null}
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Papers</h2><div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => setRefresh((value) => value + 1)} aria-label="Refresh papers" title="Refresh papers"><RefreshCw size={16} /></button><button type="button" className={button} disabled={state.loading || Boolean(state.error) || !state.topics.length} onClick={() => fileRef.current?.click()}><FileJson size={16} /> Import JSON</button><button type="button" className={primary} onClick={() => setCreateOpen((value) => !value)}><Plus size={16} /> New Paper</button></div></div>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => { stageFile(event.target.files?.[0]); event.target.value = '' }} />
      {createOpen ? <section className={`${panel} space-y-4 p-5`}><h3 className="font-semibold">New Paper</h3><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><label className="text-xs text-slate-400 lg:col-span-2">Title<input className={`${input} mt-1`} value={paper.title} onChange={(event) => setPaper((item) => ({ ...item, title: event.target.value }))} /></label><label className="text-xs text-slate-400">Source<select className={`${input} mt-1`} value={paper.source} onChange={(event) => setPaper((item) => ({ ...item, source: event.target.value }))}><option value="custom">Custom</option><option value="PYQ">PYQ</option></select></label><label className="text-xs text-slate-400">Year<input className={`${input} mt-1`} type="number" min="1990" max="2100" value={paper.year} onChange={(event) => setPaper((item) => ({ ...item, year: event.target.value }))} /></label><label className="text-xs text-slate-400">Slot<input className={`${input} mt-1`} type="number" min="1" max="3" value={paper.slot} onChange={(event) => setPaper((item) => ({ ...item, slot: event.target.value }))} /></label></div><label className="block max-w-xs text-xs text-slate-400">Seconds per section<input className={`${input} mt-1`} type="number" min="1" value={paper.section_time_seconds} onChange={(event) => setPaper((item) => ({ ...item, section_time_seconds: event.target.value }))} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={paper.reserve_for_mocks} onChange={(event) => setPaper((item) => ({ ...item, reserve_for_mocks: event.target.checked }))} className="accent-blue-500" /> Reserve for mocks</label><button type="button" className={primary} disabled={busy} onClick={create}>{busy ? 'Creating...' : 'Create Paper'}</button></section> : null}
      {importName ? <section className={`${panel} space-y-3 p-5`}><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{importName}</h3><button type="button" className={button} onClick={() => { setImportName(''); setImportValue(null); setImportErrors([]) }}>Dismiss</button></div>{importErrors.length ? <><p className="text-sm text-red-200">{importErrors.length} validation issue{importErrors.length === 1 ? '' : 's'}. Nothing has been imported.</p><ul className="max-h-64 space-y-1 overflow-y-auto text-sm text-red-200">{importErrors.map((issue, index) => <li key={`${issue.path}-${index}`}><code>{issue.path}</code>: {issue.message}</li>)}</ul></> : importValue ? <><p className="text-sm text-slate-300">{importValue.paper.title} · {importValue.stimuli.length} stimuli · {importValue.questions.length} questions</p><button type="button" className={primary} disabled={busy} onClick={importPaper}>{busy ? 'Importing...' : 'Import Paper'}</button></> : null}</section> : null}
      <input aria-label="Search papers" placeholder="Search papers" className={`${input} max-w-sm`} value={query} onChange={(event) => setQuery(event.target.value)} />
      {state.loading ? <p className="text-slate-400">Loading papers...</p> : null}
      {!state.loading && !visiblePapers.length ? <div className="border-t border-white/10 py-10 text-center text-sm text-slate-400">{query ? 'No matching papers.' : 'No CAT papers yet.'}</div> : null}
      <div className="divide-y divide-white/10 border-y border-white/10">{visiblePapers.map((item) => <Link key={item.id} to={`/cat/manage/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:text-blue-200"><div><div className="font-semibold">{item.title}</div><div className="mt-1 text-xs text-slate-400">{item.source === 'PYQ' ? 'Past paper' : 'Custom'}{item.year ? ` · ${item.year}` : ''}{item.slot ? ` · Slot ${item.slot}` : ''} · {Math.round(item.section_time_seconds / 60)}m/section{item.reserve_for_mocks ? ' · Reserved for mocks' : ''}</div></div><span className="text-sm text-blue-300">Edit</span></Link>)}</div>
    </main>
  </div>
}

export default function CatAdmin({ screen }) {
  const { user } = useAuth()
  const [state, setState] = useState({ loading: true, allowed: false, error: '' })
  useEffect(() => {
    let alive = true
    supabase.from('cat_admins').select('user_id').eq('user_id', user.id).limit(1).then(({ data, error }) => {
      if (alive) setState({ loading: false, allowed: Boolean(data?.length), error: error?.message || '' })
    }).catch((cause) => { if (alive) setState({ loading: false, allowed: false, error: cause.message }) })
    return () => { alive = false }
  }, [user.id])
  if (state.loading) return <div className="min-h-screen bg-[#0f1117] p-6 text-slate-400">Checking CAT editor access...</div>
  if (state.error || !state.allowed) return <div className="min-h-screen bg-[#0f1117] p-6 text-slate-100"><div className="mx-auto max-w-xl space-y-4"><Link to="/cat" className={button}><ArrowLeft size={16} /> CAT papers</Link><Banner danger>{state.error || 'CAT editor access is restricted to bank admins.'}</Banner></div></div>
  return screen === 'paper' ? <CatPaperEditor /> : <CatBank />
}
