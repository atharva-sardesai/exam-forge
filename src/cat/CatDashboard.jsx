import { useEffect, useState } from 'react'
import { ArrowLeft, Download, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { buildCatAnalytics, mockLogCsv } from './analytics.js'
import { loadCatPages } from './data.js'
import { formatElapsedMs } from './results.js'

const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded border border-white/10 bg-[#252b37] px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-[#374151] disabled:opacity-40'
const input = 'rounded border border-slate-600 bg-[#111827] px-3 py-2 text-slate-100'

function dateLabel(value) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) }

function LineChart({ points, series, min = 0, max = 100, label }) {
  if (!points.length) return <p className="py-10 text-center text-sm text-slate-400">No data yet.</p>
  const y = (value) => 175 - ((value - min) / Math.max(1, max - min)) * 145
  const x = (index) => points.length === 1 ? 350 : 42 + index * 630 / (points.length - 1)
  const ticks = [min, (min + max) / 2, max]
  return <div className="overflow-x-auto"><svg role="img" aria-label={label} viewBox="0 0 700 225" className="min-w-[540px] w-full" preserveAspectRatio="xMidYMid meet">
    {ticks.map((value) => <g key={value}><line x1="42" x2="680" y1={y(value)} y2={y(value)} stroke="#374151" strokeDasharray="3 5" /><text x="35" y={y(value) + 4} textAnchor="end" fill="#94a3b8" fontSize="11">{Math.round(value)}</text></g>)}
    {series.map((item) => <g key={item.key}><polyline fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" points={points.map((point, index) => `${x(index)},${y(point[item.key])}`).join(' ')} />{points.map((point, index) => <circle key={`${item.key}-${index}`} cx={x(index)} cy={y(point[item.key])} r="4" fill={item.color}><title>{dateLabel(point.date)}: {item.label} {Number(point[item.key]).toFixed(1)}</title></circle>)}</g>)}
    <text x="42" y="212" fill="#94a3b8" fontSize="11">{dateLabel(points[0].date)}</text><text x="680" y="212" textAnchor="end" fill="#94a3b8" fontSize="11">{dateLabel(points.at(-1).date)}</text>
  </svg></div>
}

export default function CatDashboard() {
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [selected, setSelected] = useState('')
  const [section, setSection] = useState('all')
  useEffect(() => {
    let alive = true
    Promise.all([
      loadCatPages(() => supabase.from('cat_attempts').select('id,paper_id,mode,finished_at,runtime_state,key_lesson').not('finished_at', 'is', null).order('finished_at')),
      loadCatPages(() => supabase.from('cat_responses').select('attempt_id,question_id,question_snapshot,final_status,answer_given,time_spent_ms,visit_count,revisit_solved').order('attempt_id').order('question_id')),
      loadCatPages(() => supabase.from('cat_papers').select('id,title,source').order('id')),
    ]).then(([attempts, responses, papers]) => {
      if (alive) setState({ loading: false, error: '', data: buildCatAnalytics(attempts, responses, papers) })
    }).catch((error) => { if (alive) setState({ loading: false, error: error.message, data: null }) })
    return () => { alive = false }
  }, [refresh])

  const data = state.data
  const topics = data?.topics.filter((item) => section === 'all' || item.section === section) || []
  const active = topics.find((item) => item.key === selected) || topics[0]
  const chartPoints = data?.history.map((item) => ({ date: item.date, total: item.total, VARC: item.VARC, DILR: item.DILR, QA: item.QA })) || []
  const allMarks = chartPoints.flatMap((item) => [item.total, item.VARC, item.DILR, item.QA])
  const minMarks = Math.min(0, ...allMarks)
  const maxMarks = Math.max(10, ...allMarks)
  const download = () => {
    const url = URL.createObjectURL(new Blob([mockLogCsv(data.history)], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'examforge-cat-mock-log.csv'
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <div className="min-h-screen bg-[#0f1117] text-slate-100">
    <header className="border-b border-white/10 bg-[#10131b] px-4 py-4"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3"><Link to="/cat" className={button}><ArrowLeft size={16} /> CAT papers</Link><h1 className="text-xl font-bold">CAT Analytics</h1></div></header>
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-6">
      {state.loading ? <p className="text-slate-400">Loading analytics...</p> : null}
      {state.error ? <div role="alert" className="flex flex-wrap justify-between gap-3 rounded border border-red-500/40 bg-red-950/30 p-4 text-red-200"><span>{state.error}</span><button type="button" className={button} onClick={() => setRefresh((value) => value + 1)}><RotateCcw size={16} /> Retry</button></div> : null}
      {data ? <>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Mock history</h2><p className="text-sm text-slate-400">Raw marks for Full Mocks only. {data.history.length} mocks, {data.completedCount} completed CAT attempts.</p></div><button type="button" className={button} disabled={!data.history.length} onClick={download}><Download size={16} /> Export Mock Log CSV</button></div>
        <section aria-label="Mock score trends" className="border-y border-white/10 py-5"><div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">{[['Total', '#60a5fa'], ['VARC', '#34d399'], ['DILR', '#fbbf24'], ['QA', '#f472b6']].map(([name, color]) => <span key={name} style={{ color }}>{name}</span>)}</div><LineChart points={chartPoints} min={minMarks} max={maxMarks} label="Full mock total and section scores over time" series={[{ key: 'total', label: 'Total', color: '#60a5fa' }, { key: 'VARC', label: 'VARC', color: '#34d399' }, { key: 'DILR', label: 'DILR', color: '#fbbf24' }, { key: 'QA', label: 'QA', color: '#f472b6' }]} /></section>
        {data.history.length ? <section aria-label="Mock history table" className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-slate-600 text-xs text-slate-400"><tr>{['Mock', 'Date', 'Source', 'VARC', 'DILR', 'QA', 'Total', 'Accuracy', 'QA left'].map((name) => <th key={name} className="px-2 py-3 font-medium">{name}</th>)}</tr></thead><tbody>{data.history.map((item) => <tr key={item.attemptId} className="border-b border-white/10"><td className="px-2 py-3"><Link to={`/cat/results/${item.attemptId}`} className="font-semibold text-blue-300 hover:underline">#{item.number}</Link></td><td className="px-2 py-3 whitespace-nowrap">{dateLabel(item.date)}</td><td className="max-w-[240px] truncate px-2 py-3" title={item.source}>{item.source}</td><td className="px-2 py-3 tabular-nums">{item.VARC}</td><td className="px-2 py-3 tabular-nums">{item.DILR}</td><td className="px-2 py-3 tabular-nums">{item.QA}</td><td className="px-2 py-3 font-semibold tabular-nums">{item.total}</td><td className="px-2 py-3 tabular-nums">{item.accuracyPercent.toFixed(1)}%</td><td className="px-2 py-3 tabular-nums">{item.qaSkippedSolvable}</td></tr>)}</tbody></table></section> : null}
        <section aria-label="Topic dashboard" className="space-y-4 border-t border-white/10 pt-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Topics</h2><p className="text-sm text-slate-400">Weakest first: missed-answer share × average time. Accuracy uses attempted questions; attempt rate uses all presented questions.</p></div><label className="text-sm text-slate-300">Section <select className={`${input} ml-2`} value={section} onChange={(event) => { setSection(event.target.value); setSelected('') }}><option value="all">All</option><option>VARC</option><option>DILR</option><option>QA</option></select></label></div>
          {topics.length ? <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><div className="max-h-[480px] overflow-auto border-y border-white/10"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-[#111827] text-xs text-slate-400"><tr><th className="px-2 py-3">Topic</th><th className="px-2 py-3">Accuracy</th><th className="px-2 py-3">Avg time</th><th className="px-2 py-3">Attempt rate</th></tr></thead><tbody>{topics.map((item) => <tr key={item.key} className={`cursor-pointer border-t border-white/10 hover:bg-white/5 ${active?.key === item.key ? 'bg-blue-950/30' : ''}`} onClick={() => setSelected(item.key)}><td className="px-2 py-3"><button type="button" className="text-left font-medium text-blue-200" onClick={() => setSelected(item.key)}>{item.section} · {item.topic}</button><span className="block text-xs text-slate-500">{item.attempted}/{item.questions} attempted</span></td><td className="px-2 py-3 tabular-nums">{item.attempted ? `${item.accuracyPercent.toFixed(1)}%` : 'N/A'}</td><td className="px-2 py-3 font-mono text-xs">{formatElapsedMs(item.averageTimeMs)}</td><td className="px-2 py-3 tabular-nums">{item.attemptRatePercent.toFixed(0)}%</td></tr>)}</tbody></table></div><div className="min-w-0 border-t border-white/10 pt-4"><h3 className="font-semibold">{active.section} · {active.topic}</h3><p className="mt-1 text-sm text-slate-400">Accuracy by completed attempt</p><LineChart points={active.trend.map((point) => ({ date: point.date, accuracy: point.accuracyPercent }))} label={`${active.topic} accuracy trend`} series={[{ key: 'accuracy', label: 'Accuracy %', color: '#60a5fa' }]} /><p className="text-xs text-slate-500">{active.trend.length} attempts with an answer in this topic</p></div></div> : <p className="py-8 text-center text-slate-400">No topic data for this section yet.</p>}
          {active ? <div aria-label="Source breakdown" className="overflow-x-auto border-t border-white/10 pt-4"><h3 className="mb-2 text-sm font-semibold">{active.section} · {active.topic} by source</h3><table className="w-full max-w-xl text-left text-sm"><thead className="text-xs text-slate-400"><tr><th className="py-2">Source</th><th className="py-2">Accuracy</th><th className="py-2">Avg time</th><th className="py-2">Attempted</th></tr></thead><tbody>{Object.entries(active.bySource).map(([sourceName, stats]) => <tr key={sourceName} className="border-t border-white/10"><th className="py-2 font-medium">{sourceName}</th><td className="py-2 tabular-nums">{stats.attempted ? `${stats.accuracyPercent.toFixed(1)}%` : 'N/A'}</td><td className="py-2 font-mono">{stats.questions ? formatElapsedMs(stats.averageTimeMs) : 'N/A'}</td><td className="py-2 tabular-nums">{stats.attempted}/{stats.questions}</td></tr>)}</tbody></table></div> : null}
        </section>
      </> : null}
    </main>
  </div>
}
