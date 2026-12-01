import { sumAmounts } from './money'
import type { ClassRow, Trip, TripExpenseKind, TripStatus } from './types'

export const TRIP_STATUS: Record<TripStatus, string> = { planned: 'Planificado', done: 'Realizado', cancelled: 'Cancelado' }
export const EXPENSE_KIND: Record<TripExpenseKind, string> = { driver: 'Conductor', food: 'Comida', other: 'Otro gasto' }

/** The money of a trip: what the students paid for it, what the school spent, and what was left. */
export function tripMoney(trip: Trip) {
  const income = sumAmounts(trip.participants.map((p) => p.price))
  const byKind = (k: TripExpenseKind) => sumAmounts(trip.expenses.filter((e) => e.kind === k).map((e) => e.amount))
  const expenses = sumAmounts(trip.expenses.map((e) => e.amount))
  return { income, driver: byKind('driver'), food: byKind('food'), other: byKind('other'), expenses, profit: income - expenses }
}

/** The classes given during a trip. */
export function tripClassMoney(classes: ClassRow[]) {
  return {
    count: classes.length,
    hours: classes.reduce((h, c) => h + Number(c.hours), 0),
    revenue: sumAmounts(classes.map((c) => c.total_amount)),
    pay: sumAmounts(classes.map((c) => c.instructor_pay)),
    profit: sumAmounts(classes.map((c) => c.school_profit)),
  }
}
