// Portfolio model and calculations. Everything is computed from the list of operations; nothing is stored
// besides the operations themselves. Amounts are converted to USD with the exchange rate of each operation.
import { z } from 'zod'
import { planSchema } from './plan'

export const ASSET_CLASSES = {
  crypto: 'Cripto',
  cedear: 'CEDEAR',
  stock_ar: 'Acción argentina',
  stock_us: 'Acción EE.UU.',
  etf: 'ETF',
  fci: 'FCI',
  bond: 'Bono / ON',
  other: 'Otro',
} as const
export type AssetClass = keyof typeof ASSET_CLASSES

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha AAAA-MM-DD')
const positive = z.number().finite().positive()

export const txSchema = z
  .object({
    id: z.string().min(1).max(64),
    portfolioId: z.string().min(1).max(64),
    date: isoDate,
    side: z.enum(['buy', 'sell']),
    assetClass: z.enum(Object.keys(ASSET_CLASSES) as [AssetClass, ...AssetClass[]]),
    symbol: z.string().trim().min(1).max(20),
    name: z.string().max(120).optional(),
    coingeckoId: z.string().regex(/^[a-z0-9-]{1,80}$/).optional(),
    /** FCI: exact fund name as published by CAFCI, for its daily cuotaparte */
    fciName: z.string().trim().min(1).max(120).optional(),
    quantity: positive,
    price: z.number().finite().nonnegative(),
    fee: z.number().finite().nonnegative(),
    currency: z.enum(['USD', 'ARS']),
    /** ARS per USD used to convert this operation (MEP of that day by default). Required for ARS. */
    fxRate: positive.optional(),
    broker: z.string().max(60),
    note: z.string().max(300).optional(),
  })
  .refine((t) => t.currency === 'USD' || t.fxRate !== undefined, { message: 'Falta el tipo de cambio de una operación en pesos', path: ['fxRate'] })
  .refine((t) => t.assetClass !== 'crypto' || t.coingeckoId !== undefined, { message: 'Falta el id de CoinGecko', path: ['coingeckoId'] })
export type Tx = z.infer<typeof txSchema>

export const storeSchema = z.object({
  version: z.literal(1),
  portfolios: z.array(z.object({ id: z.string().min(1).max(64), name: z.string().trim().min(1).max(60) })).min(1),
  transactions: z.array(txSchema),
  lastExportAt: z.string().optional(),
  /** contribution plan (themes and caps); optional so older files still import */
  plan: planSchema.optional(),
})
export type Store = z.infer<typeof storeSchema>

export function emptyStore(): Store {
  return { version: 1, portfolios: [{ id: 'principal', name: 'Principal' }], transactions: [] }
}

/** Same asset = same key. Crypto by CoinGecko id; the rest by class + symbol. */
export function assetKey(t: Pick<Tx, 'assetClass' | 'symbol' | 'coingeckoId'>): string {
  return t.assetClass === 'crypto' ? `crypto:${t.coingeckoId}` : `${t.assetClass}:${t.symbol.trim().toUpperCase()}`
}

export function toUsd(amount: number, t: Pick<Tx, 'currency' | 'fxRate'>): number {
  return t.currency === 'USD' ? amount : amount / (t.fxRate as number)
}

export interface Position {
  key: string
  portfolioId: string
  assetClass: AssetClass
  symbol: string
  name: string
  coingeckoId?: string
  fciName?: string
  quantity: number
  /** remaining cost (FIFO), fees included */
  costUsd: number
  avgCostUsd: number
  realizedUsd: number
  brokers: string[]
  firstDate: string
  priceUsd: number | null
  valueUsd: number | null
  unrealizedUsd: number | null
  unrealizedPct: number | null
}

export interface Issue {
  txId: string
  message: string
}

const EPS = 1e-9

/** FIFO cost basis. Sells that exceed the holding are reported as issues and not applied. */
export function computePositions(txs: Tx[], prices: Record<string, number | undefined> = {}): { positions: Position[]; issues: Issue[] } {
  const ordered = txs.map((t, i) => ({ t, i })).sort((a, b) => a.t.date.localeCompare(b.t.date) || (a.t.side === b.t.side ? a.i - b.i : a.t.side === 'buy' ? -1 : 1))
  const lots = new Map<string, { qty: number; unitCostUsd: number }[]>()
  const pos = new Map<string, Omit<Position, 'priceUsd' | 'valueUsd' | 'unrealizedUsd' | 'unrealizedPct' | 'quantity' | 'costUsd' | 'avgCostUsd'>>()
  const issues: Issue[] = []

  for (const { t } of ordered) {
    const key = `${t.portfolioId}|${assetKey(t)}`
    if (!pos.has(key))
      pos.set(key, { key, portfolioId: t.portfolioId, assetClass: t.assetClass, symbol: t.symbol.toUpperCase(), name: t.name ?? t.fciName ?? t.symbol, coingeckoId: t.coingeckoId, fciName: t.fciName, realizedUsd: 0, brokers: [], firstDate: t.date })
    const p = pos.get(key)!
    if (t.broker && !p.brokers.includes(t.broker)) p.brokers.push(t.broker)
    const queue = lots.get(key) ?? []
    lots.set(key, queue)

    if (t.side === 'buy') {
      queue.push({ qty: t.quantity, unitCostUsd: toUsd(t.price * t.quantity + t.fee, t) / t.quantity })
      continue
    }
    const held = queue.reduce((s, l) => s + l.qty, 0)
    if (t.quantity > held + EPS * Math.max(1, held)) {
      issues.push({ txId: t.id, message: `Venta de ${fmtQty(t.quantity)} ${p.symbol} el ${fmtDate(t.date)}, pero en ese momento había ${fmtQty(held)}. No se aplicó.` })
      continue
    }
    let left = t.quantity
    let cost = 0
    while (left > EPS && queue.length) {
      const lot = queue[0]
      const take = Math.min(lot.qty, left)
      cost += take * lot.unitCostUsd
      lot.qty -= take
      left -= take
      if (lot.qty <= EPS * Math.max(1, take)) queue.shift()
    }
    p.realizedUsd += toUsd(t.price * t.quantity - t.fee, t) - cost
  }

  const positions: Position[] = []
  for (const [key, p] of pos) {
    const queue = lots.get(key) ?? []
    const quantity = queue.reduce((s, l) => s + l.qty, 0)
    const costUsd = queue.reduce((s, l) => s + l.qty * l.unitCostUsd, 0)
    const price = prices[assetKey(p)]
    const open = quantity > EPS
    const valueUsd = open && price !== undefined ? price * quantity : open ? null : 0
    positions.push({
      ...p,
      quantity: open ? quantity : 0,
      costUsd: open ? costUsd : 0,
      avgCostUsd: open ? costUsd / quantity : 0,
      priceUsd: price ?? null,
      valueUsd,
      unrealizedUsd: valueUsd !== null && open ? valueUsd - costUsd : open ? null : 0,
      unrealizedPct: valueUsd !== null && open && costUsd > 0 ? (valueUsd / costUsd - 1) * 100 : null,
    })
  }
  return { positions, issues }
}

export interface Totals {
  investedUsd: number
  /** value of the open positions that have a price */
  valueUsd: number
  /** cost of those same positions, to compare like with like */
  pricedCostUsd: number
  unrealizedUsd: number
  realizedUsd: number
  unpriced: number
}

export function totals(positions: Position[]): Totals {
  const open = positions.filter((p) => p.quantity > 0)
  const priced = open.filter((p) => p.valueUsd !== null)
  const sum = (xs: Position[], f: (p: Position) => number) => xs.reduce((s, p) => s + f(p), 0)
  return {
    investedUsd: sum(open, (p) => p.costUsd),
    valueUsd: sum(priced, (p) => p.valueUsd as number),
    pricedCostUsd: sum(priced, (p) => p.costUsd),
    unrealizedUsd: sum(priced, (p) => p.unrealizedUsd as number),
    realizedUsd: sum(positions, (p) => p.realizedUsd),
    unpriced: open.length - priced.length,
  }
}

const fmtQty = (n: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 8 }).format(n)
const fmtDate = (iso: string) => iso.split('-').reverse().join('/')
