import { useMemo, useState } from 'react'
import type { Coin } from '../../api/_lib/sources'
import { useLive } from '../lib/api'
import { changeClass, compact, money, pct, qty } from '../lib/format'
import { heatColor, legend, PERIODS, type Period } from '../lib/heat'
import { ASSET_CLASSES, assetKey, type Position } from '../lib/portfolio'
import { assetHref } from '../lib/links'
import { trendBucket } from '../lib/stats'
import { useTrends } from '../lib/useTrends'
import { useConvert } from '../lib/settings'
import { usePositions } from '../lib/usePositions'
import { usePortfolio } from '../lib/store'
import Treemap, { type Group, type Tile } from '../components/Treemap'
import { ErrorBox, Loading, SourceBadge } from '../components/ui'

type Universe = 'crypto' | 'portfolio'
type SizeBy = 'cap' | 'volume' | 'exposure'
type Scale = 'compressed' | 'proportional' | 'equal'
type Show = 'all' | 'up' | 'down' | 'trend'

/**
 * Area = value^exponent. Proportional (1) is the honest one but Bitcoin takes half the map and the small coins
 * vanish; compressed (0.35) keeps the order of sizes and leaves every top-100 tile big enough to read its label
 * (measured with real data: smallest tile ≈ 56 px wide at 1100×600, largest ≈ 220 px).
 */
const SCALE_EXP: Record<Scale, number> = { compressed: 0.35, proportional: 1, equal: 0 }
const SCALE_LABEL: Record<Scale, string> = { compressed: 'Comprimido', proportional: 'Proporcional', equal: 'Iguales' }

const SIZE_LABEL: Record<SizeBy, string> = { cap: 'Capitalización', volume: 'Volumen 24 h', exposure: 'Mi exposición' }

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}
function save(key: string, v: string) {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* preference only */
  }
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; disabled?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex max-w-full overflow-x-auto rounded-md border border-line text-xs" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          disabled={!!o.disabled}
          title={o.disabled}
          onClick={() => onChange(o.id)}
          className={`whitespace-nowrap px-2.5 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-35 ${value === o.id ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-panel-2'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function Heatmap() {
  const { store } = usePortfolio()
  // with a portfolio loaded, the map opens on it (unless the user chose otherwise before)
  const [universe, setUniverseState] = useState<Universe>(() => read('heat.universe', ['crypto', 'portfolio'] as const, store.transactions.length ? 'portfolio' : 'crypto'))
  const [sizeBy, setSizeBy] = useState<SizeBy>(() => read('heat.size', ['cap', 'volume', 'exposure'] as const, universe === 'portfolio' ? 'exposure' : 'cap'))
  const [period, setPeriod] = useState<Period>(() => read('heat.period', ['h1', 'd1', 'd7', 'd30', 'y1', 'since'] as const, 'd1'))
  const [scale, setScale] = useState<Scale>(() => read('heat.scale', ['compressed', 'proportional', 'equal'] as const, 'compressed'))
  const [count, setCount] = useState(100)
  const area = (v: number | null | undefined) => (v && v > 0 ? v ** SCALE_EXP[scale] : 0)
  const [noStable, setNoStable] = useState(true)
  const [onlyBinance, setOnlyBinanceState] = useState(() => read('heat.binance', ['1', '0'] as const, '1') === '1')
  const setOnlyBinance = (v: boolean) => {
    setOnlyBinanceState(v)
    save('heat.binance', v ? '1' : '0')
  }
  const [more, setMore] = useState(false)
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>(() => read('heat.show', ['all', 'up', 'down', 'trend'] as const, 'all'))
  const markets = useLive<Coin[]>('/api/crypto/markets', 90)
  const { positions, totals: tot, quotes, stockChanges } = usePositions('all')
  const { currency, convert } = useConvert()
  const trends = useTrends(universe === 'portfolio' ? positions.filter((p) => p.quantity > 0).map(assetKey) : [])
  const keep = (ch: number | null, key?: string) => {
    if (show === 'up') return ch !== null && ch > 0
    if (show === 'down') return ch !== null && ch < 0
    if (show === 'trend') {
      const s = key ? trends[key]?.score : null
      return s != null && trendBucket(s) === 'pos'
    }
    return true
  }

  const setUniverse = (u: Universe) => {
    setUniverseState(u)
    save('heat.universe', u)
    if (u === 'crypto' && sizeBy === 'exposure') setSizeBy('cap')
    if (u === 'portfolio') setSizeBy('exposure')
    if (u === 'crypto' && period === 'since') setPeriod('d1')
    if (u === 'crypto' && show === 'trend') setShow('all')
  }

  const held = useMemo(() => {
    const m = new Map<string, Position>()
    for (const p of positions) if (p.quantity > 0 && p.coingeckoId) m.set(p.coingeckoId, p)
    return m
  }, [positions])

  const coinsById = useMemo(() => {
    const m = new Map<string, Coin>()
    for (const c of [...(quotes.value?.data ?? []), ...(markets.value?.data ?? [])]) m.set(c.id, c)
    return m
  }, [markets.value, quotes.value])

  const q = query.trim().toLowerCase()
  const matches = (symbol: string, name: string) => !q || symbol.toLowerCase().includes(q) || name.toLowerCase().includes(q)

  const coinChange = (c: Coin | undefined, p: Period): number | null =>
    !c ? null : p === 'h1' || p === 'd1' || p === 'd7' || p === 'd30' || p === 'y1' ? c.change[p] : null

  const { groups, hidden } = useMemo((): { groups: Group[]; hidden: string[] } => {
    if (universe === 'crypto') {
      const list = (markets.value?.data ?? [])
        .filter((c) => !(noStable && c.stable) && !(onlyBinance && c.onBinance === false))
        .slice(0, count)
        .filter((c) => keep(coinChange(c, period)))
      const tiles: Tile[] = list.map((c) => {
        const ch = coinChange(c, period)
        const pos = held.get(c.id)
        return {
          id: c.id,
          label: c.symbol,
          size: area(sizeBy === 'volume' ? c.volume24hUsd : c.marketCapUsd),
          color: heatColor(ch, period),
          value: pct(ch),
          detail: money(convert(c.priceUsd), currency),
          held: !!pos,
          dimmed: !matches(c.symbol, c.name),
          href: assetHref(`crypto:${c.id}`, c.name),
          ariaLabel: `${c.name} ${pct(ch)}`,
        }
      })
      return { groups: [{ name: 'Cripto', tiles }], hidden: [] }
    }
    // my portfolio, grouped by asset class
    const open = positions.filter((p) => p.quantity > 0)
    const byClass = new Map<string, Tile[]>()
    const hiddenList: string[] = []
    for (const p of open) {
      const coin = p.coingeckoId ? coinsById.get(p.coingeckoId) : undefined
      const ch = period === 'since' ? p.unrealizedPct : coin ? coinChange(coin, period) : period === 'd1' ? (stockChanges[`${p.assetClass}:${p.symbol}`] ?? null) : null
      const size = sizeBy === 'exposure' ? p.valueUsd : sizeBy === 'volume' ? (coin?.volume24hUsd ?? null) : (coin?.marketCapUsd ?? null)
      if (!keep(ch, assetKey(p))) continue
      if (size === null || size <= 0) {
        hiddenList.push(p.symbol)
        continue
      }
      const name = ASSET_CLASSES[p.assetClass]
      if (!byClass.has(name)) byClass.set(name, [])
      byClass.get(name)!.push({
        id: p.key,
        label: p.symbol,
        size: area(size),
        color: heatColor(ch, period),
        value: pct(ch),
        detail: money(convert(p.valueUsd), currency),
        held: false,
        dimmed: !matches(p.symbol, p.name),
        href: assetHref(assetKey(p), p.name),
        ariaLabel: `${p.name} ${pct(ch)}`,
      })
    }
    return { groups: [...byClass].map(([name, tiles]) => ({ name, tiles })), hidden: hiddenList }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [universe, markets.value, noStable, count, period, sizeBy, scale, held, positions, coinsById, stockChanges, q, currency, convert, show, trends, onlyBinance])

  function tooltip(t: Tile) {
    const pos = universe === 'crypto' ? held.get(t.id) : positions.find((p) => p.key === t.id)
    const coin = universe === 'crypto' ? coinsById.get(t.id) : pos?.coingeckoId ? coinsById.get(pos.coingeckoId) : undefined
    const row = (k: string, v: React.ReactNode, cls = '') => (
      <div className="flex justify-between gap-3">
        <span className="text-slate-400">{k}</span>
        <span className={`font-mono tabular-nums ${cls}`}>{v}</span>
      </div>
    )
    return (
      <div className="space-y-1">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="font-semibold text-slate-100">{t.label}</span>
          <span className="truncate text-slate-400">{coin?.name ?? pos?.name}</span>
        </div>
        {coin && row('Binance', coin.binancePair ?? (coin.onBinance === false ? 'no cotiza' : '—'), coin.binancePair ? 'text-amber-300' : 'text-slate-500')}
        {coin && row('Precio', money(convert(coin.priceUsd), currency))}
        {PERIODS.filter((p) => p.id !== 'q' && p.id !== 'since').map((p) => {
          const v = coinChange(coin, p.id)
          return coin ? <div key={p.id}>{row(p.label, pct(v), changeClass(v))}</div> : null
        })}
        {!coin && pos?.priceUsd != null && row('Precio (en USD)', money(convert(pos.priceUsd), currency))}
        {pos && universe === 'portfolio' && trends[assetKey(pos)]?.score != null && row('Tendencia', `${trends[assetKey(pos)].score} / 10`)}
        {!coin && pos && row('Día', pct(stockChanges[`${pos.assetClass}:${pos.symbol}`] ?? null), changeClass(stockChanges[`${pos.assetClass}:${pos.symbol}`] ?? null))}
        {coin && row('Capitalización', compact(convert(coin.marketCapUsd), currency))}
        {coin && row('Volumen 24 h', compact(convert(coin.volume24hUsd), currency))}
        {pos && (
          <div className="mt-2 space-y-1 border-t border-line pt-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">En tu cartera</div>
            {row('Cantidad', qty(pos.quantity))}
            {row('Valor', money(convert(pos.valueUsd), currency))}
            {row('Desde compra', `${pct(pos.unrealizedPct)}`, changeClass(pos.unrealizedPct))}
            {row('Resultado', money(convert(pos.unrealizedUsd), currency), changeClass(pos.unrealizedUsd))}
            {row('Peso en cartera', pos.valueUsd !== null && tot.valueUsd > 0 ? pct((pos.valueUsd / tot.valueUsd) * 100, 1).replace('+', '') : '—')}
          </div>
        )}
        <div className="border-t border-line pt-1.5 text-[11px] text-sky-300">{touch ? 'Tocá de nuevo para ver la ficha →' : 'Clic para ver la ficha →'}</div>
      </div>
    )
  }

  const meta = universe === 'crypto' ? markets.value?.meta : (quotes.value?.meta ?? markets.value?.meta)
  const loading = universe === 'crypto' ? !markets.value && !markets.error : false
  const error = universe === 'crypto' ? markets.error : quotes.error
  const empty = groups.every((g) => g.tiles.length === 0)
  const height = typeof window !== 'undefined' && window.innerWidth < 640 ? 920 : Math.max(480, Math.round(window.innerHeight - 260))

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-semibold">Mapa de calor</h1>
        <input placeholder="Buscar…" value={query} onChange={(e) => setQuery(e.target.value)} className="w-36" aria-label="Buscar en el mapa" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Seg label="Universo" value={universe} onChange={setUniverse} options={[{ id: 'crypto', label: 'Cripto' }, { id: 'portfolio', label: 'Mi cartera' }]} />
        <Seg
          label="Período"
          value={period}
          onChange={(p) => {
            setPeriod(p)
            save('heat.period', p)
          }}
          options={PERIODS.map((p) => ({
            ...p,
            disabled:
              p.id === 'q'
                ? 'CoinGecko no da la variación de 90 días en esta consulta; llega con el historial de precios (fase 4).'
                : p.id === 'since' && universe !== 'portfolio'
                  ? 'Solo para "Mi cartera".'
                  : undefined,
          }))}
        />
        <Seg
          label="Mostrar"
          value={show}
          onChange={(v) => {
            setShow(v)
            save('heat.show', v)
          }}
          options={[
            { id: 'all', label: 'Todos' },
            { id: 'up', label: 'Suben' },
            { id: 'down', label: 'Bajan' },
            { id: 'trend', label: 'Tendencia positiva', disabled: universe !== 'portfolio' ? 'Solo para "Mi cartera": calcula la tendencia de cada activo con su historial.' : undefined },
          ]}
        />
        {universe === 'crypto' && (
          <>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Cantidad" className="!py-1 !text-xs">
              {[50, 100, 250].map((n) => (
                <option key={n} value={n}>
                  Top {n}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <input type="checkbox" checked={noStable} onChange={(e) => setNoStable(e.target.checked)} className="!p-0" />
              Sin stablecoins
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-300" title="Solo las que se compran en Binance contra USDT">
              <input type="checkbox" checked={onlyBinance} onChange={(e) => setOnlyBinance(e.target.checked)} className="!p-0" />
              Solo las de Binance
            </label>
          </>
        )}
        <button className="text-xs text-slate-400 underline decoration-dotted hover:text-slate-200" onClick={() => setMore((m) => !m)} aria-expanded={more}>
          {more ? 'Menos opciones' : 'Más opciones'}
        </button>
      </div>
      {more && (
        <div className="flex flex-wrap items-center gap-2">
          <Seg
            label="Tamaño"
            value={sizeBy}
            onChange={(s) => {
              setSizeBy(s)
              save('heat.size', s)
            }}
            options={(['cap', 'volume', 'exposure'] as const).map((s) => ({
              id: s,
              label: SIZE_LABEL[s],
              disabled: s === 'exposure' && universe !== 'portfolio' ? 'Solo para "Mi cartera".' : undefined,
            }))}
          />
          <Seg
            label="Escala de tamaños"
            value={scale}
            onChange={(v) => {
              setScale(v)
              save('heat.scale', v)
            }}
            options={(['compressed', 'proportional', 'equal'] as const).map((v) => ({ id: v, label: SCALE_LABEL[v] }))}
          />
        </div>
      )}

      {error && <ErrorBox>{error}</ErrorBox>}
      {loading ? (
        <Loading />
      ) : empty ? (
        <div className="rounded-lg border border-line bg-panel p-6 text-center text-sm text-slate-400">
          {show !== 'all'
            ? show === 'trend' && Object.values(trends).some((t) => t.status === 'loading')
              ? 'Calculando la tendencia de cada activo…'
              : `Ningún activo cumple el filtro "${{ up: 'Suben', down: 'Bajan', trend: 'Tendencia positiva' }[show]}"${show === 'trend' ? '' : ' en este período'}.`
            : universe === 'portfolio'
              ? 'No hay posiciones con cotización para dibujar. Cargá operaciones en Cartera.'
              : 'Sin datos.'}
        </div>
      ) : (
        <Treemap groups={groups} height={height} tooltip={tooltip} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-0.5 text-[10px] text-slate-300" aria-label="Escala de colores">
          {legend(period).map((l) => (
            <span key={l.label} className="min-w-12 px-1.5 py-1 text-center font-mono" style={{ background: l.color }}>
              {l.label}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          {universe === 'crypto' && held.size > 0 && (
            <span>
              <span className="text-amber-300">●</span> en tu cartera
            </span>
          )}
          <span>
            Tamaño: {SIZE_LABEL[sizeBy].toLowerCase()}
            {scale === 'compressed' ? ' (comprimido: respeta el orden, no la proporción)' : scale === 'equal' ? ' (todos iguales)' : ''}
          </span>
        </div>
      </div>
      {universe === 'portfolio' && period !== 'd1' && period !== 'since' && positions.some((p) => p.quantity > 0 && !p.coingeckoId) && (
        <p className="text-xs text-slate-400">Acciones y CEDEARs: por ahora solo hay variación del día y desde la compra (las demás llegan con el historial de precios).</p>
      )}
      {hidden.length > 0 && <p className="text-xs text-slate-400">Sin cotización, no se dibujan: {hidden.join(', ')}.</p>}
      {show === 'trend' && (
        <p className="text-xs text-slate-400">
          Tendencia positiva = puntaje "Cómo viene" de 6 a 10 en la ficha de cada activo. Describe cómo se movió el precio, no si conviene comprar. Los activos con menos de 200 ruedas de historia no tienen puntaje y no aparecen.
        </p>
      )}
      {meta && <SourceBadge meta={meta} receivedAt={universe === 'crypto' ? markets.receivedAt : quotes.receivedAt} stale={!!error} />}
      {universe === 'crypto' && markets.value?.data.some((c) => c.stable === null) && (
        <p className="text-xs text-amber-200">No se pudo cargar la lista de stablecoins: se muestran todas.</p>
      )}
    </>
  )
}
