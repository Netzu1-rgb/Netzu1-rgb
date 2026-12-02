import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { confirmTripRequest, rejectRequest } from '../lib/api'
import { friendlyError } from '../lib/errors'
import { classAmounts, formatHours, formatMoney, fromCents, hasAtMostTwoDecimals, parseDecimal } from '../lib/money'
import { requestsChanged } from '../lib/requestCount'
import type { ClassRequest, Instructor } from '../lib/types'
import { openWhatsApp, waLink } from '../lib/whatsapp'
import InstructorPicker, { choiceError, choicePay, emptyChoice, resolveInstructor, type InstructorChoice } from './InstructorPicker'
import { ErrorBox, Field, Icon, Spinner, useConfirm, useToast } from './ui'
import { SCHOOL } from '../school'

const toInput = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
const money = (s: string) => { const n = parseDecimal(s); return n !== null && n >= 0 && hasAtMostTwoDecimals(n) ? n : null }
function longDay(iso: string) {
  const s = new Date(`${iso}T12:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** A student's trip request (Full day en la lagoa): the agreed price, the departure time and, with class hours, who teaches. */
export default function TripRequestCard({ request: r, instructors, onDone }: { request: ClassRequest; instructors: Instructor[]; onDone: () => void }) {
  const { currency, session } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const s = r.student
  const withClass = r.hours > 0
  const [price, setPrice] = useState('')
  const [time, setTime] = useState('08:00')
  const [choice, setChoice] = useState<InstructorChoice>(emptyChoice)
  const [rate, setRate] = useState(toInput(s.hourly_rate))
  const [pay, setPay] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const usualPay = choicePay(instructors, choice)
  const rateN = money(rate)
  const payN = pay.trim() ? money(pay) : usualPay
  const amounts = withClass && rateN !== null && payN !== null ? classAmounts(r.hours, rateN, payN) : null
  const wa = waLink(s.phone)

  async function accept() {
    setError(null)
    const p = money(price)
    if (p === null) return setError('Escribí el precio del trip que acordaron (R$).')
    if (!time) return setError('Elegí el horario de salida.')
    if (withClass) {
      const ce = choiceError(instructors, choice); if (ce) return setError(ce)
      if (rateN === null) return setError('Escribí el precio por hora de la clase.')
      if (payN === null) return setError('Escribí cuánto se le paga por hora al instructor.')
    }
    setBusy(true)
    try {
      const who = withClass ? await resolveInstructor(instructors, choice, session!.user.id) : null
      await confirmTripRequest(r.id, p, time, who, withClass ? rateN : null, withClass ? payN : null)
      toast(`Trip de ${s.full_name} confirmado. Ya lo ve en su app.`)
      onDone(); requestsChanged()
    } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }

  async function reject() {
    if (!(await confirm({ title: 'Rechazar pedido', message: `¿Rechazás el trip de ${s.full_name} del ${longDay(r.lesson_date)}? Le avisamos en su app.`, confirmLabel: 'Rechazar', danger: true }))) return
    try { await rejectRequest(r.id); onDone(); requestsChanged() } catch (err) { toast(friendlyError(err), 'error') }
  }

  return (
    <article className="card overflow-hidden">
      <div className="brand-gradient px-4 py-3 text-white">
        <div className="text-xs font-bold uppercase tracking-wide opacity-90">Pedido de trip</div>
        <div className="font-display text-lg font-bold">{SCHOOL.trip.name.es} · {longDay(r.lesson_date)}</div>
        <div className="text-sm opacity-90">{withClass ? `+ ${formatHours(r.hours)} de clase` : 'Solo el trip, sin clase'}</div>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold text-heading">{s.full_name}</div>
            <div className="text-sm text-ink-mute">{s.phone ?? 'Sin WhatsApp'}</div>
          </div>
          {wa && <a href={wa} target="_blank" rel="noreferrer" onClick={(e) => openWhatsApp(e, wa)} className="btn-ghost shrink-0"><Icon name="whatsapp" /> Escribir</a>}
        </div>
        {r.student_note && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-soft">“{r.student_note}”</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio del trip (acordado)">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
          <Field label="Horario de salida">{(id) => <input id={id} type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
        </div>
        {withClass && (
          <div className="space-y-3 rounded-xl bg-surface-2 p-3">
            <div className="text-sm font-semibold text-heading">Clase durante el trip · {formatHours(r.hours)}</div>
            <InstructorPicker instructors={instructors} value={choice} onChange={setChoice} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Precio por hora (alumno)">{(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
              <Field label="Pago por hora (instructor)" hint={usualPay !== null && !pay ? `Habitual: ${formatMoney(usualPay, currency)}` : undefined}>
                {(id) => <input id={id} className="input" inputMode="decimal" placeholder={usualPay !== null ? toInput(usualPay) : '0,00'} value={pay} onChange={(e) => setPay(e.target.value)} />}
              </Field>
            </div>
            {amounts && <p className="text-sm text-ink-soft">Clase: alumno paga <b>{formatMoney(fromCents(amounts.totalCents), currency)}</b> · instructor <b>{formatMoney(fromCents(amounts.instructorPayCents), currency)}</b></p>}
          </div>
        )}
        {error && <ErrorBox message={error} />}
        <div className="flex gap-2">
          <button type="button" className="btn-ghost flex-1" onClick={() => void reject()}>Rechazar</button>
          <button type="button" className="btn-primary flex-[2]" disabled={busy} onClick={() => void accept()}>{busy && <Spinner />} Confirmar trip</button>
        </div>
        <p className="text-xs text-ink-mute">Se suma al trip de ese día (o se crea). Las horas de clase se registran en el trip cuando se dan.</p>
      </div>
    </article>
  )
}
