import { useState } from 'react'
import Decimal from 'decimal.js'
import { X } from 'lucide-react'

export default function CatCalculator({ onClose }) {
  const [position, setPosition] = useState({ x: 32, y: 88 })
  const [display, setDisplay] = useState('0')
  const [memory, setMemory] = useState('0')
  const [pending, setPending] = useState(null)
  const [replace, setReplace] = useState(false)

  const press = (key) => {
    if (/^\d$/.test(key) || key === '.') {
      if (key === '.' && !replace && display.includes('.')) return
      setDisplay((value) => replace ? (key === '.' ? '0.' : key) : value === '0' && key !== '.' ? key : value + key)
      setReplace(false)
      return
    }
    if (key === 'C') { setDisplay('0'); setPending(null); setReplace(false); return }
    if (key === '⌫') { setDisplay((value) => value.length > 1 ? value.slice(0, -1) : '0'); return }
    if (key === 'MC') { setMemory('0'); return }
    if (key === 'MR') { setDisplay(memory); setReplace(true); return }
    if (key === 'M+') { setMemory((value) => new Decimal(value).plus(display).toString()); setReplace(true); return }
    if (key === 'M-') { setMemory((value) => new Decimal(value).minus(display).toString()); setReplace(true); return }
    try {
      if (key === '±') { setDisplay((value) => new Decimal(value).negated().toString()); return }
      if (key === '%') { setDisplay((value) => new Decimal(value).div(100).toString()); return }
      if (key === '√') { setDisplay((value) => new Decimal(value).sqrt().toString()); return }
      if (key === '=' || ['+', '−', '×', '÷'].includes(key)) {
        if (pending && !replace) {
          const left = new Decimal(pending.value)
          const right = new Decimal(display)
          const result = pending.operator === '+' ? left.plus(right) : pending.operator === '−' ? left.minus(right) : pending.operator === '×' ? left.times(right) : left.div(right)
          setDisplay(result.toString())
          if (key !== '=') setPending({ value: result.toString(), operator: key })
          else setPending(null)
        } else if (key !== '=') setPending({ value: display, operator: key })
        setReplace(true)
      }
    } catch { setDisplay('Error'); setPending(null); setReplace(true) }
  }

  return (
    <div role="dialog" aria-label="Calculator" className="fixed z-50 w-[280px] rounded-lg border border-slate-600 bg-[#1a1d27] p-3 shadow-2xl"
      style={{ left: `max(0px, min(calc(100vw - 290px), ${position.x}px))`, top: `max(0px, min(calc(100vh - 390px), ${position.y}px))` }}>
      <div className="mb-2 flex cursor-move select-none items-center justify-between text-sm font-semibold text-slate-200"
        onPointerDown={(event) => {
          if (event.target.closest('button')) return
          const target = event.currentTarget
          target.setPointerCapture(event.pointerId)
          const origin = { pointerX: event.clientX, pointerY: event.clientY, x: position.x, y: position.y }
          target.onpointermove = (move) => setPosition({ x: Math.max(0, origin.x + move.clientX - origin.pointerX), y: Math.max(0, origin.y + move.clientY - origin.pointerY) })
          target.onpointerup = () => { target.onpointermove = null; target.onpointerup = null }
        }}>
        <span>Calculator</span><button type="button" aria-label="Close calculator" onClick={onClose}><X size={16} /></button>
      </div>
      <div aria-live="polite" className="mb-2 truncate rounded border border-slate-600 bg-[#0f1117] px-3 py-2 text-right font-mono text-2xl text-white">{display}</div>
      <div className="grid grid-cols-4 gap-1.5">
        {['MC', 'MR', 'M+', 'M-', 'C', '⌫', '%', '√', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '±', '0', '.', '+', '='].map((key) => (
          <button type="button" key={key} onClick={() => press(key)} className={`h-10 rounded border border-slate-600 text-sm font-semibold hover:bg-[#374151] ${key === '=' ? 'col-span-4 bg-blue-600 text-white' : 'bg-[#252b37] text-slate-100'}`}>{key}</button>
        ))}
      </div>
    </div>
  )
}
