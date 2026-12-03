// Preview build only (VITE_SNAPSHOT=1): answers the /api calls from a saved copy of real responses, because the
// preview page cannot reach the data sources. Never used by the published app.
import type { Envelope } from '../../api/_lib/http'
import type { Coin, Fund, Quote } from '../../api/_lib/sources'
import data from '../snapshot/data.json'

interface Snapshot {
  takenAt: string
  markets: Envelope<Coin[]>
  global: Envelope<unknown>
  fx: Envelope<unknown>
  mep: { fecha: string; venta: number }[]
  quotes: { at: string | null; rows: Quote[] }
  funds: Fund[]
  /** detail pages saved for the preloaded portfolio's assets */
  assets?: Record<string, { history: unknown; profile: unknown }>
}
const snap = data as unknown as Snapshot
export const SNAPSHOT_AT = snap.takenAt

export async function snapshotApi(path: string): Promise<unknown> {
  const url = new URL(path, 'http://x')
  switch (url.pathname) {
    case '/api/session':
      return { authenticated: true, configError: null }
    case '/api/login':
    case '/api/logout':
      return { ok: true }
    case '/api/crypto/global':
      return snap.global
    case '/api/crypto/markets': {
      const ids = url.searchParams.get('ids')?.split(',')
      return ids ? { ...snap.markets, data: snap.markets.data.filter((c) => ids.includes(c.id)) } : snap.markets
    }
    case '/api/fci': {
      const meta = { source: 'ArgentinaDatos (datos de CAFCI)', sourceUrl: 'https://argentinadatos.com/', fetchedAt: snap.takenAt, dataAt: snap.funds.map((f) => f.date).sort().at(-1) ?? null, freshness: 'close', currency: 'ARS' }
      const names = url.searchParams.get('names')
      if (names === null) return { data: snap.funds.map((f) => ({ name: f.name, category: f.category })), meta }
      const want = names.split('|')
      return { data: Object.fromEntries(snap.funds.filter((f) => want.includes(f.name)).map((f) => [f.name, f])), meta }
    }
    case '/api/quotes': {
      const keys = (url.searchParams.get('keys') ?? '').split(',')
      const data: Record<string, Quote> = {}
      for (const q of snap.quotes.rows) {
        const k = `${q.market}:${q.symbol}`
        if (keys.includes(k) && !data[k]) data[k] = q
      }
      return {
        data,
        meta: { source: 'data912 (no oficial)', sourceUrl: 'https://data912.com/', fetchedAt: snap.takenAt, dataAt: snap.quotes.at, freshness: 'delayed' },
      }
    }
    case '/api/asset/history':
    case '/api/asset/profile': {
      const a = snap.assets?.[url.searchParams.get('key') ?? '']
      const v = a ? (url.pathname.endsWith('history') ? a.history : a.profile) : null
      if (!v || (typeof v === 'object' && 'error' in v)) throw new Error('En la vista previa solo están los activos de tu cartera; la app publicada trae cualquiera.')
      return v
    }
    case '/api/fx': {
      const day = url.searchParams.get('mep')
      if (!day) return snap.fx
      const row = [...snap.mep].reverse().find((r) => r.fecha <= day)
      if (!row) throw new Error('Sin MEP para esa fecha en la vista previa.')
      return {
        data: { date: row.fecha, sell: row.venta },
        meta: { source: 'ArgentinaDatos', sourceUrl: 'https://argentinadatos.com/', fetchedAt: snap.takenAt, dataAt: row.fecha, freshness: 'close', currency: 'ARS por USD' },
      }
    }
  }
  throw new Error('No disponible en la vista previa.')
}
