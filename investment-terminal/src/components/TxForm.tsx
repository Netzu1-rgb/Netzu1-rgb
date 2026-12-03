import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Coin, Quote } from '../../api/_lib/sources'
import { useLive } from '../lib/api'
import { quoteKey } from '../lib/usePositions'
import type { Envelope } from '../../api/_lib/http'
import { api } from '../lib/api'
import { qty, rate, today } from '../lib/format'
import { ASSET_CLASSES, txSchema, type AssetClass, type Tx } from '../lib/portfolio'
import { usePortfolio } from '../lib/store'
import { useSettings } from '../lib/settings'
import { ErrorBox } from './ui'

/**
 * Argentine style first: "40.000" = forty thousand, "1.234,56" = 1234.56. A single dot is a decimal point only
 * when it cannot be a thousands separator ("0.5", "1.25", "0.001"). The form shows how it read the number.
 */
export function parseNumber(input: string): number {
  const s = input.trim().replace(/\s/g, '')
  if (!s) return NaN
  let normalized: string
  if (s.includes(',')) normalized = s.replace(/\./g, '').replace(',', '.')
  else if ((s.match(/\./g) ?? []).length > 1 || /^[1-9]\d{0,2}\.\d{3}$/.test(s)) normalized = s.replace(/\./g, '')
  else normalized = s
  return /^\d*\.?\d+$/.test(normalized) ? Number(normalized) : NaN
}

function Reading({ value }: { value: string }) {
  if (!value.trim()) return null
  const n = parseNumber(value)
  return <span className={`text-[11px] ${Number.isNaN(n) ? 'text-red-300' : 'text-slate-500'}`}>{Number.isNaN(n) ? 'número inválido' : `= ${qty(n)}`}</span>
}

export default function TxForm({ coins, portfolioId, onDone }: { coins: Coin[]; portfolioId: string; onDone: () => void }) {
  const { store, addTx } = usePortfolio()
  const { fx } = useSettings()
  const mepNow = fx.value?.data.rates.find((r) => r.kind === 'mep') ?? null
  const brokers = useMemo(() => [...new Set(store.transactions.map((t) => t.broker).filter(Boolean))], [store.transactions])
  const [f, setF] = useState({
    portfolioId: portfolioId === 'all' ? store.portfolios[0].id : portfolioId,
    date: today(),
    side: 'buy' as 'buy' | 'sell',
    assetClass: 'crypto' as AssetClass,
    coinQuery: '',
    fciName: '',
    symbol: '',
    name: '',
    quantity: '',
    price: '',
    fee: '0',
    currency: 'USD' as 'USD' | 'ARS',
    fxRate: '',
    broker: brokers[0] ?? '',
    note: '',
  })
  const [fxInfo, setFxInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }))

  // non-crypto: check the ticker against the price source while typing
  const [found, setFound] = useState<string | null>(null)
  useEffect(() => {
    const key = f.symbol.trim() && quoteKey(f.assetClass, f.symbol)
    if (!key || !/^[A-Za-z0-9.]{1,12}$/.test(f.symbol.trim())) return setFound(null)
    let alive = true
    const id = window.setTimeout(() => {
      api<Envelope<Record<string, Quote>>>(`/api/quotes?keys=${key}`)
        .then((r) => {
          if (!alive) return
          const q = r.data[key]
          setFound(q ? `✓ cotiza ${q.currency === 'USD' ? 'US$' : '$'} ${rate(q.price)} (${r.meta.source})` : '✗ no aparece en esa lista: revisá el ticker o el tipo de activo')
        })
        .catch(() => alive && setFound(null))
    }, 500)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [f.symbol, f.assetClass])

  const funds = useLive<{ name: string; category: string }[]>(f.assetClass === 'fci' ? '/api/fci' : null, 3600)
  const fundOk = funds.value?.data.some((x) => x.name === f.fciName) ?? false

  const coin = useMemo(() => coins.find((c) => `${c.name} (${c.symbol})` === f.coinQuery) ?? null, [coins, f.coinQuery])

  // operations in pesos: MEP of that day, editable
  useEffect(() => {
    if (f.currency !== 'ARS' || !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return
    let alive = true
    setFxInfo('buscando MEP de ese día…')
    api<Envelope<{ date: string; sell: number }>>(`/api/fx?mep=${f.date}`)
      .then((r) => {
        if (!alive) return
        setF((s) => ({ ...s, fxRate: String(r.data.sell).replace('.', ',') }))
        setFxInfo(`MEP venta del ${r.data.date} según ${r.meta.source}: $ ${rate(r.data.sell)}`)
      })
      .catch((e: Error) => {
        if (!alive) return
        // today's closing MEP is published at the end of the day: use the current one
        if (f.date === today() && mepNow) {
          setF((s) => ({ ...s, fxRate: String(mepNow.sell).replace('.', ',') }))
          setFxInfo(`MEP de este momento según ${mepNow.source}: $ ${rate(mepNow.sell)} (el de cierre de hoy todavía no está publicado)`)
        } else setFxInfo(`No se encontró el MEP de ese día (${e.message}). Cargalo a mano.`)
      })
    return () => {
      alive = false
    }
  }, [f.currency, f.date, mepNow])

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const isCrypto = f.assetClass === 'crypto'
    if (isCrypto && !coin) return setError('Elegí la cripto de la lista.')
    const candidate: Tx = {
      id: crypto.randomUUID(),
      portfolioId: f.portfolioId,
      date: f.date,
      side: f.side,
      assetClass: f.assetClass,
      symbol: isCrypto ? coin!.symbol : f.symbol.trim().toUpperCase(),
      name: isCrypto ? coin!.name : f.name.trim() || (f.assetClass === 'fci' && fundOk ? f.fciName : undefined),
      fciName: f.assetClass === 'fci' && fundOk ? f.fciName : undefined,
      coingeckoId: isCrypto ? coin!.id : undefined,
      quantity: parseNumber(f.quantity),
      price: parseNumber(f.price),
      fee: parseNumber(f.fee || '0'),
      currency: f.currency,
      fxRate: f.currency === 'ARS' ? parseNumber(f.fxRate) : undefined,
      broker: f.broker.trim(),
      note: f.note.trim() || undefined,
    }
    if (candidate.date > today()) return setError('La fecha no puede ser futura.')
    const r = txSchema.safeParse(candidate)
    if (!r.success) {
      const i = r.error.issues[0]
      const field: Record<string, string> = { quantity: 'Cantidad', price: 'Precio', fee: 'Comisión', fxRate: 'Tipo de cambio', symbol: 'Activo' }
      return setError(`${field[String(i.path[0])] ?? String(i.path[0] ?? '')}: ${Number.isNaN(candidate[i.path[0] as 'price']) ? 'número inválido' : i.message}`)
    }
    addTx(r.data)
    onDone()
  }

  const label = 'block space-y-1 text-xs text-slate-400'
  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <label className={label}>
        <span>Cartera</span>
        <select value={f.portfolioId} onChange={(e) => set('portfolioId', e.target.value)} className="w-full">
          {store.portfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        <span>Fecha</span>
        <input type="date" value={f.date} max={today()} onChange={(e) => set('date', e.target.value)} className="w-full" required />
      </label>
      <label className={label}>
        <span>Operación</span>
        <select value={f.side} onChange={(e) => set('side', e.target.value as 'buy' | 'sell')} className="w-full">
          <option value="buy">Compra</option>
          <option value="sell">Venta</option>
        </select>
      </label>
      <label className={label}>
        <span>Tipo de activo</span>
        <select value={f.assetClass} onChange={(e) => set('assetClass', e.target.value as AssetClass)} className="w-full">
          {Object.entries(ASSET_CLASSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>

      {f.assetClass === 'crypto' ? (
        <label className={`${label} col-span-2`}>
          <span>Cripto {coin && <span className="text-sky-300">· {coin.id}</span>}</span>
          <input list="coin-list" value={f.coinQuery} onChange={(e) => set('coinQuery', e.target.value)} placeholder="Escribí Bitcoin, ETH…" className="w-full" />
          <datalist id="coin-list">
            {coins.map((c) => (
              <option key={c.id} value={`${c.name} (${c.symbol})`} />
            ))}
          </datalist>
        </label>
      ) : (
        <>
          {f.assetClass === 'fci' && (
            <label className={`${label} col-span-2 md:col-span-4`}>
              <span>Fondo (lista diaria de CAFCI)</span>
              <input list="fci-list" value={f.fciName} onChange={(e) => set('fciName', e.target.value)} placeholder="Ej.: Balanz Institucional - Clase A" className="w-full" />
              <datalist id="fci-list">
                {(funds.value?.data ?? []).map((x) => (
                  <option key={x.name} value={x.name} />
                ))}
              </datalist>
              <span className={`text-[11px] ${fundOk ? 'text-emerald-300' : 'text-slate-500'}`}>
                {fundOk ? '✓ fondo encontrado: se valoriza con su cuotaparte diaria' : funds.error ? `No se pudo cargar la lista: ${funds.error}` : 'Elegí el nombre exacto; si no lo elegís, queda sin cotización.'}
              </span>
            </label>
          )}
          <label className={label}>
            <span>Ticker</span>
            <input value={f.symbol} onChange={(e) => set('symbol', e.target.value)} placeholder="NVDA, YPFD…" className="w-full" required />
            {found ? (
              <span className={`text-[11px] ${found.startsWith('✓') ? 'text-emerald-300' : 'text-amber-300'}`}>{found}</span>
            ) : (
              <span className="text-[11px] text-slate-500">CEDEAR: NVDA · YPF en pesos: YPFD (acción argentina) · en Nueva York: YPF (acción EE.UU.)</span>
            )}
          </label>
          <label className={label}>
            <span>Nombre (opcional)</span>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} className="w-full" />
          </label>
        </>
      )}
      <label className={label}>
        <span>Cantidad</span>
        <input inputMode="decimal" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} className="w-full" required />
          <Reading value={f.quantity} />
      </label>
      <label className={label}>
        <span>Precio por unidad</span>
        <input inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value)} className="w-full" required />
          <Reading value={f.price} />
      </label>
      <label className={label}>
        <span>Moneda de la operación</span>
        <select value={f.currency} onChange={(e) => set('currency', e.target.value as 'USD' | 'ARS')} className="w-full">
          <option value="USD">Dólares</option>
          <option value="ARS">Pesos</option>
        </select>
      </label>
      <label className={label}>
        <span>Comisión total (misma moneda)</span>
        <input inputMode="decimal" value={f.fee} onChange={(e) => set('fee', e.target.value)} className="w-full" />
        <Reading value={f.fee} />
      </label>
      {f.currency === 'ARS' && (
        <label className={`${label} col-span-2`}>
          <span>Tipo de cambio (pesos por dólar)</span>
          <input inputMode="decimal" value={f.fxRate} onChange={(e) => set('fxRate', e.target.value)} className="w-full" required />
          <Reading value={f.fxRate} />
          {fxInfo && <span className="text-[11px] text-slate-500">{fxInfo}</span>}
        </label>
      )}
      <label className={label}>
        <span>Broker / exchange</span>
        <input list="broker-list" value={f.broker} onChange={(e) => set('broker', e.target.value)} placeholder="Balanz, ARQ, Binance…" className="w-full" />
        <datalist id="broker-list">
          {brokers.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </label>
      <label className={`${label} col-span-2 md:col-span-3`}>
        <span>Nota (opcional)</span>
        <input value={f.note} onChange={(e) => set('note', e.target.value)} className="w-full" />
      </label>
      {error && (
        <div className="col-span-2 md:col-span-4">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
      <div className="col-span-2 flex gap-2 md:col-span-4">
        <button className="btn btn-primary">Guardar operación</button>
        <button type="button" className="btn" onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
