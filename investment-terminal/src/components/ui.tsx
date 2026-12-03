import type { ReactNode } from 'react'
import type { Meta } from '../../api/_lib/http'
import { when } from '../lib/format'
import { IS_SNAPSHOT } from '../lib/api'

const FRESHNESS: Record<Meta['freshness'], { label: string; cls: string }> = {
  realtime: { label: 'En vivo', cls: 'bg-emerald-500/15 text-emerald-300' },
  near_realtime: { label: 'Casi en vivo', cls: 'bg-sky-500/15 text-sky-300' },
  delayed: { label: 'Con demora', cls: 'bg-amber-500/15 text-amber-300' },
  close: { label: 'Cierre', cls: 'bg-slate-500/20 text-slate-300' },
}

/** Every number on screen carries this: source, how fresh, when. */
export function SourceBadge({ meta, receivedAt, stale }: { meta: Meta; receivedAt?: number | null; stale?: boolean }) {
  const f = IS_SNAPSHOT ? { label: 'Foto, no en vivo', cls: 'bg-amber-500/15 text-amber-300' } : FRESHNESS[meta.freshness]
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400" title={meta.note}>
      <span className={`rounded px-1.5 py-0.5 font-medium ${f.cls}`}>{f.label}</span>
      <span>
        Fuente:{' '}
        <a className="underline decoration-dotted hover:text-slate-200" href={meta.sourceUrl} target="_blank" rel="noreferrer noopener">
          {meta.source}
        </a>
      </span>
      {meta.dataAt && <span>· dato del {when(meta.dataAt)}</span>}
      {receivedAt && !IS_SNAPSHOT && <span>· actualizado {when(new Date(receivedAt).toISOString())}</span>}
      {meta.currency && <span>· {meta.currency}</span>}
      {stale && <span className="text-amber-300">· no se pudo actualizar, se muestra el último dato</span>}
    </div>
  )
}

export function Panel({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-panel ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-sm font-semibold text-slate-200">{title}</h2>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{children}</div>
}

export function WarnBox({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">{children}</div>
}

export function Stat({ label, value, sub, valueClass = '' }: { label: string; value: ReactNode; sub?: ReactNode; valueClass?: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-1 font-mono text-lg tabular-nums text-slate-100 ${valueClass}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </div>
  )
}

export function Loading() {
  return <div className="py-6 text-center text-sm text-slate-400">Cargando…</div>
}
