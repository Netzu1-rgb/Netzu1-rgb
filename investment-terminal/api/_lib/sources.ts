// Adapters: one function per source. Each one validates what the source sends and maps it to our own types,
// so a change on their side fails loudly here instead of showing a wrong number in the app.
import { z } from 'zod'
import { cached, fetchJson, UpstreamError, type Envelope } from './http.js'

const num = z.number().finite()
const optNum = num.nullable().optional().transform((v) => v ?? null)

// ---------- CoinGecko (crypto) ----------

const COINGECKO = 'https://api.coingecko.com/api/v3'

function coingeckoHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY
  return key ? { 'x-cg-demo-api-key': key } : {}
}

const coinSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  image: z.string().nullable().optional(),
  current_price: num.nullable(),
  market_cap: optNum,
  market_cap_rank: optNum,
  total_volume: optNum,
  high_24h: optNum,
  low_24h: optNum,
  price_change_percentage_1h_in_currency: optNum,
  price_change_percentage_24h_in_currency: optNum,
  price_change_percentage_7d_in_currency: optNum,
  price_change_percentage_30d_in_currency: optNum,
  price_change_percentage_1y_in_currency: optNum,
  ath: optNum,
  ath_change_percentage: optNum,
  circulating_supply: optNum,
  last_updated: z.string().nullable().optional(),
})

export interface Coin {
  id: string
  symbol: string
  name: string
  image: string | null
  priceUsd: number
  marketCapUsd: number | null
  rank: number | null
  volume24hUsd: number | null
  high24h: number | null
  low24h: number | null
  change: { h1: number | null; d1: number | null; d7: number | null; d30: number | null; y1: number | null }
  ath: number | null
  athChangePct: number | null
  circulatingSupply: number | null
  updatedAt: string | null
  /** in CoinGecko's "stablecoins" category (null if that list could not be loaded) */
  stable: boolean | null
}

export function parseCoins(raw: unknown): Coin[] {
  const rows = z.array(z.unknown()).parse(raw)
  const coins: Coin[] = []
  for (const row of rows) {
    const r = coinSchema.safeParse(row)
    if (!r.success || r.data.current_price === null) continue // a coin without price is left out, never shown as 0
    const c = r.data
    const image = c.image && c.image.startsWith('https://coin-images.coingecko.com/') ? c.image : null
    coins.push({
      id: c.id,
      symbol: c.symbol.toUpperCase(),
      name: c.name,
      image,
      priceUsd: c.current_price as number,
      marketCapUsd: c.market_cap,
      rank: c.market_cap_rank,
      volume24hUsd: c.total_volume,
      high24h: c.high_24h,
      low24h: c.low_24h,
      change: {
        h1: c.price_change_percentage_1h_in_currency,
        d1: c.price_change_percentage_24h_in_currency,
        d7: c.price_change_percentage_7d_in_currency,
        d30: c.price_change_percentage_30d_in_currency,
        y1: c.price_change_percentage_1y_in_currency,
      },
      ath: c.ath,
      athChangePct: c.ath_change_percentage,
      circulatingSupply: c.circulating_supply,
      updatedAt: c.last_updated ?? null,
      stable: null,
    })
  }
  return coins
}

export const COIN_ID = /^[a-z0-9-]{1,80}$/

/** Top coins by market cap, or the given CoinGecko ids. Both cost one call. */
export async function coinMarkets(ids: string[] = []): Promise<Envelope<Coin[]>> {
  const params = new URLSearchParams({
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: '250',
    page: '1',
    price_change_percentage: '1h,24h,7d,30d,1y',
  })
  if (ids.length) params.set('ids', ids.join(','))
  const url = `${COINGECKO}/coins/markets?${params}`
  const [coins, stable] = await Promise.all([
    cached(`cg:markets:${ids.join(',')}`, 60, async () => parseCoins(await fetchJson('CoinGecko', url, coingeckoHeaders()))),
    stablecoinIds().catch(() => null),
  ])
  const data = coins.map((c) => ({ ...c, stable: stable ? stable.has(c.id) : null }))
  const latest = data.reduce<string | null>((m, c) => (c.updatedAt && (!m || c.updatedAt > m) ? c.updatedAt : m), null)
  return {
    data,
    meta: {
      source: 'CoinGecko',
      sourceUrl: 'https://www.coingecko.com/',
      fetchedAt: new Date().toISOString(),
      dataAt: latest,
      freshness: 'near_realtime',
      currency: 'USD',
      note: 'Precio promedio entre exchanges; se actualiza cada 1–2 minutos.',
    },
  }
}

/** Ids in CoinGecko's stablecoin category; changes rarely, so cached 6 h (1 call). */
async function stablecoinIds(): Promise<Set<string>> {
  const url = `${COINGECKO}/coins/markets?vs_currency=usd&category=stablecoins&per_page=250&page=1`
  const ids = await cached('cg:stable', 6 * 3600, async () => {
    const rows = z.array(z.object({ id: z.string() }).passthrough()).parse(await fetchJson('CoinGecko', url, coingeckoHeaders()))
    return rows.map((r) => r.id)
  })
  return new Set(ids)
}

const globalSchema = z.object({
  data: z.object({
    total_market_cap: z.record(z.string(), num),
    total_volume: z.record(z.string(), num),
    market_cap_percentage: z.record(z.string(), num),
    market_cap_change_percentage_24h_usd: num,
    updated_at: num,
  }),
})

export interface CryptoGlobal {
  totalMarketCapUsd: number
  totalVolumeUsd: number
  btcDominancePct: number
  ethDominancePct: number | null
  marketCapChange24hPct: number
}

export function parseGlobal(raw: unknown): { value: CryptoGlobal; at: string } {
  const g = globalSchema.parse(raw).data
  const cap = g.total_market_cap.usd
  const vol = g.total_volume.usd
  const btc = g.market_cap_percentage.btc
  if (cap === undefined || vol === undefined || btc === undefined) throw new UpstreamError('CoinGecko', 200, 'respuesta sin datos en USD')
  return {
    value: {
      totalMarketCapUsd: cap,
      totalVolumeUsd: vol,
      btcDominancePct: btc,
      ethDominancePct: g.market_cap_percentage.eth ?? null,
      marketCapChange24hPct: g.market_cap_change_percentage_24h_usd,
    },
    at: new Date(g.updated_at * 1000).toISOString(),
  }
}

export async function cryptoGlobal(): Promise<Envelope<CryptoGlobal>> {
  const g = await cached('cg:global', 120, async () => parseGlobal(await fetchJson('CoinGecko', `${COINGECKO}/global`, coingeckoHeaders())))
  return {
    data: g.value,
    meta: {
      source: 'CoinGecko',
      sourceUrl: 'https://www.coingecko.com/en/global-charts',
      fetchedAt: new Date().toISOString(),
      dataAt: g.at,
      freshness: 'near_realtime',
      currency: 'USD',
    },
  }
}

// ---------- Dollar in Argentina ----------

export type FxKind = 'mep' | 'ccl' | 'oficial' | 'blue' | 'mayorista' | 'cripto' | 'tarjeta'

export interface FxRate {
  kind: FxKind
  name: string
  buy: number | null
  sell: number
  updatedAt: string
  source: string
}

const DOLARAPI_KINDS: Record<string, { kind: FxKind; name: string }> = {
  bolsa: { kind: 'mep', name: 'MEP (bolsa)' },
  contadoconliqui: { kind: 'ccl', name: 'Contado con liquidación' },
  oficial: { kind: 'oficial', name: 'Oficial (minorista)' },
  blue: { kind: 'blue', name: 'Blue' },
  mayorista: { kind: 'mayorista', name: 'Mayorista' },
  cripto: { kind: 'cripto', name: 'Cripto' },
  tarjeta: { kind: 'tarjeta', name: 'Tarjeta' },
}

const dolarSchema = z.object({ casa: z.string(), compra: num.nullable().optional(), venta: num, fechaActualizacion: z.string() })

export function parseDolarApi(raw: unknown): FxRate[] {
  const out: FxRate[] = []
  for (const row of z.array(z.unknown()).parse(raw)) {
    const r = dolarSchema.safeParse(row)
    if (!r.success) continue
    const known = DOLARAPI_KINDS[r.data.casa]
    if (!known || r.data.venta <= 0) continue
    out.push({ ...known, buy: r.data.compra ?? null, sell: r.data.venta, updatedAt: r.data.fechaActualizacion, source: 'DolarApi' })
  }
  return out
}

const bcraSchema = z.object({
  results: z.array(z.object({ fecha: z.string(), detalle: z.array(z.object({ codigoMoneda: z.string(), tipoCotizacion: num })) })),
})

export function parseBcra(raw: unknown): { date: string; rate: number } | null {
  const first = bcraSchema.parse(raw).results[0]
  const usd = first?.detalle.find((d) => d.codigoMoneda === 'USD')
  return first && usd && usd.tipoCotizacion > 0 ? { date: first.fecha, rate: usd.tipoCotizacion } : null
}

export interface FxBoard {
  rates: FxRate[]
  bcra: { date: string; rate: number } | null
  errors: string[]
}

/** Both sources are asked; if one fails the other is still shown, with the error listed. */
export async function fxBoard(): Promise<Envelope<FxBoard>> {
  const [dolar, bcra] = await Promise.allSettled([
    cached('fx:dolarapi', 120, async () => parseDolarApi(await fetchJson('DolarApi', 'https://dolarapi.com/v1/dolares'))),
    cached('fx:bcra', 1800, async () =>
      parseBcra(await fetchJson('BCRA', 'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD?limit=10')),
    ),
  ])
  const errors: string[] = []
  if (dolar.status === 'rejected') errors.push(describe(dolar.reason))
  if (bcra.status === 'rejected') errors.push(describe(bcra.reason))
  if (dolar.status === 'rejected' && bcra.status === 'rejected') throw dolar.reason
  const rates = dolar.status === 'fulfilled' ? dolar.value : []
  const latest = rates.reduce<string | null>((m, r) => (!m || r.updatedAt > m ? r.updatedAt : m), null)
  return {
    data: { rates, bcra: bcra.status === 'fulfilled' ? bcra.value : null, errors },
    meta: {
      source: 'DolarApi (MEP, CCL, blue…) y BCRA (oficial)',
      sourceUrl: 'https://dolarapi.com/',
      fetchedAt: new Date().toISOString(),
      dataAt: latest,
      freshness: 'delayed',
      currency: 'ARS por USD',
      note: 'DolarApi no es una fuente oficial: junta cotizaciones publicadas. El dato del BCRA es del último día hábil.',
    },
  }
}

function describe(err: unknown): string {
  return err instanceof UpstreamError ? `${err.source} ${err.message}` : 'error inesperado'
}

const historySchema = z.object({ casa: z.string(), venta: num, fecha: z.string() })

/** MEP of a given day (ArgentinaDatos repeats the last business day on weekends and holidays). */
export async function mepOn(date: string): Promise<Envelope<{ date: string; sell: number }>> {
  const [y, m, d] = date.split('-')
  const raw = await cached(`fx:mep:${date}`, 6 * 3600, () =>
    fetchJson('ArgentinaDatos', `https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa/${y}/${m}/${d}`),
  )
  const r = historySchema.parse(raw)
  return {
    data: { date: r.fecha, sell: r.venta },
    meta: {
      source: 'ArgentinaDatos',
      sourceUrl: 'https://argentinadatos.com/',
      fetchedAt: new Date().toISOString(),
      dataAt: r.fecha,
      freshness: 'close',
      currency: 'ARS por USD',
      note: 'Dólar MEP de cierre (venta) de ese día.',
    },
  }
}
