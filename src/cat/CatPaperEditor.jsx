import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ImagePlus, Plus, Save, Trash2, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { CAT_SECTIONS, normalizeTitaAnswer } from './scoring.js'
import CatMarkdown from './CatMarkdown.jsx'

const panel = 'rounded-lg border border-white/10 bg-[#1a1d27]'
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-40'
const primary = `${button} !border-blue-500 !bg-blue-600 !text-white hover:!bg-blue-500`
const danger = `${button} !border-red-500/30 !text-red-300 hover:!bg-red-950/40`
const input = 'w-full rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100 outline-none focus:border-blue-400'

const emptyQuestion = (section, order) => ({
  id: crypto.randomUUID(), section, order_in_section: order, stimulus_id: '', qtype: 'MCQ',
  stem_md: '', options: ['', '', '', ''], correct_option: 0, correct_tita: '',
  tita_alternatives: [], topic: '', subtopic: '', difficulty: 1, solution_md: '',
  solution_video_url: '', source_note: '', image_urls: [],
})
const emptyStimulus = () => ({
  id: crypto.randomUUID(), section: 'VARC', kind: 'RC_PASSAGE', title: '', body_md: '',
  topic: '', difficulty: 1, image_urls: [],
})

function MarkdownField({ label, value, onChange, rows = 6 }) {
  return <div><label className="text-sm font-semibold text-slate-200">{label}</label><div className="mt-2 grid gap-3 lg:grid-cols-2"><textarea aria-label={label} className={`${input} min-h-[150px] resize-y font-mono text-sm`} rows={rows} value={value || ''} onChange={(event) => onChange(event.target.value)} /><div aria-label={`${label} preview`} className="min-h-[150px] overflow-auto rounded border border-white/10 bg-[#111827] p-3">{value ? <CatMarkdown>{value}</CatMarkdown> : <span className="text-sm text-slate-500">Preview</span>}</div></div></div>
}

function ImageControl({ urls, onRemove, onUpload, disabled, busy }) {
  const fileRef = useRef(null)
  return <div><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Images</span><input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.target.value = '' }} /><button type="button" className={button} disabled={disabled || busy} title={disabled ? 'Save this item before uploading images' : 'Upload image'} onClick={() => fileRef.current?.click()}><ImagePlus size={16} /> {busy ? 'Uploading...' : 'Upload Image'}</button></div>{urls?.length ? <div className="mt-3 flex flex-wrap gap-3">{urls.map((url, index) => <div key={`${url}-${index}`} className="relative w-32 rounded border border-white/10 bg-[#111827] p-1"><img src={url} alt={`Uploaded ${index + 1}`} className="h-24 w-full object-contain" /><button type="button" aria-label={`Remove image ${index + 1}`} className="absolute right-1 top-1 rounded bg-[#0f1117] p-1 text-slate-100" onClick={() => onRemove(index)}><X size={14} /></button></div>)}</div> : null}</div>
}

export default function CatPaperEditor() {
  const { paperId } = useParams()
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', paper: null, questions: [], stimuli: [], topics: [] })
  const [tab, setTab] = useState('questions')
  const [section, setSection] = useState('VARC')
  const [questionId, setQuestionId] = useState(null)
  const [stimulusId, setStimulusId] = useState(null)
  const [question, setQuestion] = useState(null)
  const [stimulus, setStimulus] = useState(null)
  const [paperDraft, setPaperDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('cat_papers').select('*').eq('id', paperId).single(),
      supabase.from('cat_stimuli').select('*').eq('paper_id', paperId).order('created_at'),
      supabase.from('cat_questions').select('*').eq('paper_id', paperId).order('section').order('order_in_section'),
      supabase.from('cat_topics').select('section,name').order('name'),
    ]).then(([paperResult, stimuliResult, questionResult, topicResult]) => {
      if (!alive) return
      setState({ loading: false, error: paperResult.error?.message || stimuliResult.error?.message || questionResult.error?.message || topicResult.error?.message || '',
        paper: paperResult.data, stimuli: stimuliResult.data || [], questions: questionResult.data || [], topics: topicResult.data || [] })
    }).catch((cause) => { if (alive) setState({ loading: false, error: cause.message, paper: null, questions: [], stimuli: [], topics: [] }) })
    return () => { alive = false }
  }, [paperId, refresh])

  useEffect(() => {
    if (!state.paper) return
    setPaperDraft({ ...state.paper, year: state.paper.year ?? '', slot: state.paper.slot ?? '' })
    if (questionId && questionId !== 'new') {
      const found = state.questions.find((item) => item.id === questionId)
      if (found) setQuestion({ ...found, stimulus_id: found.stimulus_id || '', topic: found.topic || '', subtopic: found.subtopic || '', correct_tita: found.correct_tita || '', solution_md: found.solution_md || '', solution_video_url: found.solution_video_url || '', source_note: found.source_note || '', options: found.options || ['', '', '', ''], tita_alternatives: found.tita_alternatives || [] })
    }
    if (stimulusId && stimulusId !== 'new') {
      const found = state.stimuli.find((item) => item.id === stimulusId)
      if (found) setStimulus({ ...found, topic: found.topic || '' })
    }
  }, [state.paper, state.questions, state.stimuli, questionId, stimulusId])

  const topicsFor = (value) => state.topics.filter((item) => item.section === value)
  const selectedQuestions = state.questions.filter((item) => item.section === section)
  const chooseQuestion = (item) => { setQuestionId(item.id); setQuestion({ ...item, stimulus_id: item.stimulus_id || '', topic: item.topic || '', subtopic: item.subtopic || '', correct_tita: item.correct_tita || '', solution_md: item.solution_md || '', solution_video_url: item.solution_video_url || '', source_note: item.source_note || '', options: item.options || ['', '', '', ''], tita_alternatives: item.tita_alternatives || [] }); setError(''); setMessage('') }
  const chooseStimulus = (item) => { setStimulusId(item.id); setStimulus({ ...item, topic: item.topic || '' }); setError(''); setMessage('') }
  const newQuestion = () => { setQuestionId('new'); setQuestion(emptyQuestion(section, Math.max(0, ...selectedQuestions.map((item) => item.order_in_section)) + 1)); setError(''); setMessage('') }
  const newStimulus = () => { setStimulusId('new'); setStimulus(emptyStimulus()); setError(''); setMessage('') }

  const uploadImage = async (file, kind, draft, setDraft) => {
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[file.type]
    if (!extension || file.size > 10 * 1024 * 1024) { setError('Use a PNG, JPEG, WebP, or GIF image no larger than 10 MB.'); return }
    setUploading(true); setError('')
    const path = `${paperId}/${kind}/${draft.id}/${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await supabase.storage.from('cat-images').upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) setError(uploadError.message)
    else {
      const { data } = supabase.storage.from('cat-images').getPublicUrl(path)
      setDraft((current) => current?.id === draft.id ? { ...current, image_urls: [...(current.image_urls || []), data.publicUrl] } : current)
      setMessage('Image uploaded. Save this item to attach it.')
    }
    setUploading(false)
  }

  const saveQuestion = async () => {
    if (!question) return
    const stem = question.stem_md.trim()
    const order = Number(question.order_in_section)
    const options = question.options.map((item) => item.trim())
    if (!stem || !Number.isInteger(order) || order < 1 ||
      (question.qtype === 'MCQ' && (options.length !== 4 || options.some((item) => !item) || ![0, 1, 2, 3].includes(Number(question.correct_option)))) ||
      (question.qtype === 'TITA' && !normalizeTitaAnswer(question.correct_tita, question.section))) {
      setError('Check the question text, order, options, and correct answer.'); return
    }
    const payload = {
      id: question.id, paper_id: paperId, section: question.section, order_in_section: order,
      stimulus_id: question.stimulus_id || null, qtype: question.qtype, stem_md: stem,
      options: question.qtype === 'MCQ' ? options : null,
      correct_option: question.qtype === 'MCQ' ? Number(question.correct_option) : null,
      correct_tita: question.qtype === 'TITA' ? question.correct_tita.trim() : null,
      tita_alternatives: question.qtype === 'TITA' ? question.tita_alternatives : [],
      topic: question.topic || null, subtopic: question.subtopic?.trim() || null,
      difficulty: Number(question.difficulty) || null, solution_md: question.solution_md?.trim() || null,
      solution_video_url: question.solution_video_url?.trim() || null, source_note: question.source_note?.trim() || null,
      image_urls: question.image_urls || [], updated_at: new Date().toISOString(),
    }
    setBusy(true); setError(''); setMessage('')
    const { error: saveError } = await supabase.from('cat_questions').upsert(payload, { onConflict: 'id' })
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setQuestionId(question.id); setMessage('Question saved.'); setRefresh((value) => value + 1) }
  }

  const saveStimulus = async () => {
    if (!stimulus?.body_md.trim()) { setError('Passage or set text is required.'); return }
    const payload = { id: stimulus.id, paper_id: paperId, section: stimulus.section, kind: stimulus.kind,
      title: stimulus.title.trim(), body_md: stimulus.body_md.trim(), topic: stimulus.topic || null,
      difficulty: Number(stimulus.difficulty) || null, image_urls: stimulus.image_urls || [], updated_at: new Date().toISOString() }
    setBusy(true); setError(''); setMessage('')
    const { error: saveError } = await supabase.from('cat_stimuli').upsert(payload, { onConflict: 'id' })
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setStimulusId(stimulus.id); setMessage('Passage or set saved.'); setRefresh((value) => value + 1) }
  }

  const savePaper = async () => {
    if (!paperDraft?.title.trim() || !Number.isInteger(Number(paperDraft.section_time_seconds)) || Number(paperDraft.section_time_seconds) < 1) { setError('Title and positive section duration are required.'); return }
    setBusy(true); setError(''); setMessage('')
    const { error: saveError } = await supabase.from('cat_papers').update({
      title: paperDraft.title.trim(), source: paperDraft.source,
      section_time_seconds: Number(paperDraft.section_time_seconds), year: paperDraft.year === '' ? null : Number(paperDraft.year),
      slot: paperDraft.slot === '' ? null : Number(paperDraft.slot), reserve_for_mocks: Boolean(paperDraft.reserve_for_mocks), updated_at: new Date().toISOString(),
    }).eq('id', paperId)
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setMessage('Paper saved.'); setRefresh((value) => value + 1) }
  }

  const remove = async (kind, id) => {
    if (!window.confirm(`Delete this ${kind === 'cat_questions' ? 'question' : 'passage/set'}?`)) return
    setBusy(true); setError(''); setMessage('')
    const { error: deleteError } = await supabase.from(kind).delete().eq('id', id)
    setBusy(false)
    if (deleteError) setError(deleteError.message)
    else { if (kind === 'cat_questions') { setQuestionId(null); setQuestion(null) } else { setStimulusId(null); setStimulus(null) } setMessage('Deleted.'); setRefresh((value) => value + 1) }
  }

  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Link to="/cat/manage" className={button}><ArrowLeft size={16} /> Papers</Link><h1 className="min-w-0 truncate text-xl font-bold">{state.paper?.title || 'CAT Paper Editor'}</h1></div><Link to={`/cat/papers/${paperId}/instructions`} className={button}>Open Mock</Link></div></header>
    <main className="mx-auto max-w-7xl space-y-4 px-4 py-5">
      {state.loading ? <p className="text-slate-400">Loading paper...</p> : null}
      {state.error || error ? <div role="alert" className="rounded border border-red-500/40 bg-red-950/30 p-3 text-sm text-red-200">{error || state.error}</div> : null}
      {message ? <div role="status" className="rounded border border-emerald-500/30 bg-emerald-950/20 p-3 text-sm text-emerald-200">{message}</div> : null}
      {state.paper ? <>
        <div role="tablist" aria-label="Paper editor" className="flex gap-1 border-b border-white/10">{[['questions', 'Questions'], ['stimuli', 'Passages & Sets'], ['paper', 'Paper Settings']].map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} className={`border-b-2 px-3 py-2 text-sm font-semibold ${tab === value ? 'border-blue-400 text-blue-200' : 'border-transparent text-slate-400 hover:text-white'}`} onClick={() => { setTab(value); setError(''); setMessage('') }}>{label}</button>)}</div>
        {tab === 'questions' ? <><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-1">{CAT_SECTIONS.map((value) => <button key={value} type="button" aria-pressed={section === value} className={`${button} ${section === value ? '!border-blue-500 !bg-blue-950/40' : ''}`} onClick={() => { setSection(value); setQuestionId(null); setQuestion(null) }}>{value} <span className="text-xs text-slate-400">{state.questions.filter((item) => item.section === value).length}</span></button>)}</div><button type="button" className={primary} onClick={newQuestion}><Plus size={16} /> New Question</button></div><div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]"><aside className={`${panel} h-fit max-h-[70vh] overflow-y-auto p-2`}>{selectedQuestions.map((item) => <button key={item.id} type="button" onClick={() => chooseQuestion(item)} className={`mb-1 w-full rounded border-l-4 px-3 py-3 text-left text-sm hover:bg-white/5 ${questionId === item.id ? 'border-blue-500 bg-blue-950/20' : 'border-transparent'}`}><span className="block font-semibold">{item.order_in_section}. {item.qtype} <span className="text-xs text-slate-400">{item.topic || 'No topic'}</span></span><span className="mt-1 block truncate text-xs text-slate-400">{item.stem_md}</span></button>)}{!selectedQuestions.length ? <p className="p-3 text-sm text-slate-400">No questions in {section}.</p> : null}</aside>{question ? <section className={`${panel} min-w-0 space-y-5 p-5`}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{questionId === 'new' ? 'New Question' : `Question ${question.order_in_section}`}</h2><div className="flex gap-2"><button type="button" className={primary} disabled={busy || uploading} onClick={saveQuestion}><Save size={16} /> Save</button>{questionId !== 'new' ? <button type="button" className={danger} disabled={busy} onClick={() => remove('cat_questions', question.id)} aria-label="Delete question" title="Delete question"><Trash2 size={16} /></button> : null}</div></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><label className="text-xs text-slate-400">Section<select className={`${input} mt-1`} value={question.section} onChange={(event) => setQuestion((item) => ({ ...item, section: event.target.value, stimulus_id: '', topic: '' }))}>{CAT_SECTIONS.map((value) => <option key={value}>{value}</option>)}</select></label><label className="text-xs text-slate-400">Order<input className={`${input} mt-1`} type="number" min="1" value={question.order_in_section} onChange={(event) => setQuestion((item) => ({ ...item, order_in_section: event.target.value }))} /></label><label className="text-xs text-slate-400">Type<select className={`${input} mt-1`} value={question.qtype} onChange={(event) => setQuestion((item) => ({ ...item, qtype: event.target.value }))}><option>MCQ</option><option>TITA</option></select></label><label className="text-xs text-slate-400">Difficulty<select className={`${input} mt-1`} value={question.difficulty || 1} onChange={(event) => setQuestion((item) => ({ ...item, difficulty: Number(event.target.value) }))}><option value="1">Easy</option><option value="2">Medium</option><option value="3">Hard</option></select></label></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Passage or set<select className={`${input} mt-1`} value={question.stimulus_id} onChange={(event) => setQuestion((item) => ({ ...item, stimulus_id: event.target.value }))}><option value="">None</option>{state.stimuli.filter((item) => item.section === question.section).map((item) => <option key={item.id} value={item.id}>{item.title || item.kind}</option>)}</select></label><label className="text-xs text-slate-400">Topic<select className={`${input} mt-1`} value={question.topic} onChange={(event) => setQuestion((item) => ({ ...item, topic: event.target.value }))}><option value="">No topic</option>{topicsFor(question.section).map((item) => <option key={item.name}>{item.name}</option>)}</select></label></div><MarkdownField label="Question (Markdown + KaTeX)" value={question.stem_md} onChange={(value) => setQuestion((item) => ({ ...item, stem_md: value }))} /><ImageControl urls={question.image_urls} disabled={questionId === 'new'} busy={uploading} onUpload={(file) => uploadImage(file, 'questions', question, setQuestion)} onRemove={(index) => setQuestion((item) => ({ ...item, image_urls: item.image_urls.filter((_, position) => position !== index) }))} />{question.qtype === 'MCQ' ? <div><h3 className="mb-2 text-sm font-semibold">Options and answer</h3><div className="grid gap-2 sm:grid-cols-2">{question.options.map((value, index) => <label key={index} className="flex items-center gap-2 text-sm"><input type="radio" name="correct-option" checked={Number(question.correct_option) === index} onChange={() => setQuestion((item) => ({ ...item, correct_option: index }))} className="accent-blue-500" /><span className="w-4 text-slate-400">{String.fromCharCode(65 + index)}</span><input className={input} value={value} onChange={(event) => setQuestion((item) => ({ ...item, options: item.options.map((option, position) => position === index ? event.target.value : option) }))} /></label>)}</div></div> : <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Correct TITA answer<input className={`${input} mt-1`} value={question.correct_tita} onChange={(event) => setQuestion((item) => ({ ...item, correct_tita: event.target.value }))} /></label><label className="text-xs text-slate-400">Accepted alternatives (comma-separated)<input className={`${input} mt-1`} value={question.tita_alternatives.join(', ')} onChange={(event) => setQuestion((item) => ({ ...item, tita_alternatives: event.target.value.split(',').map((part) => part.trim()).filter(Boolean) }))} /></label></div>}<MarkdownField label="Solution (Markdown + KaTeX)" value={question.solution_md} onChange={(value) => setQuestion((item) => ({ ...item, solution_md: value }))} rows={4} /><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Subtopic<input className={`${input} mt-1`} value={question.subtopic} onChange={(event) => setQuestion((item) => ({ ...item, subtopic: event.target.value }))} /></label><label className="text-xs text-slate-400">Solution video URL<input className={`${input} mt-1`} value={question.solution_video_url} onChange={(event) => setQuestion((item) => ({ ...item, solution_video_url: event.target.value }))} /></label></div><label className="block text-xs text-slate-400">Source note<input className={`${input} mt-1`} value={question.source_note} onChange={(event) => setQuestion((item) => ({ ...item, source_note: event.target.value }))} /></label></section> : <div className={`${panel} grid min-h-52 place-items-center text-sm text-slate-400`}>Select a question or add one.</div>}</div></> : null}
        {tab === 'stimuli' ? <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]"><aside className={`${panel} h-fit p-2`}><button type="button" className={`${primary} mb-3 w-full`} onClick={newStimulus}><Plus size={16} /> New Passage / Set</button>{state.stimuli.map((item) => <button key={item.id} type="button" onClick={() => chooseStimulus(item)} className={`mb-1 w-full rounded border-l-4 px-3 py-3 text-left text-sm hover:bg-white/5 ${stimulusId === item.id ? 'border-blue-500 bg-blue-950/20' : 'border-transparent'}`}><span className="block truncate font-semibold">{item.title || item.kind}</span><span className="text-xs text-slate-400">{item.section} · {state.questions.filter((questionItem) => questionItem.stimulus_id === item.id).length} questions</span></button>)}</aside>{stimulus ? <section className={`${panel} min-w-0 space-y-5 p-5`}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{stimulusId === 'new' ? 'New Passage / Set' : stimulus.title || stimulus.kind}</h2><div className="flex gap-2"><button type="button" className={primary} disabled={busy || uploading} onClick={saveStimulus}><Save size={16} /> Save</button>{stimulusId !== 'new' ? <button type="button" className={danger} disabled={busy || state.questions.some((item) => item.stimulus_id === stimulus.id)} onClick={() => remove('cat_stimuli', stimulus.id)} aria-label="Delete passage or set" title="Delete passage or set"><Trash2 size={16} /></button> : null}</div></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Title<input className={`${input} mt-1`} value={stimulus.title} onChange={(event) => setStimulus((item) => ({ ...item, title: event.target.value }))} /></label><label className="text-xs text-slate-400">Section<select className={`${input} mt-1`} disabled={state.questions.some((item) => item.stimulus_id === stimulus.id)} value={stimulus.section} onChange={(event) => setStimulus((item) => ({ ...item, section: event.target.value, kind: event.target.value === 'DILR' ? 'DILR_SET' : 'RC_PASSAGE', topic: '' }))}><option>VARC</option><option>DILR</option></select></label><label className="text-xs text-slate-400">Kind<select className={`${input} mt-1`} disabled={state.questions.some((item) => item.stimulus_id === stimulus.id)} value={stimulus.kind} onChange={(event) => setStimulus((item) => ({ ...item, kind: event.target.value }))}>{stimulus.section === 'DILR' ? <option>DILR_SET</option> : <><option>RC_PASSAGE</option><option>VA_PASSAGE</option></>}</select></label><label className="text-xs text-slate-400">Topic<select className={`${input} mt-1`} value={stimulus.topic} onChange={(event) => setStimulus((item) => ({ ...item, topic: event.target.value }))}><option value="">No topic</option>{topicsFor(stimulus.section).map((item) => <option key={item.name}>{item.name}</option>)}</select></label></div><label className="block max-w-xs text-xs text-slate-400">Difficulty<select className={`${input} mt-1`} value={stimulus.difficulty || 1} onChange={(event) => setStimulus((item) => ({ ...item, difficulty: Number(event.target.value) }))}><option value="1">Easy</option><option value="2">Medium</option><option value="3">Hard</option></select></label><MarkdownField label="Passage / Set (Markdown + KaTeX)" value={stimulus.body_md} onChange={(value) => setStimulus((item) => ({ ...item, body_md: value }))} rows={12} /><ImageControl urls={stimulus.image_urls} disabled={stimulusId === 'new'} busy={uploading} onUpload={(file) => uploadImage(file, 'stimuli', stimulus, setStimulus)} onRemove={(index) => setStimulus((item) => ({ ...item, image_urls: item.image_urls.filter((_, position) => position !== index) }))} /></section> : <div className={`${panel} grid min-h-52 place-items-center text-sm text-slate-400`}>Select a passage or set, or add one.</div>}</div> : null}
        {tab === 'paper' && paperDraft ? <section className={`${panel} max-w-3xl space-y-4 p-5`}><h2 className="font-semibold">Paper Settings</h2><label className="block text-xs text-slate-400">Title<input className={`${input} mt-1`} value={paperDraft.title} onChange={(event) => setPaperDraft((item) => ({ ...item, title: event.target.value }))} /></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Source<select className={`${input} mt-1`} value={paperDraft.source} onChange={(event) => setPaperDraft((item) => ({ ...item, source: event.target.value }))}><option value="custom">Custom</option><option value="PYQ">PYQ</option></select></label><label className="text-xs text-slate-400">Seconds per section<input className={`${input} mt-1`} type="number" min="1" value={paperDraft.section_time_seconds} onChange={(event) => setPaperDraft((item) => ({ ...item, section_time_seconds: event.target.value }))} /></label><label className="text-xs text-slate-400">Year<input className={`${input} mt-1`} type="number" min="1990" max="2100" value={paperDraft.year} onChange={(event) => setPaperDraft((item) => ({ ...item, year: event.target.value }))} /></label><label className="text-xs text-slate-400">Slot<input className={`${input} mt-1`} type="number" min="1" max="3" value={paperDraft.slot} onChange={(event) => setPaperDraft((item) => ({ ...item, slot: event.target.value }))} /></label></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(paperDraft.reserve_for_mocks)} onChange={(event) => setPaperDraft((item) => ({ ...item, reserve_for_mocks: event.target.checked }))} className="accent-blue-500" /> Reserve for mocks</label><button type="button" className={primary} disabled={busy} onClick={savePaper}><Save size={16} /> Save Paper</button></section> : null}
      </> : null}
    </main>
  </div>
}
