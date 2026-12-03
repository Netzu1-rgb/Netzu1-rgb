// One asset in depth: daily price history in USD (for returns, volatility and trend) and a short description.
// History: data912 (US stocks/ETFs in USD; Argentine stocks and CEDEARs in pesos, turned into dollars with the
// MEP of each day from ArgentinaDatos) and CoinGecko for crypto. Description: Wikidata (company found by its
// ticker on its exchange) + Wikipedia, or CoinGecko for crypto. Nothing here is a forecast.
import { z } from 'zod'
import { cached, fetchJson, UpstreamError, type Envelope } from './http.js'
import { COIN_ID } from './sources.js'

export const ASSET_KEY = /^(?:(cedear|stock_ar|stock_us|etf):([A-Z0-9.]{1,12})|crypto:([a-z0-9-]{1,80}))$/

export interface History {
  dates: string[]
  /** daily close in USD */
  close: number[]
  /** 365 for crypto (trades every day), 252 for markets that close on weekends */
  periodsPerYear: number
}

const KEEP = 420 // ~1.7 years of trading days: enough for 1-year stats and a 200-day average

function cgHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY
  return key ? { 'x-cg-demo-api-key': key } : {}
}

const usaSchema = z.object({ dates: z.array(z.string()), prices: z.array(z.number().nullable()) })
const arSchema = z.array(z.object({ date: z.string(), c: z.number().nullable() }))
const mepSchema = z.array(z.object({ fecha: z.string(), venta: z.number() }))
const cgChartSchema = z.object({ prices: z.array(z.tuple([z.number(), z.number()])) })

export function parseUsa(raw: unknown): { dates: string[]; close: number[] } | null {
  const r = usaSchema.safeParse(raw)
  if (!r.success || r.data.dates.length !== r.data.prices.length || !r.data.dates.length) return null
  const dates: string[] = []
  const close: number[] = []
  r.data.dates.forEach((d, i) => {
    const p = r.data.prices[i]
    if (p !== null && p > 0) {
      dates.push(d)
      close.push(p)
    }
  })
  return { dates, close }
}

/** Pesos → dollars with the MEP of that day (or the last one published before it). */
export function toUsdWithMep(rows: { date: string; c: number | null }[], mep: { fecha: string; venta: number }[]): { dates: string[]; close: number[] } {
  const m = [...mep].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const dates: string[] = []
  const close: number[] = []
  let j = -1
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    while (j + 1 < m.length && m[j + 1].fecha <= r.date) j++
    if (j < 0 || r.c === null || r.c <= 0) continue
    dates.push(r.date)
    close.push(r.c / m[j].venta)
  }
  return { dates, close }
}

/**
 * Unadjusted series show a split as a one-day jump by a whole factor (YPFD: 83.000 → 8.105 on 3/8/2026, 10 to 1).
 * A one-day move of ×n or ÷n (n ≥ 2, within 6 %) is taken as a split and the earlier prices are rescaled.
 * Each adjustment is reported so the user can check it.
 */
export function adjustSplits(dates: string[], close: number[]): { close: number[]; splits: { date: string; ratio: number }[] } {
  const out = [...close]
  const splits: { date: string; ratio: number }[] = []
  for (let i = 1; i < out.length; i++) {
    const r = out[i - 1] / out[i]
    const down = r >= 1.9 ? Math.round(r) : 0
    const up = 1 / r >= 1.9 ? Math.round(1 / r) : 0
    const n = down >= 2 && Math.abs(r / down - 1) < 0.06 ? down : up >= 2 && Math.abs(1 / r / up - 1) < 0.06 ? 1 / up : 0
    if (!n) continue
    for (let j = 0; j < i; j++) out[j] /= n
    splits.push({ date: dates[i], ratio: n })
  }
  return { close: out, splits }
}

const splitNote = (splits: { date: string; ratio: number }[]) =>
  splits.length
    ? ' Ajustado por ' + splits.map((s) => `${s.ratio >= 1 ? `split ${s.ratio} a 1` : `agrupamiento 1 a ${Math.round(1 / s.ratio)}`} el ${s.date.split('-').reverse().join('/')}`).join(', ') + ' (detectado en los datos, verificalo).'
    : ''

const mepHistory = () => cached('mep:all', 6 * 3600, async () => mepSchema.parse(await fetchJson('ArgentinaDatos', 'https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa', {}, 15000)))

async function data912(path: string): Promise<unknown> {
  const raw = await fetchJson('data912', `https://data912.com/historical/${path}`, {}, 15000)
  if (raw && typeof raw === 'object' && 'Error' in raw) throw new UpstreamError('data912', 404, 'no tiene historial de ese ticker')
  return raw
}

const tail = (h: { dates: string[]; close: number[] }, n = KEEP) => {
  const dates = h.dates.slice(-n)
  const adj = adjustSplits(dates, h.close.slice(-n))
  return { dates, close: adj.close, note: splitNote(adj.splits) }
}

export async function history(key: string): Promise<Envelope<History>> {
  const m = ASSET_KEY.exec(key)
  if (!m) throw new UpstreamError('app', 400, 'activo inválido')
  const [, cls, sym, coin] = m
  return cached(`hist:${key}`, 3 * 3600, async () => {
    const fetchedAt = new Date().toISOString()
    if (coin) {
      if (!COIN_ID.test(coin)) throw new UpstreamError('app', 400, 'activo inválido')
      const r = cgChartSchema.parse(await fetchJson('CoinGecko', `https://api.coingecko.com/api/v3/coins/${coin}/market_chart?vs_currency=usd&days=365&interval=daily`, cgHeaders(), 12000))
      // the last point is "now", not a daily close: keep one value per day
      const byDay = new Map<string, number>()
      for (const [t, p] of r.prices) byDay.set(new Date(t).toISOString().slice(0, 10), p)
      const dates = [...byDay.keys()]
      return {
        data: { dates, close: dates.map((d) => byDay.get(d)!), periodsPerYear: 365 },
        meta: { source: 'CoinGecko', sourceUrl: 'https://www.coingecko.com/', fetchedAt, dataAt: dates.at(-1) ?? null, freshness: 'close', currency: 'USD', note: 'Un valor por día, último año.' },
      }
    }
    const meta = (note: string, dataAt: string | null) => ({ source: 'data912 (no oficial)', sourceUrl: 'https://data912.com/', fetchedAt, dataAt, freshness: 'close' as const, currency: 'USD', note })
    if (cls !== 'stock_ar') {
      // CEDEARs follow their US share: its history in dollars avoids mixing in the peso
      try {
        const h = parseUsa(await data912(`usa_stocks/${sym}`))
        if (h && h.dates.length) {
          const { note: adjNote, ...t } = tail(h)
          const note = (cls === 'cedear' ? 'Historial de la acción en EE.UU. (en dólares), que el CEDEAR replica.' : 'Cierres diarios en dólares.') + adjNote
          return { data: { ...t, periodsPerYear: 252 }, meta: meta(note, t.dates.at(-1) ?? null) }
        }
      } catch (err) {
        if (cls !== 'cedear') throw err
      }
    }
    const path = cls === 'stock_ar' ? `stocks/${sym}` : `cedears/${sym}`
    const [rows, mep] = await Promise.all([data912(path).then((r) => arSchema.parse(r)), mepHistory()])
    const { note: adjNote, ...t } = tail(toUsdWithMep(rows, mep))
    return {
      data: { ...t, periodsPerYear: 252 },
      meta: meta('Cierres en pesos pasados a dólares con el MEP de cada día (ArgentinaDatos).' + adjNote, t.dates.at(-1) ?? null),
    }
  })
}

// ---------- description ----------

export interface Profile {
  title: string
  text: string
  url: string
  /** 'ticker': the company listed with that ticker on its exchange; 'name': best text match, may be wrong */
  matchedBy: 'ticker' | 'name' | 'coingecko'
}

const UA = { 'User-Agent': 'investment-terminal/0.1 (personal use, low volume)' }
const EXCHANGES: Record<string, string[]> = {
  us: ['Q82059', 'Q13677', 'Q846626', 'Q10593835'], // Nasdaq, NYSE, NYSE American, NYSE Arca
  ar: ['Q891560'], // Bolsa de Comercio de Buenos Aires
}

const sparqlSchema = z.object({
  results: z.object({ bindings: z.array(z.object({ es: z.object({ value: z.string() }).optional(), en: z.object({ value: z.string() }).optional() })) }),
})

async function wikidataByTicker(ticker: string, market: 'us' | 'ar'): Promise<{ lang: 'es' | 'en'; title: string } | null> {
  const ex = EXCHANGES[market].map((q) => `wd:${q}`).join(' ')
  const q = `SELECT DISTINCT ?item ?es ?en WHERE { VALUES ?ex { ${ex} } ?item p:P414 ?st . ?st ps:P414 ?ex ; pq:P249 "${ticker}" .
    OPTIONAL { ?es schema:about ?item ; schema:isPartOf <https://es.wikipedia.org/> } OPTIONAL { ?en schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> } } LIMIT 3`
  const raw = await fetchJson('Wikidata', `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { ...UA, Accept: 'application/sparql-results+json' }, 12000)
  const rows = sparqlSchema.parse(raw).results.bindings
  if (rows.length !== 1) return null // none, or ambiguous: better nothing than the wrong company
  const r = rows[0]
  const pick = r.es ? { lang: 'es' as const, url: r.es.value } : r.en ? { lang: 'en' as const, url: r.en.value } : null
  return pick ? { lang: pick.lang, title: decodeURIComponent(pick.url.split('/wiki/')[1]).replace(/_/g, ' ') } : null
}

const extractSchema = z.object({ query: z.object({ pages: z.record(z.string(), z.object({ title: z.string(), extract: z.string().optional(), missing: z.unknown().optional() })) }) })

async function wikipediaIntro(lang: 'es' | 'en', title: string): Promise<{ title: string; text: string } | null> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(title)}`
  const page = Object.values(extractSchema.parse(await fetchJson('Wikipedia', url, UA)).query.pages)[0]
  if (!page || page.missing !== undefined || !page.extract) return null
  return { title: page.title, text: shorten(page.extract) }
}

const searchSchema = z.object({ query: z.object({ search: z.array(z.object({ title: z.string() })) }) })

const GENERIC = new Set(['etf', 'inc', 'corp', 'corporation', 'cedear', 'global', 'fund', 'trust', 'the', 'holdings', 'holding', 'company', 'group', 'plc', 'ltd', 'class', 'clase', 'shares', 'index'])
const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !GENERIC.has(w))

/** A search hit counts only if its title shares a distinctive word with the name ("Energía nuclear" ≠ "Global X Uranium ETF"). */
export function titleMatches(name: string, title: string): boolean {
  const t = new Set(words(title))
  return words(name).some((w) => t.has(w))
}

async function wikipediaSearch(name: string): Promise<{ title: string } | null> {
  const url = `https://es.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&srsearch=${encodeURIComponent(name)}`
  const hit = searchSchema.parse(await fetchJson('Wikipedia', url, UA)).query.search[0]
  return hit && titleMatches(name, hit.title) ? hit : null
}

/** First paragraphs, up to ~900 characters, cut at a sentence. */
export function shorten(text: string, max = 900): string {
  const clean = text.replace(/<[^>]+>/g, '').replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'))
  return (end > max * 0.4 ? cut.slice(0, end + 1) : cut + '…').trim()
}

const cgCoinSchema = z.object({ name: z.string(), description: z.record(z.string(), z.string()).optional(), links: z.object({ homepage: z.array(z.string()).optional() }).optional() })

export async function profile(key: string, name: string | null): Promise<Envelope<Profile | null>> {
  const m = ASSET_KEY.exec(key)
  if (!m) throw new UpstreamError('app', 400, 'activo inválido')
  const [, cls, sym, coin] = m
  const cleanName = name?.replace(/^CEDEAR\s+/i, '').replace(/[^\p{L}\p{N} .&'-]/gu, ' ').trim().slice(0, 80) || null
  return cached(`prof:${key}:${cleanName ?? ''}`, 7 * 86400, async () => {
    const fetchedAt = new Date().toISOString()
    if (coin) {
      const r = cgCoinSchema.parse(await fetchJson('CoinGecko', `https://api.coingecko.com/api/v3/coins/${coin}?localization=true&tickers=false&market_data=false&community_data=false&developer_data=false`, cgHeaders(), 12000))
      const text = r.description?.es?.trim() || r.description?.en?.trim() || ''
      return {
        data: text ? { title: r.name, text: shorten(text), url: `https://www.coingecko.com/es/monedas/${coin}`, matchedBy: 'coingecko' } : null,
        meta: { source: 'CoinGecko', sourceUrl: 'https://www.coingecko.com/', fetchedAt, dataAt: null, freshness: 'close' },
      }
    }
    const meta = (source: string) => ({ source, sourceUrl: 'https://www.wikipedia.org/', fetchedAt, dataAt: null, freshness: 'close' as const })
    const byTicker = await wikidataByTicker(sym, cls === 'stock_ar' ? 'ar' : 'us').catch(() => null)
    if (byTicker) {
      const intro = await wikipediaIntro(byTicker.lang, byTicker.title)
      if (intro)
        return { data: { ...intro, url: `https://${byTicker.lang}.wikipedia.org/wiki/${encodeURIComponent(intro.title.replace(/ /g, '_'))}`, matchedBy: 'ticker' }, meta: meta('Wikidata + Wikipedia') }
    }
    if (cleanName) {
      const hit = await wikipediaSearch(cleanName)
      const intro = hit ? await wikipediaIntro('es', hit.title) : null
      if (intro) return { data: { ...intro, url: `https://es.wikipedia.org/wiki/${encodeURIComponent(intro.title.replace(/ /g, '_'))}`, matchedBy: 'name' }, meta: meta('Wikipedia (búsqueda por nombre)') }
    }
    return { data: null, meta: meta('Wikidata + Wikipedia') }
  })
}
