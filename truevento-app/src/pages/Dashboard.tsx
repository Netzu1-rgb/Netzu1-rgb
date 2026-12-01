import { instructorKey } from '../lib/instructors'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../context/AuthContext'
import PeriodFilter from '../components/PeriodFilter'
import { ErrorBox, Icon, Loading, OfflineNote, PageHeader, Stat } from '../components/ui'
import { fetchClasses, fetchFirstClassDate, fetchTrips, fetchPendingPayouts, fetchPriceless, fetchRequests, fetchStudents } from '../lib/api'
import { useData } from '../lib/useData'
import { chartBuckets, describePeriod, today, type Period } from '../lib/dates'
import { formatHours, formatMoney, formatNumber, sumAmounts, sumHours } from '../lib/money'
import type { ClassRow, Trip } from '../lib/types'
import { tripMoney } from '../lib/trips'

// logo palette: blue for what is charged, violet for what the school keeps, pink for instructor pay
const SKY = '#4f5fe6'
const PROFIT = '#7a3fe0'
const SPLIT_SCHOOL = '#5b5fe8'
const SPLIT_PAY = '#e64e86'
const AXIS = { fontSize: 13, fill: 'var(--color-ink-soft)' }
const TOOLTIP = {
  contentStyle: { background: 'var(--color-surface)', border: '1px solid var(--color-line)', borderRadius: 12, color: 'var(--color-ink)' },
  labelStyle: { color: 'var(--color-heading)', fontWeight: 600 },
  itemStyle: { color: 'var(--color-ink)' },
}

export default function Dashboard() {
  const { isAdmin, session, currency, profile } = useAuth()
  const uid = session!.user.id
  // opens on the whole history: from the first class to today (a range the person can change)
  const [period, setPeriod] = useState<Period>(() => ({ kind: 'custom', from: `${today().slice(0, 4)}-01-01`, to: today() }))
  const [chosen, setChosen] = useState(false)
  const first = useData(`${uid}:first-class`, fetchFirstClassDate)
  useEffect(() => {
    if (!chosen && first.data) setPeriod({ kind: 'custom', from: first.data < today() ? first.data : today(), to: today() })
  }, [first.data, chosen])
  const choose = (p: Period) => { setChosen(true); setPeriod(p) }

  const classes = useData(`${uid}:classes:${period.from}:${period.to}`, () => fetchClasses({ from: period.from, to: period.to }))
  const pending = useData(`${uid}:pending-payouts`, fetchPendingPayouts)
  const students = useData(`${uid}:students`, fetchStudents)
  // trips (admins): what the students paid for them minus what the school spent (driver, food…)
  const trips = useData(isAdmin ? `${uid}:trips:${period.from}:${period.to}` : null, () => fetchTrips({ from: period.from, to: period.to }))
  const tripRows = useMemo(() => (trips.data ?? []).filter((t) => t.status !== 'cancelled'), [trips.data])
  const tripTotals = useMemo(() => {
    const ms = tripRows.map(tripMoney)
    return { count: tripRows.length, income: sumAmounts(ms.map((m) => m.income)), expenses: sumAmounts(ms.map((m) => m.expenses)), profit: sumAmounts(ms.map((m) => m.profit)) }
  }, [tripRows])

  const rows = classes.data ?? []
  const totals = useMemo(() => ({
    revenue: sumAmounts(rows.map((r) => r.total_amount)),
    pay: sumAmounts(rows.map((r) => r.instructor_pay)),
    profit: sumAmounts(rows.map((r) => r.school_profit)),
    hours: sumHours(rows.map((r) => r.hours)),
    classes: rows.length,
    studentsInPeriod: new Set(rows.map((r) => r.student_id)).size,
  }), [rows])
  const pendingTotal = sumAmounts((pending.data ?? []).map((p) => p.instructor_pay))

  const series = useMemo(() => buildSeries(rows, period, tripRows), [rows, period, tripRows])
  const byInstructor = useMemo(() => {
    const m = new Map<string, { name: string; hours: number }>()
    for (const r of rows) {
      // one bar per person: the same name adds up even if saved twice
      const k = instructorKey(r.instructor?.full_name ?? r.instructor_id)
      const cur = m.get(k) ?? { name: r.instructor?.full_name ?? '—', hours: 0 }
      cur.hours = sumHours([cur.hours, r.hours])
      m.set(k, cur)
    }
    return [...m.values()].sort((a, b) => b.hours - a.hours)
  }, [rows])

  const firstName = (profile?.full_name ?? '').split(' ')[0]

  return (
    <div>
      <PageHeader title={isAdmin ? 'Resumen de la escuela' : `Hola${firstName ? `, ${firstName}` : ''}`}
        subtitle={isAdmin ? undefined : 'Tu actividad en la escuela'}
        action={<Link to="/registrar" className="btn-primary hidden sm:inline-flex"><Icon name="plus" /> Registrar clase</Link>} />

      {isAdmin && <RequestsBanner />}
      <div className="mb-4"><PeriodFilter value={period} onChange={choose} /></div>
      {classes.offline && <OfflineNote savedAt={classes.savedAt} />}
      {classes.error && <div className="mb-4"><ErrorBox message={classes.error} onRetry={classes.reload} /></div>}

      {classes.loading && !classes.data ? <Loading /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {isAdmin ? (
              <>
                <Stat tone="dark" label="Ingresos totales" value={formatMoney(totals.revenue + tripTotals.income, currency)} hint={describePeriod(period)} />
                <Stat tone="violet" label="Ganancia neta" value={formatMoney(totals.profit + tripTotals.profit, currency)}
                  hint={`Pagos a instructores: ${formatMoney(totals.pay, currency)}${tripTotals.expenses ? ` · gastos de trips: ${formatMoney(tripTotals.expenses, currency)}` : ''}`} />
                <Stat label="Horas de clase" value={formatHours(totals.hours)} />
                <Stat label="Clases realizadas" value={formatNumber(totals.classes)} />
                <Stat label="Alumnos registrados" value={formatNumber(students.data?.length ?? 0)}
                  hint={`${totals.studentsInPeriod} con clases en el período`} />
                <Link to="/trips" className="block">
                  <Stat label="Trips" value={formatMoney(tripTotals.profit, currency)}
                    hint={`${tripTotals.count} ${tripTotals.count === 1 ? 'trip' : 'trips'} · cobrado ${formatMoney(tripTotals.income, currency)} · gastos ${formatMoney(tripTotals.expenses, currency)} →`} />
                </Link>
                <Link to="/liquidaciones" className="block">
                  <Stat tone="coral" label="Pendiente a externos" value={formatMoney(pendingTotal, currency)}
                    hint="Todas las clases sin liquidar →" />
                </Link>
              </>
            ) : (
              <>
                <Stat tone="dark" label="Mis clases" value={formatNumber(totals.classes)} hint={describePeriod(period)} />
                <Stat tone="sky" label="Mis horas" value={formatHours(totals.hours)} />
                <Stat label="Ingresos generados" value={formatMoney(totals.revenue, currency)} />
                {pending.data && pending.data.length > 0 ? (
                  <Stat tone="coral" label="Pago pendiente" value={formatMoney(pendingTotal, currency)} hint="Clases aún no liquidadas" />
                ) : (
                  <Stat label="Mi pago del período" value={formatMoney(totals.pay, currency)} />
                )}
              </>
            )}
          </div>

          {rows.length === 0 ? (
            <div className="card mt-4 flex flex-col items-center px-6 py-10 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand-deep"><Icon name="trend" className="h-7 w-7" /></div>
              <h2 className="mt-3 text-lg font-semibold text-heading">Todavía no hay clases en {describePeriod(period).toLowerCase()}</h2>
              <p className="mt-1 max-w-sm text-sm text-ink-mute">Cuando registres clases, acá vas a ver cuánto se cobró, cuánto le quedó a la escuela y las horas de cada instructor.</p>
              <Link to="/registrar" className="btn-primary mt-5"><Icon name="plus" /> Registrar clase</Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <ChartCard title={isAdmin ? '¿Cuánto se cobró?' : 'Ingresos que generaste'}
                subtitle={`Total cobrado a alumnos ${series.unit} · ${describePeriod(period)}`}>
                <MoneyBars data={series.data} dataKey="revenue" color={SKY} currency={currency} name="Cobrado" />
              </ChartCard>

              {isAdmin && (
                <ChartCard title="¿Cuánto le quedó a la escuela?"
                  subtitle={`Ganancia ${series.unit}: lo cobrado menos lo que se paga a instructores`}>
                  <MoneyBars data={series.data} dataKey="profit" color={PROFIT} currency={currency} name="Ganancia" />
                </ChartCard>
              )}

              {isAdmin && (
                <ChartCard title="Horas por instructor" subtitle={describePeriod(period)}>
                  <ResponsiveContainer width="100%" height={Math.max(130, byInstructor.length * 52)}>
                    <BarChart data={byInstructor} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" tick={{ ...AXIS, fill: 'var(--color-ink)', fontWeight: 600 }} width={130} tickLine={false} axisLine={false} />
                      <Tooltip {...TOOLTIP} cursor={{ fill: 'rgba(109,75,233,0.08)' }} formatter={(v) => [formatHours(Number(v)), 'Horas']} />
                      <Bar dataKey="hours" fill={SKY} radius={[0, 6, 6, 0]} barSize={26}>
                        <LabelList dataKey="hours" position="right" formatter={(v: unknown) => formatHours(Number(v))}
                          style={{ fontSize: 13, fontWeight: 700, fill: 'var(--color-ink)' }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              )}

              {isAdmin && (
                <ChartCard title="¿A dónde va lo cobrado?" subtitle="Parte que queda en la escuela y parte que se paga a instructores">
                  <RevenueSplit school={totals.profit} pay={totals.pay} currency={currency} />
                </ChartCard>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-heading">{title}</h2>
        {subtitle && <p className="text-sm text-ink-mute">{subtitle}</p>}
      </div>
      {children}
    </section>
  )
}

interface SeriesPoint { label: string; title: string; revenue: number; profit: number }

/** Bars with the amount written on top of each one, so the chart reads without hovering. */
function MoneyBars({ data, dataKey, color, currency, name }: {
  data: SeriesPoint[]; dataKey: 'revenue' | 'profit'; color: string; currency: string; name: string
}) {
  const short = (v: unknown) => (Number(v) === 0 ? '' : compactMoney(Number(v), currency))
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 24, right: 18, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line-strong)' }} interval="preserveStartEnd" minTickGap={6} />
        <YAxis tick={{ ...AXIS, fontSize: 12 }} tickLine={false} axisLine={false} width={62}
          tickFormatter={(v: number) => compactMoney(v, currency)} />
        <Tooltip {...TOOLTIP} cursor={{ fill: 'rgba(109,75,233,0.08)' }}
          labelFormatter={(_l, p) => (p?.[0]?.payload as SeriesPoint | undefined)?.title ?? ''}
          formatter={(v) => [formatMoney(Number(v), currency), name]} />
        <Bar dataKey={dataKey} fill={color} radius={[6, 6, 0, 0]} maxBarSize={56}>
          <LabelList dataKey={dataKey} position="top" formatter={short} style={{ fontSize: 12, fontWeight: 700, fill: 'var(--color-ink)' }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function RevenueSplit({ school, pay, currency }: { school: number; pay: number; currency: string }) {
  const total = school + pay
  const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0)
  const parts = [
    { label: 'Ganancia de la escuela', value: school, color: SPLIT_SCHOOL },
    { label: 'Pagos a instructores externos', value: pay, color: SPLIT_PAY },
  ]
  return (
    <div>
      <div className="flex h-10 w-full gap-0.5 overflow-hidden rounded-lg" role="img"
        aria-label={parts.map((p) => `${p.label} ${pct(p.value)}%`).join(', ')}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
            className={`flex items-center justify-center text-sm font-bold ${p.color === SPLIT_PAY ? 'text-[#110d24]' : 'text-white'}`}
            title={`${p.label}: ${formatMoney(p.value, currency)}`}>
            {pct(p.value) >= 12 ? `${pct(p.value)}%` : ''}
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-3">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-3 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="flex-1 text-ink-soft">{p.label}</span>
            <span className="tabular font-semibold text-ink">{formatMoney(p.value, currency)}</span>
            <span className="tabular w-10 text-right text-ink-mute">{pct(p.value)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function compactMoney(v: number, currency: string) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1,
  }).format(v)
}

function buildSeries(rows: ClassRow[], period: Period, trips: Trip[] = []) {
  const { buckets, keyOf, unit } = chartBuckets(period.from, period.to)
  const acc = new Map(buckets.map((b) => [b.key, { label: b.label, title: b.title, revenue: [] as number[], profit: [] as number[] }]))
  for (const r of rows) {
    const b = acc.get(keyOf(r.class_date))
    if (b) {
      b.revenue.push(r.total_amount)
      b.profit.push(r.school_profit)
    }
  }
  for (const t of trips) {
    const b = acc.get(keyOf(t.trip_date))
    if (b) {
      const m = tripMoney(t)
      b.revenue.push(m.income)
      b.profit.push(m.profit)
    }
  }
  return {
    unit,
    data: [...acc.values()].map((b) => ({ label: b.label, title: b.title, revenue: sumAmounts(b.revenue), profit: sumAmounts(b.profit) })),
  }
}

/** New class requests from the students app, at the top of the dashboard. */
function RequestsBanner() {
  return <><PricelessBanner /><NewRequestsBanner /></>
}

/** Confirmed classes whose student has no price per hour: pending until it is set. */
function PricelessBanner() {
  const { session } = useAuth()
  const priceless = useData(`${session!.user.id}:priceless`, fetchPriceless)
  const groups = priceless.data ?? []
  if (!groups.length) return null
  const n = groups.reduce((a, g) => a + g.lessons.length, 0)
  return (
    <Link to="/solicitudes#sin-precio" className="mb-4 flex items-center gap-3 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-coral-ink transition hover:brightness-[0.98]">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coral text-white"><Icon name="alert" className="h-5 w-5" /></span>
      <span className="flex-1">
        <b className="block">{n === 1 ? '1 clase sin precio' : `${n} clases sin precio`}</b>
        <span className="text-sm">{groups.map((g) => g.student.full_name).join(', ')}: completá el precio por hora.</span>
      </span>
      <Icon name="chevronRight" className="h-5 w-5" />
    </Link>
  )
}

function NewRequestsBanner() {
  const { session } = useAuth()
  const requests = useData(`${session!.user.id}:requests`, fetchRequests)
  const n = requests.data?.length ?? 0
  if (!n) return null
  const fresh = requests.data!.filter((r) => r.student.hourly_rate == null).length
  return (
    <Link to="/solicitudes" className="mb-4 flex items-center gap-3 rounded-2xl border border-coral/30 bg-coral-soft px-4 py-3 text-coral-ink transition hover:brightness-[0.98]">
      <span className="pulse grid h-9 min-w-9 place-items-center rounded-full bg-coral px-2 font-display font-bold text-white">{n}</span>
      <span className="flex-1">
        <b className="block">{n === 1 ? '1 clase pedida desde la app' : `${n} clases pedidas desde la app`}</b>
        <span className="text-sm">{fresh ? `${fresh === 1 ? '1 alumno nuevo' : `${fresh} alumnos nuevos`}: poné el precio y confirmá.` : 'Revisá y confirmá.'}</span>
      </span>
      <Icon name="chevronRight" />
    </Link>
  )
}
