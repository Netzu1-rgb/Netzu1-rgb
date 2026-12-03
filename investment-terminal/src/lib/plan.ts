// Contribution plan: the user groups assets into themes and sets a maximum weight for each one.
// From today's values and the monthly contribution, it says how much of the contribution each theme can take
// without going over its cap. Pure arithmetic on the user's own numbers: it does not pick what to buy.
import { z } from 'zod'

export const planSchema = z.object({
  /** monthly contribution in pesos */
  monthlyArs: z.number().finite().positive().max(1e12).optional(),
  themes: z
    .array(z.object({ id: z.string().min(1).max(64), name: z.string().trim().min(1).max(40), capPct: z.number().finite().min(1).max(100) }))
    .max(20),
  /** asset key (class:SYMBOL or crypto:id) → theme id */
  assign: z.record(z.string().max(100), z.string().max(64)),
})
export type Plan = z.infer<typeof planSchema>
export type Theme = Plan['themes'][number]

export function emptyPlan(): Plan {
  return { themes: [], assign: {} }
}

export interface Holding {
  key: string
  symbol: string
  valueUsd: number | null
}

export interface ThemeRow {
  theme: Theme
  symbols: string[]
  valueUsd: number
  weightPct: number | null
  /** most of this month's contribution the theme can take and still end at or below its cap */
  roomUsd: number | null
  /** how much the theme is above its cap today */
  overUsd: number
  /** months of contributions outside the theme to get back to the cap (prices unchanged); 0 = within cap */
  monthsToCap: number | null
}

export interface PlanReport {
  totalUsd: number
  rows: ThemeRow[]
  free: { symbols: string[]; valueUsd: number; weightPct: number | null }
  unpriced: string[]
}

export function planReport(holdings: Holding[], plan: Plan, contributionUsd: number | null): PlanReport {
  const priced = holdings.filter((h) => h.valueUsd !== null)
  const unpriced = holdings.filter((h) => h.valueUsd === null).map((h) => h.symbol)
  const total = priced.reduce((s, h) => s + (h.valueUsd as number), 0)
  const ids = new Set(plan.themes.map((t) => t.id))
  const themeOf = (h: Holding) => (ids.has(plan.assign[h.key]) ? plan.assign[h.key] : null)
  const weight = (v: number) => (total > 0 ? (v / total) * 100 : null)
  const c = contributionUsd !== null && contributionUsd > 0 ? contributionUsd : null

  const rows = plan.themes.map((theme): ThemeRow => {
    const mine = priced.filter((h) => themeOf(h) === theme.id)
    const value = mine.reduce((s, h) => s + (h.valueUsd as number), 0)
    const cap = theme.capPct / 100
    const over = Math.max(0, value - cap * total)
    let months: number | null = 0
    if (over > 1e-9) months = c ? Math.ceil((value / cap - total) / c - 1e-9) : null
    return {
      theme,
      symbols: holdings.filter((h) => themeOf(h) === theme.id).map((h) => h.symbol),
      valueUsd: value,
      weightPct: weight(value),
      roomUsd: c === null ? null : Math.min(c, Math.max(0, cap * (total + c) - value)),
      overUsd: over,
      monthsToCap: months,
    }
  })
  const freeH = priced.filter((h) => themeOf(h) === null)
  const freeValue = freeH.reduce((s, h) => s + (h.valueUsd as number), 0)
  return {
    totalUsd: total,
    rows,
    free: { symbols: holdings.filter((h) => themeOf(h) === null).map((h) => h.symbol), valueUsd: freeValue, weightPct: weight(freeValue) },
    unpriced,
  }
}
