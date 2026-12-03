// Adapters: one function per source. Each one validates what the source sends and maps it to our own types,
// so a change on their side fails loudly here instead of showing a wrong number in the app.
import { z } from 'zod'
import { cached, fetchJson, peek, UpstreamError, type Envelope } from './http.js'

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
  /** pair against USDT on Binance spot, e.g. "BTC/USDT"; null = not on Binance or the list could not be loaded */
  binancePair: string | null
  /** false only when Binance's list was loaded and this symbol is not in it */
  onBinance: boolean | null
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
      binancePair: null,
      onBinance: null,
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
  // coins of the portfolio are usually in the top 250 that is already cached: no extra call
  const top = ids.length ? peek<Coin[]>('cg:markets:') : undefined
  const fromTop = top?.filter((c) => ids.includes(c.id))
  const [coins, stable] = await Promise.all([
    fromTop && fromTop.length === ids.length
      ? fromTop
      : cached(`cg:markets:${ids.join(',')}`, 60, async () => parseCoins(await fetchJson('CoinGecko', url, coingeckoHeaders()))),
    stablecoinIds().catch(() => null),
  ])
  const bases = await binanceBases().catch(() => null)
  const data = coins.map((c) => ({
    ...c,
    stable: stable ? stable.has(c.id) : null,
    onBinance: bases ? bases.has(c.symbol) || c.symbol === 'USDT' : null,
    binancePair: bases?.has(c.symbol) ? `${c.symbol}/USDT` : null,
  }))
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

// ---------- Binance (which coins can be bought there, and under which ticker) ----------
// data-api.binance.vision is Binance's public market-data host; api.binance.com refuses US servers (Vercel runs in the US).
const binanceSchema = z.object({ symbols: z.array(z.object({ baseAsset: z.string(), quoteAsset: z.string(), status: z.string() })) })

/** Base assets that trade against USDT on Binance spot. */
export function parseBinance(raw: unknown): Set<string> {
  return new Set(binanceSchema.parse(raw).symbols.filter((s) => s.quoteAsset === 'USDT' && s.status === 'TRADING').map((s) => s.baseAsset.toUpperCase()))
}

async function binanceBases(): Promise<Set<string>> {
  const list = await cached('binance:bases', 6 * 3600, async () => [
    ...parseBinance(await fetchJson('Binance', 'https://data-api.binance.vision/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING', {}, 10000)),
  ])
  return new Set(list)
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

// ---------- data912 (Argentine market + US stocks) ----------
// Free, no key, NOT official: the site itself calls it educational. Its answers carry no quote time, only the
// HTTP Last-Modified of the list; BYMA prices from free sources are usually delayed. Shown as "con demora".

export type Market = 'cedear' | 'stock_ar' | 'stock_us'

const DATA912_LISTS: { market: Market; path: string; currency: 'ARS' | 'USD' }[] = [
  { market: 'cedear', path: 'live/arg_cedears', currency: 'ARS' },
  { market: 'stock_ar', path: 'live/arg_stocks', currency: 'ARS' },
  { market: 'stock_us', path: 'live/usa_stocks', currency: 'USD' },
  { market: 'stock_us', path: 'live/usa_adrs', currency: 'USD' },
]

const quoteRow = z.object({ symbol: z.string(), c: num.nullable().optional(), pct_change: num.nullable().optional(), v: num.nullable().optional() })

export interface Quote {
  market: Market
  symbol: string
  price: number
  currency: 'ARS' | 'USD'
  changePct: number | null
  volume: number | null
}

export function parseData912(raw: unknown, market: Market, currency: 'ARS' | 'USD'): Quote[] {
  const out: Quote[] = []
  for (const row of z.array(z.unknown()).parse(raw)) {
    const r = quoteRow.safeParse(row)
    if (!r.success || !r.data.c || r.data.c <= 0) continue // no last price: left out, never 0
    out.push({ market, symbol: r.data.symbol.toUpperCase(), price: r.data.c, currency, changePct: r.data.pct_change ?? null, volume: r.data.v ?? null })
  }
  return out
}

async function data912List(l: (typeof DATA912_LISTS)[number]): Promise<{ quotes: Quote[]; at: string | null }> {
  return cached(`d912:${l.path}`, 60, async () => {
    const url = `https://data912.com/${l.path}`
    let res: Response
    try {
      res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
    } catch {
      throw new UpstreamError('data912', 0, 'sin conexión')
    }
    if (!res.ok) throw new UpstreamError('data912', res.status, `respondió ${res.status}`)
    const lm = res.headers.get('last-modified')
    return { quotes: parseData912(await res.json(), l.market, l.currency), at: lm ? new Date(lm).toISOString() : null }
  })
}

export const QUOTE_KEY = /^(cedear|stock_ar|stock_us):[A-Z0-9.]{1,12}$/

/** Quotes for keys like "cedear:NVDA", "stock_ar:YPFD", "stock_us:TSM". Only the lists needed are fetched. */
export async function quotes(keys: string[]): Promise<Envelope<Record<string, Quote>>> {
  const markets = new Set(keys.map((k) => k.split(':')[0] as Market))
  const lists = DATA912_LISTS.filter((l) => markets.has(l.market))
  const results = await Promise.all(lists.map(data912List))
  const byKey: Record<string, Quote> = {}
  for (const r of results) for (const q of r.quotes) byKey[`${q.market}:${q.symbol}`] ??= q
  const data: Record<string, Quote> = {}
  for (const k of keys) if (byKey[k]) data[k] = byKey[k]
  const at = results.map((r) => r.at).filter((x): x is string => !!x).sort()[0] ?? null
  return {
    data,
    meta: {
      source: 'data912 (no oficial)',
      sourceUrl: 'https://data912.com/',
      fetchedAt: new Date().toISOString(),
      dataAt: at,
      freshness: 'delayed',
      note: 'Último precio operado. Fuente gratuita no oficial; la demora exacta no está informada. CEDEARs y acciones argentinas en pesos.',
    },
  }
}

// ---------- FCI (ArgentinaDatos, from CAFCI) ----------
// vcp is the value of 1000 cuotapartes in pesos (checked against Balanz: Balanz Institucional A, vcp 127440.8
// → $ 127,44 per cuotaparte). Daily close, published the next business day.

const FCI_CATEGORIES = ['mercadoDinero', 'rentaFija', 'rentaVariable', 'rentaMixta', 'otros'] as const
const fciRow = z.object({ fondo: z.string(), fecha: z.string().nullable().optional(), vcp: num.nullable().optional(), horizonte: z.string().nullable().optional() })

export interface Fund {
  name: string
  category: (typeof FCI_CATEGORIES)[number]
  date: string
  /** pesos per cuotaparte */
  price: number
}

export function parseFci(raw: unknown, category: Fund['category']): Fund[] {
  const out: Fund[] = []
  for (const row of z.array(z.unknown()).parse(raw)) {
    const r = fciRow.safeParse(row)
    if (!r.success || !r.data.vcp || r.data.vcp <= 0 || !r.data.fecha) continue
    out.push({ name: r.data.fondo.trim(), category, date: r.data.fecha, price: r.data.vcp / 1000 })
  }
  return out
}

export async function allFunds(): Promise<Fund[]> {
  const lists = await Promise.all(
    FCI_CATEGORIES.map((c) =>
      cached(`fci:${c}`, 3600, async () => parseFci(await fetchJson('ArgentinaDatos', `https://api.argentinadatos.com/v1/finanzas/fci/${c}/ultimo`), c)),
    ),
  )
  return lists.flat()
}

function fciMeta(funds: Fund[]): Envelope<unknown>['meta'] {
  return {
    source: 'ArgentinaDatos (datos de CAFCI)',
    sourceUrl: 'https://argentinadatos.com/',
    fetchedAt: new Date().toISOString(),
    dataAt: funds.map((f) => f.date).sort().at(-1) ?? null,
    freshness: 'close',
    currency: 'ARS',
    note: 'Valor de cuotaparte de cierre; se publica al día hábil siguiente.',
  }
}

/** Funds by exact name. Funds that stopped reporting (last date older than 10 days) are left out. */
export async function fundsByName(names: string[]): Promise<Envelope<Record<string, Fund>>> {
  const funds = await allFunds()
  const newest = funds.map((f) => f.date).sort().at(-1) ?? ''
  const cutoff = new Date(Date.parse(newest) - 10 * 86_400_000).toISOString().slice(0, 10)
  const data: Record<string, Fund> = {}
  for (const f of funds) if (names.includes(f.name) && f.date >= cutoff) data[f.name] = f
  return { data, meta: fciMeta(Object.values(data)) }
}

/** Names of the funds that reported in the last 10 days, for the picker. */
export async function fundNames(): Promise<Envelope<{ name: string; category: string }[]>> {
  const funds = await allFunds()
  const newest = funds.map((f) => f.date).sort().at(-1) ?? ''
  const cutoff = new Date(Date.parse(newest) - 10 * 86_400_000).toISOString().slice(0, 10)
  const live = funds.filter((f) => f.date >= cutoff)
  return { data: live.map((f) => ({ name: f.name, category: f.category })).sort((a, b) => a.name.localeCompare(b.name)), meta: fciMeta(live) }
}
