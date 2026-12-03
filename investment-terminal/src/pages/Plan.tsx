import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { assetHref } from '../lib/links'
import { money, pct, qty, rate } from '../lib/format'
import { assetKey, ASSET_CLASSES } from '../lib/portfolio'
import { emptyPlan, planReport, type Plan as PlanT } from '../lib/plan'
import { useConvert } from '../lib/settings'
import { usePortfolio } from '../lib/store'
import { usePositions } from '../lib/usePositions'
import { parseNumber } from '../components/TxForm'
import { useDialog } from '../components/Dialog'
import { ErrorBox, Panel, SourceBadge, WarnBox } from '../components/ui'

const weightText = (v: number | null) => (v === null ? '—' : pct(v, 1).replace('+', ''))

export default function Plan() {
  const { store, setPlan } = usePortfolio()
  const plan: PlanT = store.plan ?? emptyPlan()
  const { positions, mep, stocks, funds, quotes } = usePositions('all')
  const { currency, convert } = useConvert()
  const dialog = useDialog()
  const ars = (usd: number | null) => (usd === null || !mep ? '—' : money(usd * mep.sell, 'ARS'))

  const [amountText, setAmountText] = useState(plan.monthlyArs ? qty(plan.monthlyArs) : '')
  useEffect(() => setAmountText(plan.monthlyArs ? qty(plan.monthlyArs) : ''), [plan.monthlyArs])
  const amount = parseNumber(amountText)
  const amountOk = Number.isFinite(amount) && amount > 0
  const contributionUsd = plan.monthlyArs && mep ? plan.monthlyArs / mep.sell : null

  const open = positions.filter((p) => p.quantity > 0).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
  const holdings = open.map((p) => ({ key: assetKey(p), symbol: p.symbol, valueUsd: p.valueUsd }))
  const report = planReport(holdings, plan, contributionUsd)
  const loading = (stocks.loading && !stocks.value) || (funds.loading && !funds.value) || (quotes.loading && !quotes.value)

  const update = (p: Partial<PlanT>) => setPlan({ ...plan, ...p })

  function saveAmount() {
    if (!amountText.trim()) return update({ monthlyArs: undefined })
    if (amountOk) update({ monthlyArs: Math.round(amount * 100) / 100 })
  }

  async function addTheme() {
    const name = (await dialog.prompt('Nombre del tema (por ejemplo: IA y chips)'))?.trim().slice(0, 40)
    if (!name) return
    if (plan.themes.some((t) => t.name.toLowerCase() === name.toLowerCase())) return
    update({ themes: [...plan.themes, { id: crypto.randomUUID().slice(0, 8), name, capPct: 30 }] })
  }

  async function removeTheme(id: string, name: string) {
    if (!(await dialog.confirm(`¿Borrar el tema "${name}"? Sus activos quedan sin tema.`))) return
    const assign = Object.fromEntries(Object.entries(plan.assign).filter(([, t]) => t !== id))
    update({ themes: plan.themes.filter((t) => t.id !== id), assign })
  }

  function setCap(id: string, text: string) {
    const v = parseNumber(text)
    if (!Number.isFinite(v) || v < 1 || v > 100) return
    update({ themes: plan.themes.map((t) => (t.id === id ? { ...t, capPct: Math.round(v * 10) / 10 } : t)) })
  }

  function assign(key: string, themeId: string) {
    const next = { ...plan.assign }
    if (themeId) next[key] = themeId
    else delete next[key]
    update({ assign: next })
  }

  return (
    <>
      <h1 className="text-lg font-semibold">Plan de aportes</h1>
      <WarnBox>
        Vos elegís los temas y el peso máximo de cada uno. La app solo hace la cuenta con los valores de hoy: cuánto de tu aporte puede ir a cada tema sin pasarse del tope. No
        elige qué comprar ni predice precios.
      </WarnBox>

      <Panel title="Aporte mensual">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Pesos por mes
            <input
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              onBlur={saveAmount}
              onKeyDown={(e) => e.key === 'Enter' && saveAmount()}
              placeholder="350.000"
              aria-label="Aporte mensual en pesos"
              className="w-44"
            />
          </label>
          <div className="pb-2 text-sm">
            {amountText.trim() && !amountOk ? (
              <span className="text-red-300">número inválido</span>
            ) : contributionUsd !== null ? (
              <span>
                ≈ <b className="font-mono">{money(contributionUsd, 'USD')}</b> <span className="text-slate-400">con el MEP de hoy ($ {rate(mep!.sell)})</span>
              </span>
            ) : plan.monthlyArs ? (
              <span className="text-slate-400">esperando el dólar MEP…</span>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Se pasa a dólares con el MEP de hoy, el mismo que usa la cartera para valuar. Si el peso se devalúa, el mismo monto en pesos compra menos dólares.
        </p>
      </Panel>

      <Panel
        title="Temas y topes"
        right={
          <button className="btn" onClick={addTheme}>
            + Tema
          </button>
        }
      >
        {plan.themes.length === 0 ? (
          <p className="text-sm text-slate-400">Creá un tema (por ejemplo "IA y chips"), poné su tope y asignale activos abajo.</p>
        ) : (
          <ul className="space-y-2">
            {plan.themes.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="min-w-32 font-medium">{t.name}</span>
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  Tope
                  <input
                    key={t.capPct}
                    defaultValue={String(t.capPct).replace('.', ',')}
                    inputMode="decimal"
                    aria-label={`Tope de ${t.name} en %`}
                    className="w-16"
                    onBlur={(e) => setCap(t.id, e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && setCap(t.id, e.currentTarget.value)}
                  />
                  % de la cartera
                </label>
                <button className="text-xs text-slate-400 hover:text-red-300" onClick={() => removeTheme(t.id, t.name)}>
                  Borrar
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {plan.themes.length > 0 && (
        <Panel title="Este mes" right={stocks.value ? <SourceBadge meta={stocks.value.meta} receivedAt={stocks.receivedAt} stale={!!stocks.error} /> : undefined}>
          {loading && <p className="mb-2 text-sm text-slate-400">Cargando precios…</p>}
          {report.unpriced.length > 0 && !loading && (
            <ErrorBox>Sin cotización, no entran en la cuenta: {report.unpriced.join(', ')}. Los pesos de abajo pueden estar corridos.</ErrorBox>
          )}
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th>Tema</th>
                  <th>Valor hoy</th>
                  <th>Peso</th>
                  <th>Tope</th>
                  <th>Puede recibir este mes</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.theme.id}>
                    <td>
                      <div className="font-medium">{r.theme.name}</div>
                      <div className="text-[11px] text-slate-500">{r.symbols.join(', ') || 'sin activos asignados'}</div>
                    </td>
                    <td>{money(convert(r.valueUsd), currency)}</td>
                    <td className={r.overUsd > 0 ? 'text-down' : ''}>{weightText(r.weightPct)}</td>
                    <td>{weightText(r.theme.capPct)}</td>
                    <td>
                      {r.roomUsd === null ? (
                        <span className="text-slate-500">cargá el aporte</span>
                      ) : (
                        <>
                          <div className="font-mono">{money(r.roomUsd, 'USD')}</div>
                          <div className="text-[11px] text-slate-500">{ars(r.roomUsd)}</div>
                        </>
                      )}
                    </td>
                    <td className="min-w-64 !whitespace-normal text-xs">
                      {r.overUsd > 0 ? (
                        <span className="text-down">
                          {money(convert(r.overUsd), currency)} arriba del tope.
                          {r.monthsToCap !== null && ` Con todo el aporte fuera del tema vuelve al tope en ${r.monthsToCap} ${r.monthsToCap === 1 ? 'mes' : 'meses'}.`}
                        </span>
                      ) : (
                        <span className="text-up">Dentro del tope</span>
                      )}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <div className="font-medium">Sin tema</div>
                    <div className="text-[11px] text-slate-500">{report.free.symbols.join(', ') || '—'}</div>
                  </td>
                  <td>{money(convert(report.free.valueUsd), currency)}</td>
                  <td>{weightText(report.free.weightPct)}</td>
                  <td>sin tope</td>
                  <td>{contributionUsd !== null ? <span className="text-slate-400">el resto</span> : '—'}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[11px] text-slate-500">
            <li>"Puede recibir" es el máximo, no una sugerencia: si le ponés eso, el tema termina el mes justo en su tope. Cada tope se calcula por separado.</li>
            <li>Supone que los precios no cambian. Si los activos de un tema suben, su peso sube solo y el tope se pasa sin que compres nada.</li>
            <li>Agrupar en temas es decisión tuya: dos temas distintos pueden caer juntos (por ejemplo, un ETF amplio también tiene acciones de tecnología).</li>
          </ul>
        </Panel>
      )}

      {plan.themes.length > 0 && (
        <Panel title="Qué activo es de qué tema">
          {open.length === 0 ? (
            <p className="text-sm text-slate-400">No hay posiciones abiertas en la cartera.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="data">
                <thead>
                  <tr>
                    <th>Activo</th>
                    <th>Valor</th>
                    <th>Tema</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((p) => {
                    const k = assetKey(p)
                    return (
                      <tr key={k}>
                        <td>
                          <Link to={assetHref(k, p.name)} className="font-medium text-sky-300 hover:underline">
                            {p.symbol} ›
                          </Link>
                          <div className="text-[11px] text-slate-500">
                            {ASSET_CLASSES[p.assetClass]} · {p.name}
                          </div>
                        </td>
                        <td>{money(convert(p.valueUsd), currency)}</td>
                        <td>
                          <select value={plan.themes.some((t) => t.id === plan.assign[k]) ? plan.assign[k] : ''} onChange={(e) => assign(k, e.target.value)} aria-label={`Tema de ${p.symbol}`}>
                            <option value="">Sin tema</option>
                            {plan.themes.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[11px] text-slate-500">El plan se guarda con la cartera y viaja en el archivo exportado.</p>
        </Panel>
      )}
    </>
  )
}
