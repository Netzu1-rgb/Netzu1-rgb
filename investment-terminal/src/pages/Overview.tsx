import { Link } from 'react-router'
import type { CryptoGlobal } from '../../api/_lib/sources'
import { useLive } from '../lib/api'
import { changeClass, compact, money, pct, rate, when } from '../lib/format'
import { useConvert, useSettings } from '../lib/settings'
import { usePositions } from '../lib/usePositions'
import { Panel, SourceBadge, Stat, WarnBox } from '../components/ui'

export default function Overview() {
  const { totals: t, positions, issues } = usePositions('all')
  const { currency, convert } = useConvert()
  const { fx } = useSettings()
  const global = useLive<CryptoGlobal>('/api/crypto/global', 300)
  const open = positions.filter((p) => p.quantity > 0)
  const g = global.value?.data
  const pctUnreal = t.pricedCostUsd > 0 ? (t.unrealizedUsd / t.pricedCostUsd) * 100 : null

  return (
    <>
      <h1 className="text-lg font-semibold">Resumen</h1>
      {open.length === 0 ? (
        <Panel title="Tu cartera">
          <p className="text-sm text-slate-300">
            Todavía no cargaste operaciones.{' '}
            <Link to="/cartera" className="text-sky-300 underline">
              Cargar la primera
            </Link>
          </p>
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Valor actual (con cotización)" value={money(convert(t.valueUsd), currency)} sub={t.unpriced > 0 ? `${t.unpriced} activo(s) sin cotización, no incluidos` : undefined} />
            <Stat label="Invertido (costo)" value={money(convert(t.investedUsd), currency)} />
            <Stat label="Resultado no realizado" value={money(convert(t.unrealizedUsd), currency)} valueClass={changeClass(t.unrealizedUsd)} sub={<span className={changeClass(pctUnreal)}>{pct(pctUnreal)}</span>} />
            <Stat label="Resultado realizado" value={money(convert(t.realizedUsd), currency)} valueClass={changeClass(t.realizedUsd)} />
          </div>
          {issues.length > 0 && <WarnBox>Hay {issues.length} operación(es) con problemas. Revisalas en Cartera.</WarnBox>}
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dólar" right={<Link to="/dolar" className="text-xs text-sky-300">ver todo</Link>}>
          {fx.value ? (
            <div className="space-y-1.5 font-mono text-sm tabular-nums">
              {fx.value.data.rates
                .filter((r) => ['mep', 'ccl', 'oficial', 'blue'].includes(r.kind))
                .map((r) => (
                  <div key={r.kind} className="flex justify-between">
                    <span className="font-sans text-slate-300">{r.name}</span>
                    <span>
                      $ {rate(r.sell)} <span className="text-[11px] text-slate-500">{when(r.updatedAt)}</span>
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">{fx.error ?? 'Cargando…'}</p>
          )}
        </Panel>
        <Panel title="Mercado cripto" right={<Link to="/cripto" className="text-xs text-sky-300">ver todo</Link>}>
          {g ? (
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-300">Capitalización total</span>
                <span className="font-mono">
                  {compact(convert(g.totalMarketCapUsd), currency)} <span className={changeClass(g.marketCapChange24hPct)}>{pct(g.marketCapChange24hPct)}</span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-300">Dominancia BTC</span>
                <span className="font-mono">{pct(g.btcDominancePct).replace('+', '')}</span>
              </div>
              <SourceBadge meta={global.value!.meta} receivedAt={global.receivedAt} stale={!!global.error} />
            </div>
          ) : (
            <p className="text-sm text-slate-400">{global.error ?? 'Cargando…'}</p>
          )}
        </Panel>
      </div>
    </>
  )
}
