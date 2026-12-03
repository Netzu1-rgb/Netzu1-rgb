import { describe, expect, it } from 'vitest'
import { computeStats, riskScore } from '../src/lib/stats'
import { parseUsa, shorten, toUsdWithMep } from '../api/_lib/asset'

const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10))

describe('computeStats', () => {
  it('a steady rise: positive returns, near-zero volatility, top trend score, lowest risk', () => {
    const close = Array.from({ length: 300 }, (_, i) => 100 * 1.001 ** i)
    const s = computeStats(days(300), close, 252)!
    expect(s.returns.y1).toBeCloseTo((1.001 ** 252 - 1) * 100, 6)
    expect(s.volPct).toBeCloseTo(0, 6)
    expect(s.maxDrawdownPct).toBe(0)
    expect(s.trend!.score).toBe(10)
    expect(s.risk).toBe(1)
  })

  it('alternating ±2 % days: volatility = daily sd × √252', () => {
    const close = [100]
    for (let i = 1; i < 300; i++) close.push(close[i - 1] * (i % 2 ? 1.02 : 1 / 1.02))
    const s = computeStats(days(300), close, 252)!
    const r = Math.log(1.02)
    // sample sd of ±r alternating, 252 returns
    const sd = Math.sqrt((252 * r * r) / 251)
    expect(s.volPct).toBeCloseTo(sd * Math.sqrt(252) * 100, 6)
    expect(s.risk).toBe(riskScore(s.volPct!))
  })

  it('a falling series scores 1 and reports the drawdown', () => {
    const close = Array.from({ length: 260 }, (_, i) => 100 * 0.998 ** i)
    const s = computeStats(days(260), close, 252)!
    expect(s.trend!.score).toBe(1)
    expect(s.maxDrawdownPct).toBeCloseTo((0.998 ** 252 - 1) * 100, 6)
  })

  it('a short history (new listing) gives no trend score, volatility or 1-year return', () => {
    const s = computeStats(days(10), Array.from({ length: 10 }, (_, i) => 100 + i), 252)!
    expect(s.trend).toBeNull()
    expect(s.volPct).toBeNull()
    expect(s.returns.y1).toBeNull()
    expect(s.risk).toBeNull()
  })

  it('risk buckets', () => {
    expect(riskScore(8)).toBe(1)
    expect(riskScore(18)).toBe(3)
    expect(riskScore(55)).toBe(8)
    expect(riskScore(120)).toBe(10)
  })
})

describe('history adapters', () => {
  it('parses the data912 US format and drops empty prices', () => {
    expect(parseUsa({ ticker: 'X', dates: ['2026-01-01', '2026-01-02', '2026-01-05'], prices: [10, null, 11] })).toEqual({ dates: ['2026-01-01', '2026-01-05'], close: [10, 11] })
    expect(parseUsa({ Error: 'no' })).toBeNull()
  })

  it('converts pesos with the MEP of that day or the last one before it', () => {
    const r = toUsdWithMep(
      [
        { date: '2026-01-01', c: 1000 },
        { date: '2026-01-02', c: 1100 },
        { date: '2026-01-05', c: 1200 },
      ],
      [
        { fecha: '2026-01-02', venta: 1000 },
        { fecha: '2026-01-03', venta: 1200 },
      ],
    )
    // Jan 1 has no MEP before it: dropped. Jan 5 uses Jan 3.
    expect(r).toEqual({ dates: ['2026-01-02', '2026-01-05'], close: [1.1, 1] })
  })

  it('shortens long descriptions at a sentence', () => {
    const t = 'Primera oración. '.repeat(100)
    const s = shorten(t, 100)
    expect(s.length).toBeLessThanOrEqual(100)
    expect(s.endsWith('.')).toBe(true)
  })
})

import { adjustSplits, titleMatches } from '../api/_lib/asset'

describe('splits and name matches', () => {
  it('rescales the prices before a 10-to-1 split (YPFD, 3/8/2026)', () => {
    const r = adjustSplits(['a', 'b', 'c', 'd'], [81400, 83000, 8105, 7855])
    expect(r.splits).toEqual([{ date: 'c', ratio: 10 }])
    expect(r.close[1]).toBeCloseTo(8300)
    expect(r.close[2]).toBe(8105)
  })
  it('handles a reverse split and leaves ordinary big days alone', () => {
    expect(adjustSplits(['a', 'b'], [10, 50]).splits).toEqual([{ date: 'b', ratio: 0.2 }])
    expect(adjustSplits(['a', 'b', 'c'], [145.98, 125.53, 165.05]).splits).toEqual([])
  })
  it('rejects a Wikipedia hit that shares no distinctive word with the name', () => {
    expect(titleMatches('Global X Uranium ETF', 'Energía nuclear')).toBe(false)
    expect(titleMatches('SPDR S&P 500', 'SPDR')).toBe(true)
  })
})

import { trendBucket } from '../src/lib/stats'
describe('trendBucket', () => {
  it('6–10 positive, 4–5 neutral, 1–3 negative', () => {
    expect([1, 3, 4, 5, 6, 10].map(trendBucket)).toEqual(['neg', 'neg', 'neu', 'neu', 'pos', 'pos'])
  })
})
