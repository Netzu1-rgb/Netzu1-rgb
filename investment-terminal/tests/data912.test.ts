import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseData912, QUOTE_KEY } from '../api/_lib/sources'
import { quoteKey } from '../src/lib/usePositions'

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')) as unknown

describe('data912', () => {
  it('reads CEDEARs in pesos', () => {
    const q = parseData912(fixture('data912-cedears.json'), 'cedear', 'ARS')
    const nvda = q.find((x) => x.symbol === 'NVDA')
    expect(nvda?.currency).toBe('ARS')
    expect(nvda?.price).toBeGreaterThan(0)
    expect(q.length).toBeGreaterThan(500)
  })
  it('reads US ADRs in dollars', () => {
    const q = parseData912(fixture('data912-adrs.json'), 'stock_us', 'USD')
    expect(q.find((x) => x.symbol === 'TSM')?.currency).toBe('USD')
  })
  it('drops rows without last price', () => {
    expect(parseData912([{ symbol: 'X', c: 0 }, { symbol: 'Y', c: null }, { symbol: 'Z', c: 5 }], 'cedear', 'ARS').map((q) => q.symbol)).toEqual(['Z'])
  })
  it('maps asset classes to price lists', () => {
    expect(quoteKey('cedear', 'nvda')).toBe('cedear:NVDA')
    expect(quoteKey('stock_ar', 'YPFD')).toBe('stock_ar:YPFD')
    expect(quoteKey('etf', 'SPY')).toBe('stock_us:SPY')
    expect(quoteKey('fci', 'X')).toBeNull()
    expect(QUOTE_KEY.test('cedear:NVDA')).toBe(true)
    expect(QUOTE_KEY.test('cedear:NV DA')).toBe(false)
  })
})

import { parseFci } from '../api/_lib/sources'
describe('FCI (ArgentinaDatos)', () => {
  it('turns vcp (per 1000 cuotapartes) into pesos per cuotaparte', () => {
    const funds = parseFci(JSON.parse(readFileSync(new URL('./fixtures/argentinadatos-fci.json', import.meta.url), 'utf8')), 'rentaFija')
    expect(funds.length).toBeGreaterThan(10)
    expect(funds.every((f) => f.price > 0)).toBe(true)
    expect(parseFci([{ fondo: 'X', fecha: '2026-12-01', vcp: 127440.815 }], 'rentaFija')[0].price).toBeCloseTo(127.440815)
  })
  it('skips funds without value', () => {
    expect(parseFci([{ fondo: 'X', fecha: '2026-12-01', vcp: 0 }, { fondo: 'Y', fecha: null, vcp: 5 }], 'otros')).toEqual([])
  })
})
