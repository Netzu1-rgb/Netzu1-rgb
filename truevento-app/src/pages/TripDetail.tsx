import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import InstructorPicker, { choiceError, choicePay, emptyChoice, resolveInstructor, type InstructorChoice } from '../components/InstructorPicker'
import { useAuth } from '../context/AuthContext'
import { EmptyState, ErrorBox, Field, Icon, Loading, Spinner, Stat, useConfirm, useToast } from '../components/ui'
import {
  addTripExpense, addTripParticipant, createClass, deleteTrip, fetchInstructors, fetchStudents, fetchTrip, fetchTripExpenseHistory,
  linkTripClass, removeTripExpense, removeTripParticipant, updateTrip, updateTripParticipant,
} from '../lib/api'
import { formatDate } from '../lib/dates'
import { friendlyError } from '../lib/errors'
import { classAmounts, formatHours, fromCents, formatMoney, hasAtMostTwoDecimals, parseDecimal, parseHours } from '../lib/money'
import { EXPENSE_KIND, TRIP_STATUS, tripClassMoney, tripMoney } from '../lib/trips'
import { useData } from '../lib/useData'
import type { TripExpenseKind, TripStatus } from '../lib/types'

const money = (s: string) => { const n = parseDecimal(s); return n !== null && n >= 0 && hasAtMostTwoDecimals(n) ? n : null }

/** One trip: who went and what they paid, what the school spent, and the classes given that day. */
export default function TripDetail() {
  const { id = '' } = useParams()
  const { session, currency } = useAuth()
  const uid = session!.user.id
  const navigate = useNavigate()
  const confirm = useConfirm()
  const toast = useToast()
  const data = useData(`${uid}:trip:${id}`, () => fetchTrip(id))
  const students = useData(`${uid}:students`, fetchStudents)
  const instructors = useData(`${uid}:instructors`, fetchInstructors)
  const reload = () => void data.reload()

  if (data.loading && !data.data) return <Loading />
  if (data.error) return <ErrorBox message={data.error} onRetry={reload} />
  if (!data.data) return <EmptyState title="Trip inexistente" action={<Link to="/trips" className="btn-ghost">Volver a trips</Link>} />
  const { trip, classes } = data.data
  const m = tripMoney(trip)
  const c = tripClassMoney(classes)

  async function setStatus(status: TripStatus) {
    try { await updateTrip(trip.id, { status }); reload() } catch (err) { toast(friendlyError(err), 'error') }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link to="/trips" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-deep"><Icon name="chevronLeft" className="h-4 w-4" /> Trips</Link>
        <div className="text-sm text-ink-mute">{formatDate(trip.trip_date)}</div>
        <h1 className="font-display text-2xl font-bold text-heading">{trip.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Estado del trip">
          {(Object.keys(TRIP_STATUS) as TripStatus[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={trip.status === s} onClick={() => void setStatus(s)}
              className={trip.status === s ? 'chip-on' : 'chip'}>{TRIP_STATUS[s]}</button>
          ))}
        </div>
      </div>

      {/* the money of the day */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="dark" label="Cobrado del trip" value={formatMoney(m.income, currency)} hint={`${trip.participants.length} alumnos`} />
        <Stat label="Gastos" value={formatMoney(m.expenses, currency)} hint={`Conductor ${formatMoney(m.driver, currency)} · Comida ${formatMoney(m.food, currency)}`} />
        <Stat label="Clases del trip" value={formatHours(c.hours)} hint={`${c.count} clases · ${formatMoney(c.revenue, currency)} · instructores ${formatMoney(c.pay, currency)}`} />
        <Stat tone="violet" label="Le quedó a la escuela" value={formatMoney(m.profit + c.profit, currency)} hint={`Trip ${formatMoney(m.profit, currency)} + clases ${formatMoney(c.profit, currency)}`} />
      </div>

      <Participants trip={trip} participants={trip.participants} students={students.data ?? []} onChanged={reload} />
      <Expenses tripId={trip.id} expenses={trip.expenses} onChanged={reload} />
      <TripClasses trip={trip} classes={classes} students={students.data ?? []} instructors={instructors.data ?? []} onChanged={reload} />

      <button type="button" className="btn-ghost w-full text-coral" onClick={async () => {
        if (!(await confirm({ title: 'Borrar trip', message: 'Se borran los alumnos y gastos de este trip. Las clases quedan registradas.', confirmLabel: 'Borrar' }))) return
        try { await deleteTrip(trip.id); navigate('/trips', { replace: true }) } catch (err) { toast(friendlyError(err), 'error') }
      }}><Icon name="trash" /> Borrar trip</button>
    </div>
  )
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="text-lg font-semibold text-heading">{title}</h2>
      {subtitle && <p className="mb-3 text-sm text-ink-mute">{subtitle}</p>}
      {children}
    </section>
  )
}

function Participants({ trip, participants, students, onChanged }: {
  trip: import('../lib/types').Trip; participants: import('../lib/types').TripParticipant[]; students: import('../lib/types').Student[]; onChanged: () => void
}) {
  const { currency } = useAuth()
  const toast = useToast()
  const [student, setStudent] = useState('')
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const free = students.filter((s) => !participants.some((p) => p.student_id === s.id))
  async function add(e: FormEvent) {
    e.preventDefault(); setError(null)
    if (!student) return setError('Elegí el alumno.')
    const p = money(price)
    if (p === null) return setError('Escribí cuánto pagó por el trip (lo acordado, 0 si nada).')
    setBusy(true)
    try { await addTripParticipant(trip.id, student, p); setStudent(''); setPrice(''); onChanged() } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }
  return (
    <Section title="Alumnos del trip" subtitle="Cada uno con el precio que acordó (descuentos incluidos).">
      <ul className="divide-y divide-line">
        {participants.map((p) => <ParticipantRow key={p.id} p={p} trip={trip} currency={currency} onChanged={onChanged} onError={(m) => toast(m, 'error')} />)}
      </ul>
      <form onSubmit={add} className="mt-3 grid gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <Field label="Alumno">{(id) => (
          <select id={id} className="input" value={student} onChange={(e) => setStudent(e.target.value)}>
            <option value="">Elegí un alumno…</option>
            {free.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        )}</Field>
        <Field label="Pagó por el trip">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
        <button type="submit" className="btn-dark" disabled={busy}>{busy && <Spinner />} Agregar</button>
      </form>
      {error && <div className="mt-3"><ErrorBox message={error} /></div>}
    </Section>
  )
}

function ParticipantRow({ p, trip, currency, onChanged, onError }: {
  p: import('../lib/types').TripParticipant; trip: import('../lib/types').Trip; currency: string; onChanged: () => void; onError: (m: string) => void
}) {
  const { session } = useAuth()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(p.price).replace('.', ','))
  const [registering, setRegistering] = useState(false)
  // the class hours the student asked for in the app: registered as a normal class once given
  async function registerClass() {
    if (!p.class_instructor_id || p.class_rate == null) return onError('Falta el instructor o el precio de la clase.')
    setRegistering(true)
    try {
      const id = crypto.randomUUID()
      const res = await createClass({ id, student_id: p.student_id, instructor_id: p.class_instructor_id, class_date: trip.trip_date, hours: p.class_hours ?? 0,
        student_rate: p.class_rate, instructor_rate: p.class_pay ?? undefined, notes: `Trip: ${trip.title}`, trip_id: trip.id }, session!.user.id)
      if (res === 'queued') return toast('Sin conexión: la clase se guarda cuando vuelva internet. Después marcala de nuevo.')
      await linkTripClass(p.id, id)
      toast('Clase del trip registrada.')
      onChanged()
    } catch (err) { onError(friendlyError(err)) } finally { setRegistering(false) }
  }
  return (
    <li className="py-2.5">
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0 truncate font-medium">{p.student?.full_name ?? 'Alumno'}</span>
      {editing ? (
        <span className="flex items-center gap-2">
          <input aria-label="Precio" className="input w-28" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="button" className="btn-dark px-3" onClick={async () => {
            const n = money(value); if (n === null) return onError('Escribí un precio válido.')
            try { await updateTripParticipant(p.id, n); setEditing(false); onChanged() } catch (err) { onError(friendlyError(err)) }
          }}>Guardar</button>
        </span>
      ) : (
        <span className="flex items-center gap-1">
          <button type="button" className="rounded-lg px-2 py-1 font-semibold text-heading hover:bg-surface-2" onClick={() => setEditing(true)} aria-label="Cambiar precio">{formatMoney(p.price, currency)}</button>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-mute hover:bg-surface-2" aria-label={`Quitar a ${p.student?.full_name ?? 'alumno'}`}
            onClick={async () => { try { await removeTripParticipant(p.id); onChanged() } catch (err) { onError(friendlyError(err)) } }}><Icon name="x" className="h-4 w-4" /></button>
        </span>
      )}
    </div>
    {(p.class_hours ?? 0) > 0 && (
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
        <span className="text-ink-soft">Clase pedida: <b className="font-semibold text-ink">{formatHours(p.class_hours ?? 0)}</b>
          {p.class_instructor?.full_name ? <> con <b className="font-semibold text-ink">{p.class_instructor.full_name}</b></> : null}
          {p.class_rate != null ? <> · {formatMoney(p.class_rate, currency)}/h</> : null}</span>
        {p.class_id
          ? <span className="inline-flex items-center gap-1 font-semibold text-[#11803f]"><Icon name="check" className="h-4 w-4" /> Clase registrada</span>
          : <button type="button" className="btn-dark min-h-9 px-3 py-1.5 text-sm" disabled={registering} onClick={() => void registerClass()}>{registering && <Spinner />} Registrar clase</button>}
      </div>
    )}
    </li>
  )
}

function Expenses({ tripId, expenses, onChanged }: { tripId: string; expenses: import('../lib/types').TripExpense[]; onChanged: () => void }) {
  const { session, currency } = useAuth()
  const toast = useToast()
  const history = useData(`${session!.user.id}:trip-expenses`, fetchTripExpenseHistory)
  const [kind, setKind] = useState<TripExpenseKind>('driver')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // names already used for this kind (the same driver or place, written the same way)
  const names = useMemo(() => [...new Set((history.data ?? []).filter((h) => h.kind === kind).map((h) => h.name))].sort(), [history.data, kind])
  async function add(e: FormEvent) {
    e.preventDefault(); setError(null)
    if (!name.trim()) return setError(kind === 'driver' ? 'Escribí el nombre del conductor.' : 'Escribí a quién se le pagó.')
    const a = money(amount)
    if (a === null) return setError('Escribí cuánto se pagó.')
    setBusy(true)
    try { await addTripExpense(tripId, kind, name, a); setName(''); setAmount(''); onChanged(); void history.reload() } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }
  return (
    <Section title="Gastos del trip" subtitle="Lo que pagó la escuela. Cada nombre suma su historial en “Pagos por nombre”.">
      <ul className="divide-y divide-line">
        {expenses.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0"><span className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{EXPENSE_KIND[e.kind]}</span> <span className="font-medium">{e.name}</span></span>
            <span className="flex items-center gap-1">
              <span className="font-semibold text-heading">{formatMoney(e.amount, currency)}</span>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-mute hover:bg-surface-2" aria-label={`Quitar gasto ${e.name}`}
                onClick={async () => { try { await removeTripExpense(e.id); onChanged() } catch (err) { toast(friendlyError(err), 'error') } }}><Icon name="x" className="h-4 w-4" /></button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 grid gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[10rem_1fr_9rem_auto] sm:items-end">
        <Field label="Tipo">{(id) => (
          <select id={id} className="input" value={kind} onChange={(e) => setKind(e.target.value as TripExpenseKind)}>
            {(Object.keys(EXPENSE_KIND) as TripExpenseKind[]).map((k) => <option key={k} value={k}>{EXPENSE_KIND[k]}</option>)}
          </select>
        )}</Field>
        <Field label={kind === 'driver' ? 'Conductor' : kind === 'food' ? 'Lugar' : 'Concepto'}>{(id) => (
          <>
            <input id={id} className="input" list={`${id}-names`} autoCapitalize="words" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            <datalist id={`${id}-names`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
          </>
        )}</Field>
        <Field label="Monto">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <button type="submit" className="btn-dark" disabled={busy}>{busy && <Spinner />} Agregar</button>
      </form>
      {error && <div className="mt-3"><ErrorBox message={error} /></div>}
    </Section>
  )
}

function TripClasses({ trip, classes, students, instructors, onChanged }: {
  trip: import('../lib/types').Trip; classes: import('../lib/types').ClassRow[]; students: import('../lib/types').Student[]
  instructors: import('../lib/types').Instructor[]; onChanged: () => void
}) {
  const { session, currency } = useAuth()
  const toast = useToast()
  const [student, setStudent] = useState('')
  const [choice, setChoice] = useState<InstructorChoice>(emptyChoice)
  const [hours, setHours] = useState('')
  const [rate, setRate] = useState('')
  const [pay, setPay] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inTrip = students.filter((s) => trip.participants.some((p) => p.student_id === s.id))
  const defaultPay = choicePay(instructors, choice)
  const h = parseHours(hours)
  const r = money(rate)
  const pr = pay.trim() ? money(pay) : defaultPay
  const amounts = h && r !== null && pr !== null ? classAmounts(h, r, pr) : null

  async function add(e: FormEvent) {
    e.preventDefault(); setError(null)
    if (!student) return setError('Elegí el alumno (primero agregalo al trip).')
    const ce = choiceError(instructors, choice); if (ce) return setError(ce)
    if (!h) return setError('Escribí las horas de clase (por ejemplo 1:30).')
    if (r === null) return setError('Escribí el precio por hora para el alumno.')
    if (pr === null) return setError('Escribí cuánto se le paga por hora al instructor.')
    setBusy(true)
    try {
      const who = await resolveInstructor(instructors, choice, session!.user.id)
      const res = await createClass({ id: crypto.randomUUID(), student_id: student, instructor_id: who, class_date: trip.trip_date, hours: h,
        student_rate: r, instructor_rate: pr, notes: `Trip: ${trip.title}`, trip_id: trip.id }, session!.user.id)
      toast(res === 'queued' ? 'Sin conexión: la clase se guarda cuando vuelva internet.' : 'Clase del trip registrada.')
      setStudent(''); setChoice(emptyChoice); setHours(''); setRate(''); setPay(''); onChanged()
    } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }
  return (
    <Section title="Clases dentro del trip" subtitle="Se suman a las horas del alumno y a la liquidación del instructor, como cualquier clase.">
      <ul className="divide-y divide-line">
        {classes.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0"><span className="font-medium">{c.student?.full_name}</span> <span className="text-ink-mute">· {c.instructor?.full_name} · {formatHours(c.hours)}</span></span>
            <span className="text-right"><span className="font-semibold">{formatMoney(c.total_amount, currency)}</span><br /><span className="text-xs text-ink-mute">instructor {formatMoney(c.instructor_pay, currency)}</span></span>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 space-y-3 rounded-xl bg-surface-2 p-3">
        <Field label="Alumno">{(id) => (
          <select id={id} className="input" value={student} onChange={(e) => {
            setStudent(e.target.value)
            const s = students.find((x) => x.id === e.target.value)
            if (s?.hourly_rate != null && !rate) setRate(String(s.hourly_rate).replace('.', ','))
          }}>
            <option value="">{inTrip.length ? 'Elegí un alumno del trip…' : 'Primero agregá alumnos al trip'}</option>
            {inTrip.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        )}</Field>
        <InstructorPicker instructors={instructors} value={choice} onChange={setChoice} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Horas">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="1:30" value={hours} onChange={(e) => setHours(e.target.value)} />}</Field>
          <Field label="Precio por hora (alumno)">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
          <Field label="Pago por hora (instructor)" hint={defaultPay !== null && !pay ? `Su pago habitual: ${formatMoney(defaultPay, currency)}` : undefined}>
            {(id) => <input id={id} className="input" inputMode="decimal" placeholder={defaultPay !== null ? String(defaultPay).replace('.', ',') : '0,00'} value={pay} onChange={(e) => setPay(e.target.value)} />}
          </Field>
        </div>
        {amounts && <p className="text-sm text-ink-soft">Alumno paga <b>{formatMoney(fromCents(amounts.totalCents), currency)}</b> · instructor cobra <b>{formatMoney(fromCents(amounts.instructorPayCents), currency)}</b> · le queda a la escuela <b>{formatMoney(fromCents(amounts.profitCents), currency)}</b></p>}
        {error && <ErrorBox message={error} />}
        <button type="submit" className="btn-dark w-full" disabled={busy}>{busy && <Spinner />} Agregar clase del trip</button>
      </form>
    </Section>
  )
}
