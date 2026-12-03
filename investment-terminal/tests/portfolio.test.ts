import { describe, expect, it } from 'vitest'
import { computePositions, totals, txSchema, type Tx } from '../src/lib/portfolio'
import { parseStore } from '../src/lib/storage'
import { parseNumber } from '../src/components/TxForm'

let n = 0
const tx = (p: Partial<Tx>): Tx => ({
  id: `t${++n}`,
  portfolioId: 'principal',
  date: '2026-01-01',
  side: 'buy',
  assetClass: 'crypto',
  symbol: 'BTC',
  coingeckoId: 'bitcoin',
  quantity: 1,
  price: 100,
  fee: 0,
  currency: 'USD',
  broker: 'Binance',
  ...p,
})

describe('computePositions (FIFO)', () => {
  it('values an open position with its live price', () => {
    const { positions } = computePositions([tx({ quantity: 2, price: 100, fee: 2 })], { 'crypto:bitcoin': 150 })
    expect(positions[0].costUsd).toBeCloseTo(202)
    expect(positions[0].avgCostUsd).toBeCloseTo(101)
    expect(positions[0].valueUsd).toBeCloseTo(300)
    expect(positions[0].unrealizedUsd).toBeCloseTo(98)
    expect(positions[0].unrealizedPct).toBeCloseTo((300 / 202 - 1) * 100)
  })

  it('sells the oldest lots first and nets the sale fee', () => {
    const { positions } = computePositions(
      [
        tx({ date: '2026-01-01', quantity: 1, price: 100 }),
        tx({ date: '2026-02-01', quantity: 1, price: 200 }),
        tx({ date: '2026-03-01', side: 'sell', quantity: 1.5, price: 300, fee: 5 }),
      ],
      { 'crypto:bitcoin': 300 },
    )
    const p = positions[0]
    // cost of the 1.5 sold = 100 + 0.5*200 = 200; proceeds = 450 - 5 = 445
    expect(p.realizedUsd).toBeCloseTo(245)
    expect(p.quantity).toBeCloseTo(0.5)
    expect(p.costUsd).toBeCloseTo(100)
  })

  it('orders by date, not by entry order', () => {
    const { positions, issues } = computePositions([
      tx({ date: '2026-03-01', side: 'sell', quantity: 1, price: 120 }),
      tx({ date: '2026-01-01', quantity: 1, price: 100 }),
    ])
    expect(issues).toEqual([])
    expect(positions[0].realizedUsd).toBeCloseTo(20)
    expect(positions[0].quantity).toBe(0)
  })

  it('reports and skips a sale bigger than the holding', () => {
    const sell = tx({ date: '2026-02-01', side: 'sell', quantity: 2, price: 100 })
    const { positions, issues } = computePositions([tx({ quantity: 1 }), sell])
    expect(issues).toHaveLength(1)
    expect(issues[0].txId).toBe(sell.id)
    expect(positions[0].quantity).toBe(1)
  })

  it('converts operations in pesos with their own exchange rate', () => {
    const { positions } = computePositions(
      [
        tx({ assetClass: 'cedear', symbol: 'AAPL', coingeckoId: undefined, quantity: 10, price: 20_000, fee: 1_000, currency: 'ARS', fxRate: 1_000 }),
        tx({ assetClass: 'cedear', symbol: 'aapl', coingeckoId: undefined, date: '2026-02-01', side: 'sell', quantity: 5, price: 30_000, currency: 'ARS', fxRate: 1_500 }),
      ],
      {},
    )
    const p = positions[0]
    // cost per unit = (200000 + 1000) / 1000 / 10 = 20.1 USD; sale = 150000/1500 = 100 USD; cost of 5 = 100.5
    expect(p.realizedUsd).toBeCloseTo(-0.5)
    expect(p.quantity).toBe(5)
    expect(p.costUsd).toBeCloseTo(100.5)
    expect(p.valueUsd).toBeNull() // no price source for CEDEARs yet: never guessed
  })

  it('keeps portfolios apart and totals exclude unpriced assets from value', () => {
    const { positions } = computePositions(
      [tx({ quantity: 1, price: 100 }), tx({ portfolioId: 'otra', quantity: 1, price: 50 }), tx({ assetClass: 'stock_us', symbol: 'KO', coingeckoId: undefined, price: 60 })],
      { 'crypto:bitcoin': 200 },
    )
    expect(positions).toHaveLength(3)
    const t = totals(positions)
    expect(t.valueUsd).toBeCloseTo(400)
    expect(t.pricedCostUsd).toBeCloseTo(150)
    expect(t.investedUsd).toBeCloseTo(210)
    expect(t.unpriced).toBe(1)
  })
})

describe('validation', () => {
  it('requires the exchange rate for operations in pesos', () => {
    expect(txSchema.safeParse(tx({ currency: 'ARS' })).success).toBe(false)
    expect(txSchema.safeParse(tx({ currency: 'ARS', fxRate: 1200 })).success).toBe(true)
  })

  it('rejects zero or negative quantities and bad dates', () => {
    expect(txSchema.safeParse(tx({ quantity: 0 })).success).toBe(false)
    expect(txSchema.safeParse(tx({ quantity: -1 })).success).toBe(false)
    expect(txSchema.safeParse(tx({ date: '01/02/2026' })).success).toBe(false)
  })

  it('parses numbers written the Argentine way', () => {
    expect(parseNumber('1.234,56')).toBeCloseTo(1234.56)
    expect(parseNumber('1234.56')).toBeCloseTo(1234.56)
    expect(parseNumber('0,0005')).toBeCloseTo(0.0005)
    expect(parseNumber('40.000')).toBe(40000)
    expect(parseNumber('1.250.000')).toBe(1250000)
    expect(parseNumber('0.5')).toBe(0.5)
    expect(parseNumber('1.25')).toBe(1.25)
    expect(parseNumber('0.001')).toBe(0.001)
    expect(parseNumber('-5')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('')).toBeNaN()
  })
})

describe('import file', () => {
  const good = { version: 1, portfolios: [{ id: 'principal', name: 'Principal' }], transactions: [tx({})] }

  it('accepts a valid export', () => {
    expect(parseStore(JSON.stringify(good)).ok).toBe(true)
  })

  it('rejects broken files with a reason', () => {
    expect(parseStore('no json')).toEqual({ ok: false, error: 'no es un archivo JSON' })
    const r = parseStore(JSON.stringify({ ...good, transactions: [{ ...good.transactions[0], quantity: 'x' }] }))
    expect(r.ok).toBe(false)
    const orphan = parseStore(JSON.stringify({ ...good, transactions: [tx({ portfolioId: 'nope' })] }))
    expect(orphan.ok).toBe(false)
  })
})
