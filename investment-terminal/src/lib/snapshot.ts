// Preview build only (VITE_SNAPSHOT=1): answers the /api calls from a saved copy of real responses, because the
// preview page cannot reach the data sources. Never used by the published app.
import type { Envelope } from '../../api/_lib/http'
import type { Coin } from '../../api/_lib/sources'
import data from '../snapshot/data.json'

interface Snapshot {
  takenAt: string
  markets: Envelope<Coin[]>
  global: Envelope<unknown>
  fx: Envelope<unknown>
  mep: { fecha: string; venta: number }[]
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
