import { describe, expect, it } from 'vitest'
import { planReport, type Plan } from '../src/lib/plan'
import { parseStore } from '../src/lib/storage'

const plan: Plan = { themes: [{ id: 'ai', name: 'IA y chips', capPct: 30 }], assign: { 'cedear:NVDA': 'ai', 'stock_us:ANT': 'ai' } }
const holdings = [
  { key: 'cedear:NVDA', symbol: 'NVDA', valueUsd: 150 },
  { key: 'stock_us:ANT', symbol: 'ANT', valueUsd: 150 },
  { key: 'cedear:SPY', symbol: 'SPY', valueUsd: 400 },
]

describe('planReport', () => {
  it('a theme over its cap gets nothing and says how many months to get back', () => {
    // 300 of 700 = 42.9 %; to be 30 % the total must reach 1000 → 300 more → 2 months of 200
    const r = planReport(holdings, plan, 200)
    expect(r.totalUsd).toBe(700)
    expect(r.rows[0].weightPct).toBeCloseTo(42.857, 2)
    expect(r.rows[0].overUsd).toBeCloseTo(90)
    expect(r.rows[0].roomUsd).toBe(0)
    expect(r.rows[0].monthsToCap).toBe(2)
    expect(r.free.symbols).toEqual(['SPY'])
  })

  it('a theme under its cap can take up to the amount that leaves it exactly at the cap', () => {
    const r = planReport(holdings, { ...plan, themes: [{ id: 'ai', name: 'IA', capPct: 50 }] }, 200)
    // 50 % of 900 = 450 → 150 room
    expect(r.rows[0].roomUsd).toBeCloseTo(150)
    expect(r.rows[0].monthsToCap).toBe(0)
    // never more than the contribution itself
    expect(planReport(holdings, { ...plan, themes: [{ id: 'ai', name: 'IA', capPct: 100 }] }, 200).rows[0].roomUsd).toBe(200)
  })

  it('unpriced assets stay out of the totals and are listed; unknown theme ids count as no theme', () => {
    const r = planReport([...holdings, { key: 'fci:X', symbol: 'X', valueUsd: null }], { ...plan, assign: { ...plan.assign, 'cedear:SPY': 'gone' } }, null)
    expect(r.unpriced).toEqual(['X'])
    expect(r.totalUsd).toBe(700)
    expect(r.rows[0].roomUsd).toBeNull()
    expect(r.rows[0].monthsToCap).toBeNull()
    expect(r.free.symbols).toEqual(['SPY', 'X'])
  })

  it('files with or without a plan import', () => {
    const base = { version: 1, portfolios: [{ id: 'p', name: 'P' }], transactions: [] }
    expect(parseStore(JSON.stringify(base)).ok).toBe(true)
    expect(parseStore(JSON.stringify({ ...base, plan: { monthlyArs: 350000, ...plan } })).ok).toBe(true)
    expect(parseStore(JSON.stringify({ ...base, plan: { ...plan, themes: [{ id: 'a', name: 'A', capPct: 0 }] } })).ok).toBe(false)
  })
})
