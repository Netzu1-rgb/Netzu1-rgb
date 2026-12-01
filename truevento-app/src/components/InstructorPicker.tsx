import { createInstructor, saveInstructor } from '../lib/api'
import { findInstructorByName } from '../lib/instructors'
import { hasAtMostTwoDecimals, parseDecimal } from '../lib/money'
import type { Instructor } from '../lib/types'
import { Field } from './ui'

export const NEW_INSTRUCTOR = '__new__'

export interface InstructorChoice { id: string; newName: string; newPay: string }
export const emptyChoice: InstructorChoice = { id: '', newName: '', newPay: '' }

/** The owners first, then the other instructors, then "+ New instructor…" (name and pay per hour). */
export default function InstructorPicker({ instructors, value, onChange, label = 'Instructor' }: {
  instructors: Instructor[]; value: InstructorChoice; onChange: (v: InstructorChoice) => void; label?: string
}) {
  const owners = instructors.filter((i) => i.kind === 'owner' && i.active)
  const others = instructors.filter((i) => i.kind !== 'owner' && i.active)
  const isNew = value.id === NEW_INSTRUCTOR
  const same = isNew ? findInstructorByName(instructors, value.newName) : undefined
  return (
    <div className="space-y-3">
      <Field label={label}>
        {(id) => (
          <select id={id} className="input" value={value.id} onChange={(e) => onChange({ ...value, id: e.target.value })}>
            <option value="">Elegí quién da la clase…</option>
            {owners.length > 0 && <optgroup label="Dueños">{owners.map((i) => <option key={i.id} value={i.id}>{i.full_name}</option>)}</optgroup>}
            {others.length > 0 && <optgroup label="Instructores">{others.map((i) => <option key={i.id} value={i.id}>{i.full_name} · {i.hourly_pay}/h</option>)}</optgroup>}
            <option value={NEW_INSTRUCTOR}>+ Nuevo instructor…</option>
          </select>
        )}
      </Field>
      {isNew && (
        <div className="grid gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-2">
          <Field label="Nombre del instructor" hint={same ? `Ya existe: se usa ${same.full_name}.` : undefined}>
            {(id) => <input id={id} className="input" autoCapitalize="words" value={value.newName} onChange={(e) => onChange({ ...value, newName: e.target.value })} />}
          </Field>
          {!same && (
            <Field label="Pago por hora" hint="0 si no cobra.">
              {(id) => <input id={id} className="input" inputMode="decimal" placeholder="0,00" value={value.newPay} onChange={(e) => onChange({ ...value, newPay: e.target.value })} />}
            </Field>
          )}
        </div>
      )}
    </div>
  )
}

/** The pay per hour that applies to the choice (owners: 0), or null when it is not known yet. */
export function choicePay(instructors: Instructor[], c: InstructorChoice): number | null {
  if (c.id === NEW_INSTRUCTOR) {
    const same = findInstructorByName(instructors, c.newName)
    if (same) return same.kind === 'owner' ? 0 : same.hourly_pay
    return parseDecimal(c.newPay)
  }
  const ins = instructors.find((i) => i.id === c.id)
  return ins ? (ins.kind === 'owner' ? 0 : ins.hourly_pay) : null
}

/** A problem with the choice, or null. */
export function choiceError(instructors: Instructor[], c: InstructorChoice): string | null {
  if (!c.id) return 'Elegí quién da la clase.'
  if (c.id !== NEW_INSTRUCTOR) return null
  if (c.newName.trim().replace(/\s+/g, ' ').length < 2) return 'Escribí el nombre del nuevo instructor.'
  if (findInstructorByName(instructors, c.newName)) return null
  const pay = parseDecimal(c.newPay)
  if (pay === null || pay < 0 || !hasAtMostTwoDecimals(pay)) return 'Escribí cuánto se le paga por hora al nuevo instructor (0 si no cobra).'
  return null
}

/** The instructor's id: the chosen one, the existing one with that name, or a new one saved now. */
export async function resolveInstructor(instructors: Instructor[], c: InstructorChoice, userId: string): Promise<string> {
  if (c.id !== NEW_INSTRUCTOR) return c.id
  const same = findInstructorByName(instructors, c.newName)
  if (same) {
    if (!same.active) await saveInstructor({ ...same, active: true })
    return same.id
  }
  const id = crypto.randomUUID()
  const res = await createInstructor({ id, full_name: c.newName.trim().replace(/\s+/g, ' '), hourly_pay: parseDecimal(c.newPay) ?? 0, active: true }, userId)
  if (res === 'queued') throw new Error('Sin conexión: el instructor nuevo se guarda cuando vuelva internet. Probá de nuevo después.')
  return id
}
