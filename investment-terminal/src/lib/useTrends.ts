// Trend score (1–10) of several assets, from their daily history. One request per asset (cached on the server).
import { useEffect, useState } from 'react'
import type { History } from '../../api/_lib/asset'
import type { Envelope } from '../../api/_lib/http'
import { api } from './api'
import { hasHistory } from './links'
import { computeStats } from './stats'

export type TrendState = { score: number | null; status: 'loading' | 'ok' | 'short' | 'none' | 'error' }

export function useTrends(keys: string[]): Record<string, TrendState> {
  const wanted = [...new Set(keys)].sort().slice(0, 30)
  const sig = wanted.join(',')
  const [state, setState] = useState<Record<string, TrendState>>({})
  useEffect(() => {
    let alive = true
    for (const k of wanted) {
      if (!hasHistory(k)) {
        setState((s) => ({ ...s, [k]: { score: null, status: 'none' } }))
        continue
      }
      setState((s) => (s[k]?.status === 'ok' ? s : { ...s, [k]: { score: null, status: 'loading' } }))
      api<Envelope<History>>(`/api/asset/history?key=${encodeURIComponent(k)}`)
        .then((r) => {
          const st = computeStats(r.data.dates, r.data.close, r.data.periodsPerYear)
          if (alive) setState((s) => ({ ...s, [k]: st?.trend ? { score: st.trend.score, status: 'ok' } : { score: null, status: 'short' } }))
        })
        .catch(() => alive && setState((s) => ({ ...s, [k]: { score: null, status: 'error' } })))
    }
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  return state
}
