import { useMemo } from 'react'
import type { Coin } from '../../api/_lib/sources'
import { useLive } from './api'
import { computePositions, totals } from './portfolio'
import { usePortfolio } from './store'

/** Positions of one portfolio (or all), priced with what has a live source today (crypto). */
export function usePositions(portfolioId: string | 'all') {
  const { store } = usePortfolio()
  const txs = useMemo(() => store.transactions.filter((t) => portfolioId === 'all' || t.portfolioId === portfolioId), [store.transactions, portfolioId])
  const coinIds = useMemo(() => [...new Set(txs.filter((t) => t.coingeckoId).map((t) => t.coingeckoId as string))].sort().slice(0, 50), [txs])
  const quotes = useLive<Coin[]>(coinIds.length ? `/api/crypto/markets?ids=${coinIds.join(',')}` : null, 90)

  const prices = useMemo(() => {
    const p: Record<string, number> = {}
    for (const c of quotes.value?.data ?? []) p[`crypto:${c.id}`] = c.priceUsd
    return p
  }, [quotes.value])

  const merged = useMemo(() => {
    // "all": the same asset in two portfolios is shown once
    const scoped = portfolioId === 'all' ? txs.map((t) => ({ ...t, portfolioId: 'all' })) : txs
    return computePositions(scoped, prices)
  }, [txs, prices, portfolioId])

  return { ...merged, totals: totals(merged.positions), quotes, txs }
}
