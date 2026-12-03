// Heatmap color scale: green up, red down, grey flat. Intensity in 3 steps per side, scaled to the period
// (a 3 % day is a big move; a 3 % year is not). The same scale draws the legend.

export type Period = 'h1' | 'd1' | 'd7' | 'd30' | 'q' | 'y1' | 'since'

export const PERIODS: { id: Period; label: string }[] = [
  { id: 'h1', label: '1 h' },
  { id: 'd1', label: 'Día' },
  { id: 'd7', label: 'Semana' },
  { id: 'd30', label: 'Mes' },
  { id: 'q', label: 'Trimestre' },
  { id: 'y1', label: 'Año' },
  { id: 'since', label: 'Desde compra' },
]

/** change (in %) that gets the strongest color */
const FULL: Record<Period, number> = { h1: 2, d1: 6, d7: 15, d30: 30, q: 45, y1: 90, since: 60 }

const UP = ['#1f5b39', '#237a45', '#2b9a54']
const DOWN = ['#6b2a2e', '#992d31', '#c53035']
export const FLAT = '#363c48'
export const NO_DATA = '#1b2029'

/** thresholds (in %) where each step starts, for a period: [flat limit, step 2, step 3] */
export function steps(period: Period): [number, number, number] {
  const f = FULL[period]
  return [f / 20, f / 3, (f * 2) / 3]
}

export function heatColor(change: number | null | undefined, period: Period): string {
  if (change === null || change === undefined || !Number.isFinite(change)) return NO_DATA
  const [flat, s2, s3] = steps(period)
  const a = Math.abs(change)
  if (a < flat) return FLAT
  const i = a >= s3 ? 2 : a >= s2 ? 1 : 0
  return change > 0 ? UP[i] : DOWN[i]
}

/** legend cells, strongest red → grey → strongest green */
export function legend(period: Period): { color: string; label: string }[] {
  const [flat, s2, s3] = steps(period)
  const f = (n: number) => `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: n >= 10 ? 0 : 1 }).format(n)} %`
  return [
    { color: DOWN[2], label: `≤ −${f(s3)}` },
    { color: DOWN[1], label: `−${f(s2)}` },
    { color: DOWN[0], label: `−${f(flat)}` },
    { color: FLAT, label: '0 %' },
    { color: UP[0], label: `+${f(flat)}` },
    { color: UP[1], label: `+${f(s2)}` },
    { color: UP[2], label: `≥ +${f(s3)}` },
  ]
}
