import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { assetHref } from '../lib/links'
import { TREND_LABEL, trendBucket, type TrendBucket } from '../lib/stats'
import { useTrends } from '../lib/useTrends'
import type { Coin } from '../../api/_lib/sources'
import { IS_SNAPSHOT, useLive } from '../lib/api'
import { changeClass, money, pct, qty, rate, when } from '../lib/format'
import { ASSET_CLASSES, assetKey } from '../lib/portfolio'
import { useConvert } from '../lib/settings'
import { exportFileName, parseStore } from '../lib/storage'
import { usePortfolio } from '../lib/store'
import { usePositions } from '../lib/usePositions'
import TxForm from '../components/TxForm'
import { useDialog } from '../components/Dialog'
import { ErrorBox, Panel, SourceBadge, Stat, WarnBox } from '../components/ui'

export default function Portfolio() {
  const { store, warning, removeTx, addPortfolio, replace, markExported } = usePortfolio()
  const [scope, setScope] = useState<string>('all')
  const [adding, setAdding] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const dialog = useDialog()
  const markets = useLive<Coin[]>(adding ? '/api/crypto/markets' : null, 600)
  const { positions, issues, totals: t, quotes, stocks, funds, mep, txs } = usePositions(scope)
  const { currency, convert } = useConvert()
  const [filter, setFilter] = useState<'all' | TrendBucket | 'gain' | 'loss'>('all')
  const allOpen = positions.filter((p) => p.quantity > 0).sort((a, b) => (b.valueUsd ?? b.costUsd) - (a.valueUsd ?? a.costUsd))
  const trends = useTrends(allOpen.map(assetKey))
  const open = allOpen.filter((p) => {
    if (filter === 'all') return true
    if (filter === 'gain') return (p.unrealizedUsd ?? 0) > 0
    if (filter === 'loss') return (p.unrealizedUsd ?? 0) < 0
    const s = trends[assetKey(p)]?.score
    return s != null && trendBucket(s) === filter
  })
  const trendCell = (key: string) => {
    const t = trends[key]
    if (!t || t.status === 'loading') return <span className="text-slate-500">…</span>
    if (t.score === null) return <span className="text-slate-500" title={t.status === 'short' ? 'Menos de 200 ruedas de historia' : t.status === 'none' ? 'Sin historial para este tipo de activo' : 'No se pudo calcular'}>—</span>
    const b = trendBucket(t.score)
    return <span className={b === 'pos' ? 'text-up' : b === 'neg' ? 'text-down' : 'text-slate-300'}>{t.score}/10 · {TREND_LABEL[b]}</span>
  }
  const closed = positions.filter((p) => p.quantity === 0)
  const pctUnreal = t.pricedCostUsd > 0 ? (t.unrealizedUsd / t.pricedCostUsd) * 100 : null
  const portfolioName = (id: string) => store.portfolios.find((p) => p.id === id)?.name ?? id
  const issueIds = new Set(issues.map((i) => i.txId))

  function exportFile() {
    const blob = new Blob([JSON.stringify({ ...store, lastExportAt: new Date().toISOString() }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = exportFileName()
    a.click()
    URL.revokeObjectURL(a.href)
    markExported()
  }

  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportError(null)
    if (file.size > 5_000_000) return setImportError('El archivo es demasiado grande.')
    const parsed = parseStore(await file.text())
    if (!parsed.ok) return setImportError(`No se importó: ${parsed.error}.`)
    const msg = `Esto reemplaza lo que hay en este navegador (${store.transactions.length} operaciones) por el archivo (${parsed.store.transactions.length} operaciones). ¿Seguir?`
    if (store.transactions.length === 0 || (await dialog.confirm(msg))) replace(parsed.store)
  }

  async function newPortfolio() {
    const name = (await dialog.prompt('Nombre de la nueva cartera'))?.trim()
    if (name) setScope(addPortfolio(name.slice(0, 60)))
  }

  const daysSinceExport = store.lastExportAt ? Math.floor((Date.now() - Date.parse(store.lastExportAt)) / 86_400_000) : null

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-semibold">Cartera</h1>
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Cartera">
          <option value="all">Todas las carteras</option>
          {store.portfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn" onClick={newPortfolio}>
          + Cartera
        </button>
        <button className="btn btn-primary" onClick={() => setAdding((a) => !a)}>
          + Operación
        </button>
      </div>

      {warning && <ErrorBox>{warning}</ErrorBox>}
      <WarnBox>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="mr-auto">
            Tu cartera se guarda solo en este navegador.{' '}
            {store.lastExportAt ? `Última copia: ${when(store.lastExportAt)}${daysSinceExport !== null && daysSinceExport > 7 ? ` (hace ${daysSinceExport} días)` : ''}.` : 'Todavía no hiciste ninguna copia.'}
          </span>
          <button className="btn" onClick={exportFile} disabled={store.transactions.length === 0 || IS_SNAPSHOT} title={IS_SNAPSHOT ? 'En la vista previa no se pueden bajar archivos; en la app publicada sí.' : undefined}>
            Exportar archivo
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            Importar archivo
          </button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={importFile} />
        </div>
      </WarnBox>
      {importError && <ErrorBox>{importError}</ErrorBox>}

      {adding && (
        <Panel title="Nueva operación">
          {markets.error && <ErrorBox>No se pudo cargar la lista de cripto: {markets.error}</ErrorBox>}
          <TxForm coins={markets.value?.data ?? []} portfolioId={scope} onDone={() => setAdding(false)} />
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Valor actual (con cotización)" value={money(convert(t.valueUsd), currency)} sub={t.unpriced > 0 ? `${t.unpriced} activo(s) sin cotización no suman` : undefined} />
        <Stat label="Invertido (costo FIFO)" value={money(convert(t.investedUsd), currency)} />
        <Stat label="No realizado" value={money(convert(t.unrealizedUsd), currency)} valueClass={changeClass(t.unrealizedUsd)} sub={<span className={changeClass(pctUnreal)}>{pct(pctUnreal)} sobre lo cotizado</span>} />
        <Stat label="Realizado" value={money(convert(t.realizedUsd), currency)} valueClass={changeClass(t.realizedUsd)} />
      </div>

      {issues.length > 0 && (
        <ErrorBox>
          <ul className="list-disc pl-5">
            {issues.map((i) => (
              <li key={i.txId}>{i.message}</li>
            ))}
          </ul>
        </ErrorBox>
      )}

      <Panel
        title="Posiciones"
        right={
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filtrar posiciones" className="!py-1 !text-xs">
            <option value="all">Todas</option>
            <option value="pos">Tendencia positiva (6–10)</option>
            <option value="neu">Tendencia neutra (4–5)</option>
            <option value="neg">Tendencia negativa (1–3)</option>
            <option value="gain">En ganancia</option>
            <option value="loss">En pérdida</option>
          </select>
        }
      >
        {quotes.value && <div className="mb-2"><SourceBadge meta={quotes.value.meta} receivedAt={quotes.receivedAt} stale={!!quotes.error} /></div>}
        {quotes.error && !quotes.value && <ErrorBox>Precios cripto: {quotes.error}</ErrorBox>}
        {stocks.error && !stocks.value && <ErrorBox>Precios de acciones y CEDEARs: {stocks.error}</ErrorBox>}
        {funds.error && !funds.value && <ErrorBox>Valor de los FCI: {funds.error}</ErrorBox>}
        {(stocks.value || funds.value) && (
          <div className="mb-3 space-y-1">
            {stocks.value && <SourceBadge meta={stocks.value.meta} receivedAt={stocks.receivedAt} stale={!!stocks.error} />}
            {funds.value && <SourceBadge meta={funds.value.meta} receivedAt={funds.receivedAt} stale={!!funds.error} />}
            <p className="text-[11px] text-slate-500">
              CEDEARs, acciones argentinas y FCI cotizan en pesos: se pasan a dólares con el MEP de hoy{mep ? ` ($ ${rate(mep.sell)})` : ' (cargando…)'}.
            </p>
          </div>
        )}
        {open.length === 0 ? (
          <p className="text-sm text-slate-400">{allOpen.length === 0 ? 'Sin posiciones abiertas.' : Object.values(trends).some((t) => t.status === 'loading') && filter !== 'gain' && filter !== 'loss' ? 'Calculando la tendencia…' : 'Ninguna posición cumple el filtro.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th>Activo</th>
                  <th>Cantidad</th>
                  <th>Costo prom.</th>
                  <th>Precio</th>
                  <th>Valor</th>
                  <th>No realizado</th>
                  <th>%</th>
                  <th>Peso</th>
                  <th>Tendencia</th>
                  <th>Broker</th>
                </tr>
              </thead>
              <tbody>
                {open.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <Link to={assetHref(assetKey(p), p.name)} className="font-medium text-sky-300 hover:underline">
                        {p.symbol} ›
                      </Link>
                      <div className="text-[11px] text-slate-500">
                        {ASSET_CLASSES[p.assetClass]} · {p.name}
                      </div>
                    </td>
                    <td>{qty(p.quantity)}</td>
                    <td>{money(convert(p.avgCostUsd), currency)}</td>
                    <td>{p.priceUsd !== null ? money(convert(p.priceUsd), currency) : <span className="text-slate-500" title="Sin precio en las fuentes actuales: revisá el ticker y el tipo de activo (CEDEAR, acción argentina, acción EE.UU.). Para un FCI, elegí el fondo de la lista de CAFCI al cargarlo.">sin cotización</span>}</td>
                    <td>{money(convert(p.valueUsd), currency)}</td>
                    <td className={changeClass(p.unrealizedUsd)}>{money(convert(p.unrealizedUsd), currency)}</td>
                    <td className={changeClass(p.unrealizedPct)}>{pct(p.unrealizedPct)}</td>
                    <td>{p.valueUsd !== null && t.valueUsd > 0 ? pct((p.valueUsd / t.valueUsd) * 100, 1).replace('+', '') : '—'}</td>
                    <td>{trendCell(assetKey(p))}</td>
                    <td className="text-slate-400">{p.brokers.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-500">
              Tendencia = puntaje "Cómo viene" de la ficha (tocá el activo): cómo se movió el precio, no si conviene comprar. Peso = sobre el valor con cotización. Costos y resultados en dólares: las operaciones en pesos se convierten con el tipo de cambio de su fecha.
            </p>
          </div>
        )}
        {closed.length > 0 && (
          <p className="mt-3 text-xs text-slate-400">
            Cerradas: {closed.map((p) => `${p.symbol} (${money(convert(p.realizedUsd), currency)})`).join(' · ')}
          </p>
        )}
      </Panel>

      <Panel title={`Operaciones (${txs.length})`}>
        {txs.length === 0 ? (
          <p className="text-sm text-slate-400">Todavía no hay operaciones.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Operación</th>
                  <th>Activo</th>
                  <th>Cantidad</th>
                  <th>Precio</th>
                  <th>Comisión</th>
                  <th>T. de cambio</th>
                  <th>Broker</th>
                  <th>Cartera</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...txs]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((x) => (
                    <tr key={x.id} className={issueIds.has(x.id) ? 'bg-red-500/10' : ''}>
                      <td>{when(x.date)}</td>
                      <td className={x.side === 'buy' ? 'text-up' : 'text-down'}>{x.side === 'buy' ? 'Compra' : 'Venta'}</td>
                      <td>
                        {x.symbol} <span className="text-[11px] text-slate-500">{ASSET_CLASSES[x.assetClass]}</span>
                      </td>
                      <td>{qty(x.quantity)}</td>
                      <td>{money(x.price, x.currency)}</td>
                      <td>{money(x.fee, x.currency)}</td>
                      <td>{x.fxRate ? `$ ${rate(x.fxRate)}` : '—'}</td>
                      <td className="text-slate-400">{x.broker || '—'}</td>
                      <td className="text-slate-400">{portfolioName(x.portfolioId)}</td>
                      <td>
                        <button
                          className="text-xs text-slate-400 hover:text-red-300"
                          onClick={async () => (await dialog.confirm(`¿Borrar la ${x.side === 'buy' ? 'compra' : 'venta'} de ${qty(x.quantity)} ${x.symbol} del ${when(x.date)}?`)) && removeTx(x.id)}
                        >
                          Borrar
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
