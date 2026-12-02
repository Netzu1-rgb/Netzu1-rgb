import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { EmptyState, ErrorBox, Field, Icon, Loading, PageHeader, Spinner } from '../components/ui'
import { createTrip, fetchTripExpenseHistory, fetchTrips } from '../lib/api'
import { formatDate, today } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { formatMoney } from '../lib/money'
import { EXPENSE_KIND, TRIP_STATUS, tripMoney } from '../lib/trips'
import { useData } from '../lib/useData'
import type { TripExpenseKind } from '../lib/types'
import { SCHOOL } from '../school'

/** Trips: the days out (e.g. Full day en la lagoa) and what each driver or place was paid. */
export default function Trips() {
  const { session, currency } = useAuth()
  const uid = session!.user.id
  const [tab, setTab] = useState<'trips' | 'names'>('trips')
  const [creating, setCreating] = useState(false)
  const trips = useData(`${uid}:trips`, () => fetchTrips())

  return (
    <div>
      <PageHeader title="Trips" subtitle="Full days y salidas: alumnos, gastos y clases de cada día."
        action={<button type="button" className="btn-primary" onClick={() => setCreating(true)}><Icon name="plus" /> Nuevo trip</button>} />
      {creating && <NewTrip onClose={() => setCreating(false)} />}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1" role="tablist">
        {([['trips', 'Trips'], ['names', 'Pagos por nombre']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-lg text-sm font-semibold transition ${tab === k ? 'bg-surface text-heading shadow' : 'text-ink-mute'}`}>{label}</button>
        ))}
      </div>
      {tab === 'trips' ? (
        trips.loading && !trips.data ? <Loading />
          : trips.error ? <ErrorBox message={trips.error} onRetry={() => void trips.reload()} />
            : !trips.data?.length ? <EmptyState title="Todavía no hay trips" text="Creá el primero con “Nuevo trip”." />
              : (
                <div className="space-y-3">
                  {trips.data.map((t) => {
                    const m = tripMoney(t)
                    return (
                      <Link key={t.id} to={`/trips/${t.id}`} className="card block p-4 transition hover:border-brand/50">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm text-ink-mute">{formatDate(t.trip_date)}</div>
                            <div className="truncate text-lg font-semibold text-heading">{t.title}</div>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${t.status === 'done' ? 'bg-[#11803f]/10 text-[#11803f]' : t.status === 'cancelled' ? 'bg-coral/10 text-coral' : 'bg-brand-soft text-brand-deep'}`}>{TRIP_STATUS[t.status]}</span>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                          <div><div className="text-ink-mute">Alumnos</div><div className="font-semibold">{t.participants.length}</div></div>
                          <div><div className="text-ink-mute">Gastos</div><div className="font-semibold">{formatMoney(m.expenses, currency)}</div></div>
                          <div><div className="text-ink-mute">Ganancia</div><div className={`font-semibold ${m.profit < 0 ? 'text-coral' : 'text-heading'}`}>{formatMoney(m.profit, currency)}</div></div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )
      ) : <NamesHistory />}
    </div>
  )
}

function NewTrip({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [date, setDate] = useState(today())
  const [title, setTitle] = useState(SCHOOL.trip.name.es)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!date) return setError('Elegí la fecha del trip.')
    setBusy(true); setError(null)
    try { navigate(`/trips/${await createTrip({ trip_date: date, title })}`) } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="card mb-4 space-y-4 p-4">
      <h2 className="font-semibold text-heading">Nuevo trip</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fecha">{(id) => <input id={id} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Field label="Nombre">{(id) => <input id={id} className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      </div>
      {error && <ErrorBox message={error} />}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn-primary flex-[2]" disabled={busy}>{busy && <Spinner />} Crear trip</button>
      </div>
    </form>
  )
}

/** What each driver, place or other expense was paid, trip by trip. */
function NamesHistory() {
  const { session, currency } = useAuth()
  const rows = useData(`${session!.user.id}:trip-expenses`, fetchTripExpenseHistory)
  const [open, setOpen] = useState<string | null>(null)
  const groups = useMemo(() => {
    const map = new Map<string, { kind: TripExpenseKind; name: string; total: number; items: { date: string; title: string; amount: number }[] }>()
    for (const r of rows.data ?? []) {
      const key = `${r.kind}:${r.name.trim().toLowerCase()}`
      const g = map.get(key) ?? { kind: r.kind, name: r.name, total: 0, items: [] }
      g.total += r.amount
      g.items.push({ date: r.trip?.trip_date ?? '', title: r.trip?.title ?? '', amount: r.amount })
      map.set(key, g)
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total)
  }, [rows.data])
  if (rows.loading && !rows.data) return <Loading />
  if (rows.error) return <ErrorBox message={rows.error} onRetry={() => void rows.reload()} />
  if (!groups.length) return <EmptyState title="Todavía no hay pagos" text="Aparecen acá cuando cargás el conductor o la comida de un trip." />
  return (
    <div className="space-y-2">
      {groups.map(([key, g]) => (
        <div key={key} className="card">
          <button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{EXPENSE_KIND[g.kind]}</div>
              <div className="truncate font-semibold text-heading">{g.name}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-heading">{formatMoney(g.total, currency)}</div>
              <div className="text-xs text-ink-mute">{g.items.length} {g.items.length === 1 ? 'trip' : 'trips'}</div>
            </div>
          </button>
          {open === key && (
            <ul className="border-t border-line px-4 py-2 text-sm">
              {g.items.map((it, i) => (
                <li key={i} className="flex justify-between py-1.5"><span className="text-ink-soft">{it.date ? formatDate(it.date) : '—'} · {it.title}</span><span className="font-medium">{formatMoney(it.amount, currency)}</span></li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}
