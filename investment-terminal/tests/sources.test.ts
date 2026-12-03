import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseBcra, parseCoins, parseDolarApi, parseGlobal } from '../api/_lib/sources'

// fixtures are real answers saved from each source (tests only)
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')) as unknown

describe('source adapters', () => {
  it('CoinGecko markets', () => {
    const coins = parseCoins(fixture('coingecko-markets.json'))
    expect(coins.length).toBe(3)
    expect(coins[0]).toMatchObject({ id: 'bitcoin', symbol: 'BTC' })
    expect(coins[0].priceUsd).toBeGreaterThan(0)
    expect(coins[0].change.d1).not.toBeUndefined()
  })

  it('drops coins without price instead of showing 0', () => {
    const raw = fixture('coingecko-markets.json') as Record<string, unknown>[]
    const broken = [{ ...raw[0], current_price: null }, raw[1]]
    expect(parseCoins(broken).map((c) => c.id)).toEqual([raw[1].id])
  })

  it('ignores images from other hosts', () => {
    const raw = fixture('coingecko-markets.json') as Record<string, unknown>[]
    expect(parseCoins([{ ...raw[0], image: 'https://evil.example/x.png' }])[0].image).toBeNull()
  })

  it('CoinGecko global', () => {
    const g = parseGlobal(fixture('coingecko-global.json'))
    expect(g.value.btcDominancePct).toBeGreaterThan(0)
    expect(g.value.btcDominancePct).toBeLessThan(100)
    expect(g.at).toMatch(/^\d{4}-/)
  })

  it('DolarApi', () => {
    const rates = parseDolarApi(fixture('dolarapi.json'))
    const mep = rates.find((r) => r.kind === 'mep')
    expect(mep?.sell).toBeGreaterThan(0)
    expect(rates.find((r) => r.kind === 'ccl')).toBeDefined()
  })

  it('BCRA', () => {
    const b = parseBcra(fixture('bcra.json'))
    expect(b?.rate).toBeGreaterThan(0)
    expect(b?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('fails loudly when a source changes its format', () => {
    expect(() => parseGlobal({ data: {} })).toThrow()
    expect(() => parseCoins({ not: 'a list' })).toThrow()
  })
})

import { parseBinance } from '../api/_lib/sources'
describe('parseBinance', () => {
  it('keeps base assets trading against USDT', () => {
    const s = parseBinance({ symbols: [
      { baseAsset: 'BTC', quoteAsset: 'USDT', status: 'TRADING' },
      { baseAsset: 'ETH', quoteAsset: 'BTC', status: 'TRADING' },
      { baseAsset: 'OLD', quoteAsset: 'USDT', status: 'BREAK' },
    ] })
    expect([...s]).toEqual(['BTC'])
  })
})
