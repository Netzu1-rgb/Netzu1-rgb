import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { assetHref } from '../lib/links'
import type { Coin, CryptoGlobal } from '../../api/_lib/sources'
import { useLive } from '../lib/api'
import { changeClass, compact, money, pct } from '../lib/format'
import { useConvert } from '../lib/settings'
import { ErrorBox, Loading, Panel, SourceBadge, Stat } from '../components/ui'

type SortKey = 'rank' | 'h1' | 'd1' | 'd7' | 'd30' | 'y1' | 'volume'

export default function Crypto() {
  const markets = useLive<Coin[]>('/api/crypto/markets', 90)
  const global = useLive<CryptoGlobal>('/api/crypto/global', 300)
  const { currency, convert } = useConvert()
  const [query, setQuery] = useState('')
  const [onlyBinance, setOnlyBinance] = useState(true)
  const binanceKnown = (markets.value?.data ?? []).some((c) => c.onBinance !== null)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'rank', desc: false })

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (markets.value?.data ?? []).filter((c) => (!onlyBinance || c.onBinance !== false) && (!q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q)))
    const val = (c: Coin): number | null =>
      sort.key === 'rank' ? c.rank : sort.key === 'volume' ? c.volume24hUsd : c.change[sort.key]
    return [...list].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      if (x === null) return 1
      if (y === null) return -1
      return sort.desc ? y - x : x - y
    })
  }, [markets.value, query, sort, onlyBinance])

  const th = (key: SortKey, label: string) => (
    <th>
      <button onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'rank' }))} className="uppercase">
        {label}
        {sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}
      </button>
    </th>
  )

  const g = global.value?.data
  return (
    <>
      <h1 className="text-lg font-semibold">Cripto</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Capitalización total" value={compact(convert(g?.totalMarketCapUsd ?? null), currency)} sub={g && <span className={changeClass(g.marketCapChange24hPct)}>{pct(g.marketCapChange24hPct)} 24 h</span>} />
        <Stat label="Volumen 24 h" value={compact(convert(g?.totalVolumeUsd ?? null), currency)} />
        <Stat label="Dominancia BTC" value={g ? pct(g.btcDominancePct).replace('+', '') : '—'} />
        <Stat label="Dominancia ETH" value={g?.ethDominancePct != null ? pct(g.ethDominancePct).replace('+', '') : '—'} />
      </div>
      {global.value && <SourceBadge meta={global.value.meta} receivedAt={global.receivedAt} stale={!!global.error} />}
      {global.error && !global.value && <ErrorBox>{global.error}</ErrorBox>}

      <Panel
        title="Mercado (top 250 por capitalización)"
        right={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-300" title="Muestra solo las que se pueden comprar en Binance contra USDT">
              <input type="checkbox" checked={onlyBinance} onChange={(e) => setOnlyBinance(e.target.checked)} className="!p-0" disabled={!binanceKnown} />
              Solo las de Binance
            </label>
            <input placeholder="Buscar BTC, Solana…" value={query} onChange={(e) => setQuery(e.target.value)} className="w-48" />
          </div>
        }
      >
        {markets.value && <div className="mb-3"><SourceBadge meta={markets.value.meta} receivedAt={markets.receivedAt} stale={!!markets.error} /></div>}
        {markets.error && !markets.value && <ErrorBox>{markets.error}</ErrorBox>}
        {markets.value && !binanceKnown && <p className="mb-2 text-xs text-amber-200">No se pudo cargar la lista de Binance: se muestran todas.</p>}
        {markets.value && binanceKnown && onlyBinance && <p className="mb-2 text-xs text-slate-400">{rows.length} de las 250 más grandes se compran en Binance (par contra USDT). Las otras cotizan en otros exchanges o son fondos tokenizados.</p>}
        {!markets.value && !markets.error && <Loading />}
        {markets.value && (
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  {th('rank', '# Activo')}
                  <th>Precio</th>
                  {th('h1', '1 h')}
                  {th('d1', '24 h')}
                  {th('d7', '7 d')}
                  {th('d30', '30 d')}
                  {th('y1', '1 año')}
                  <th>Capitalización</th>
                  {th('volume', 'Volumen 24 h')}
                  <th>Desde máx.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="w-7 text-right text-xs text-slate-500">{c.rank ?? ''}</span>
                        {c.image ? <img src={c.image} alt="" className="h-5 w-5 rounded-full" loading="lazy" /> : <span className="h-5 w-5" />}
                        <Link to={assetHref(`crypto:${c.id}`, c.name)} className="flex items-center gap-2 hover:underline">
                          <span className="font-medium text-sky-300">{c.symbol}</span>
                          <span className="max-w-40 truncate text-slate-400">{c.name}</span>
                        </Link>
                        {c.binancePair && <span className="rounded bg-amber-400/10 px-1 text-[10px] text-amber-300">{c.binancePair}</span>}
                      </div>
                    </td>
                    <td className="font-mono">{money(convert(c.priceUsd), currency)}</td>
                    {(['h1', 'd1', 'd7', 'd30', 'y1'] as const).map((k) => (
                      <td key={k} className={changeClass(c.change[k])}>
                        {pct(c.change[k])}
                      </td>
                    ))}
                    <td>{compact(convert(c.marketCapUsd), currency)}</td>
                    <td>{compact(convert(c.volume24hUsd), currency)}</td>
                    <td className={changeClass(c.athChangePct)}>{pct(c.athChangePct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="py-4 text-center text-sm text-slate-400">Sin resultados.</p>}
          </div>
        )}
      </Panel>
    </>
  )
}
