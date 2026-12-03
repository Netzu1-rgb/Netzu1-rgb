// One series over time: 2px line, recessive axis, crosshair + tooltip on hover/touch. Single series → no legend.
import { useMemo, useRef, useState } from 'react'
import { when } from '../lib/format'

export default function LineChart({ dates, values, format, label }: { dates: string[]; values: number[]; format: (v: number) => string; label: string }) {
  const box = useRef<SVGSVGElement>(null)
  const [i, setI] = useState<number | null>(null)
  const W = 800
  const H = 220
  const pad = { l: 4, r: 4, t: 12, b: 6 }
  const { min, max, path, x, y } = useMemo(() => {
    const min = Math.min(...values)
    const max = Math.max(...values)
    const span = max - min || 1
    const x = (k: number) => pad.l + (k / Math.max(1, values.length - 1)) * (W - pad.l - pad.r)
    const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b)
    const path = values.map((v, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join('')
    return { min, max, path, x, y }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values])
  if (values.length < 2) return null
  const iMax = values.indexOf(max)
  const iMin = values.indexOf(min)

  function pick(clientX: number) {
    const r = box.current!.getBoundingClientRect()
    const k = Math.round(((clientX - r.left) / r.width) * (values.length - 1))
    setI(Math.max(0, Math.min(values.length - 1, k)))
  }

  return (
    <div className="relative">
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        className="h-56 w-full touch-none"
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setI(null)}
      >
        <line x1={pad.l} x2={W - pad.r} y1={y(values[0])} y2={y(values[0])} stroke="#334155" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={path} fill="none" stroke="#38bdf8" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {i !== null && (
          <>
            <line x1={x(i)} x2={x(i)} y1={pad.t} y2={H - pad.b} stroke="#64748b" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      <div className="flex justify-between text-[11px] text-slate-500">
        <span>{when(dates[0])}</span>
        <span>{when(dates.at(-1))}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 text-[11px] text-slate-400">
        <span>
          Máximo {format(max)} ({when(dates[iMax])})
        </span>
        <span>
          Mínimo {format(min)} ({when(dates[iMin])})
        </span>
        <span>Línea punteada: precio al inicio del gráfico</span>
      </div>
      {i !== null && (
        <div
          className="pointer-events-none absolute top-0 rounded-md border border-line bg-panel/95 px-2 py-1 text-xs shadow-lg"
          style={{ left: `${Math.min(78, Math.max(0, (i / (values.length - 1)) * 100 - 8))}%` }}
        >
          <div className="text-slate-400">{when(dates[i])}</div>
          <div className="font-mono text-slate-100">{format(values[i])}</div>
        </div>
      )}
    </div>
  )
}
