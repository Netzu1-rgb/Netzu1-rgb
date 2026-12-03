import { useMemo } from 'react'
import type { Coin, Fund, Quote } from '../../api/_lib/sources'
import { useLive } from './api'
import { computePositions, totals, type AssetClass } from './portfolio'
import { useSettings } from './settings'
import { usePortfolio } from './store'

/** Where the price of a non-crypto asset comes from (data912 lists). FCI, bonds and "other" have no source yet. */
export function quoteKey(assetClass: AssetClass, symbol: string): string | null {
  const s = symbol.trim().toUpperCase()
  if (assetClass === 'cedear') return `cedear:${s}`
  if (assetClass === 'stock_ar') return `stock_ar:${s}`
  if (assetClass === 'stock_us' || assetClass === 'etf') return `stock_us:${s}`
  return null
}

/**
 * Positions of one portfolio (or all), priced with what has a source: crypto (CoinGecko) and CEDEARs, Argentine
 * and US stocks (data912). Prices in pesos are turned into dollars with today's MEP, the same dollar used for costs.
 */
export function usePositions(portfolioId: string | 'all') {
  const { store } = usePortfolio()
  const { fx } = useSettings()
  const txs = useMemo(() => store.transactions.filter((t) => portfolioId === 'all' || t.portfolioId === portfolioId), [store.transactions, portfolioId])
  const coinIds = useMemo(() => [...new Set(txs.filter((t) => t.coingeckoId).map((t) => t.coingeckoId as string))].sort().slice(0, 50), [txs])
  const stockKeys = useMemo(() => [...new Set(txs.map((t) => quoteKey(t.assetClass, t.symbol)).filter((k): k is string => !!k))].sort().slice(0, 60), [txs])
  const fundNames = useMemo(() => [...new Set(txs.filter((t) => t.assetClass === 'fci' && t.fciName).map((t) => t.fciName as string))].sort().slice(0, 30), [txs])
  const funds = useLive<Record<string, Fund>>(fundNames.length ? `/api/fci?names=${encodeURIComponent(fundNames.join('|'))}` : null, 1800)
  const coins = useLive<Coin[]>(coinIds.length ? `/api/crypto/markets?ids=${coinIds.join(',')}` : null, 90)
  const stocks = useLive<Record<string, Quote>>(stockKeys.length ? `/api/quotes?keys=${stockKeys.join(',')}` : null, 120)
  const mep = fx.value?.data.rates.find((r) => r.kind === 'mep') ?? null

  const { prices, changes } = useMemo(() => {
    const p: Record<string, number> = {}
    const ch: Record<string, number | null> = {}
    for (const c of coins.value?.data ?? []) p[`crypto:${c.id}`] = c.priceUsd
    for (const t of txs) {
      if (t.assetClass === 'fci') {
        const f = t.fciName ? funds.value?.data[t.fciName] : undefined
        if (f && mep) p[`fci:${t.symbol.trim().toUpperCase()}`] = f.price / mep.sell
        continue
      }
      const k = quoteKey(t.assetClass, t.symbol)
      const q = k ? stocks.value?.data[k] : undefined
      if (!q) continue
      const ak = `${t.assetClass}:${t.symbol.trim().toUpperCase()}`
      if (q.currency === 'USD') p[ak] = q.price
      else if (mep) p[ak] = q.price / mep.sell
      ch[ak] = q.changePct
    }
    return { prices: p, changes: ch }
  }, [coins.value, stocks.value, funds.value, txs, mep])

  const merged = useMemo(() => {
    // "all": the same asset in two portfolios is shown once
    const scoped = portfolioId === 'all' ? txs.map((t) => ({ ...t, portfolioId: 'all' })) : txs
    return computePositions(scoped, prices)
  }, [txs, prices, portfolioId])

  return { ...merged, totals: totals(merged.positions), quotes: coins, stocks, funds, stockChanges: changes, mep, txs }
}
