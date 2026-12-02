// The school this copy of the app was built for (schools/<slug>/school.json, chosen with
// VITE_SCHOOL). Each app's src/school.ts re-exports this file.
import type { SchoolConfig } from './types'

declare const __SCHOOL__: SchoolConfig
export type { SchoolConfig }
export const SCHOOL: SchoolConfig = __SCHOOL__

/** Name for things kept on the phone (sign-in, theme, language...): `<prefix>-<name>`. */
export const storageKey = (name: string) => `${SCHOOL.storagePrefix}-${name}`

/** Minutes the school's clock is ahead of UTC at that moment (e.g. -180 in Ceará); follows daylight saving. */
export function schoolOffsetMin(at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SCHOOL.timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at)
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'))
  return Math.round((local - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000)
}

/** "UTC−3", "UTC+1", "UTC−3:30": the school's offset, as shown to people. */
export function schoolUtcLabel(at: Date = new Date()): string {
  const m = schoolOffsetMin(at)
  const h = Math.floor(Math.abs(m) / 60), r = Math.abs(m) % 60
  return `UTC${m < 0 ? '−' : '+'}${h}${r ? `:${String(r).padStart(2, '0')}` : ''}`
}
