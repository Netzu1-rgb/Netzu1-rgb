import { useNavigate, useParams, useSearchParams } from 'react-router'
import type { History, Profile } from '../../api/_lib/asset'
import { useLive } from '../lib/api'
import { changeClass, money, pct, qty, when } from '../lib/format'
import { hasHistory } from '../lib/links'
import { assetKey, ASSET_CLASSES, type AssetClass } from '../lib/portfolio'
import { useConvert } from '../lib/settings'
import { computeStats } from '../lib/stats'
import { usePositions } from '../lib/usePositions'
import LineChart from '../components/LineChart'
import { ErrorBox, Loading, Panel, SourceBadge, Stat, WarnBox } from '../components/ui'

const CLASS_LABEL: Record<string, string> = { ...ASSET_CLASSES, crypto: 'Cripto' }
const plain = (v: number | null) => (v === null ? '—' : pct(v, 1).replace('+', ''))

function Score({ title, score, low, high, children }: { title: string; score: number | null; low: string; high: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{title}</div>
      {score === null ? (
        <div className="mt-1 text-sm text-slate-400">Sin datos suficientes</div>
      ) : (
        <>
          <div className="mt-1 font-mono text-2xl text-slate-100">
            {score}
            <span className="text-sm text-slate-500"> / 10</span>
          </div>
          <div className="mt-2 flex gap-0.5" aria-hidden>
            {Array.from({ length: 10 }, (_, k) => (
              <span key={k} className={`h-1.5 flex-1 rounded-full ${k < score ? 'bg-sky-400' : 'bg-slate-700'}`} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>1 = {low}</span>
            <span>10 = {high}</span>
          </div>
        </>
      )}
      {children}
    </div>
  )
}

export default function Asset() {
  const key = decodeURIComponent(useParams().key ?? '')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { positions } = usePositions('all')
  const { currency, convert } = useConvert()
  const pos = positions.find((p) => p.quantity > 0 && assetKey(p) === key)
  const [cls, sym] = [key.split(':')[0], key.split(':').slice(1).join(':')]
  const name = pos?.name ?? params.get('n') ?? sym
  const supported = hasHistory(key)
  const hist = useLive<History>(supported ? `/api/asset/history?key=${encodeURIComponent(key)}` : null, 3600)
  const prof = useLive<Profile | null>(supported ? `/api/asset/profile?key=${encodeURIComponent(key)}&name=${encodeURIComponent(name)}` : null, 86400)
  const h = hist.value?.data
  const s = h ? computeStats(h.dates, h.close, h.periodsPerYear) : null
  const year = h ? { dates: h.dates.slice(-(h.periodsPerYear + 1)), close: h.close.slice(-(h.periodsPerYear + 1)) } : null
  const usd = (v: number | null) => money(convert(v), currency)

  return (
    <>
      <div>
        <button className="text-xs text-slate-400 hover:text-slate-200" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/cartera'))}>
          ← Volver
        </button>
        <h1 className="mt-1 text-lg font-semibold">
          {cls === 'crypto' ? name : sym} <span className="text-sm font-normal text-slate-400">· {CLASS_LABEL[cls as AssetClass] ?? cls}{cls !== 'crypto' && name !== sym ? ` · ${name}` : ''}</span>
        </h1>
      </div>

      {pos && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Tenés" value={qty(pos.quantity)} sub={pos.brokers.join(', ')} />
          <Stat label="Valor" value={usd(pos.valueUsd)} />
          <Stat label="Costo" value={usd(pos.costUsd)} sub={`promedio ${usd(pos.avgCostUsd)}`} />
          <Stat label="Resultado" value={usd(pos.unrealizedUsd)} valueClass={changeClass(pos.unrealizedUsd)} sub={<span className={changeClass(pos.unrealizedPct)}>{pct(pos.unrealizedPct)}</span>} />
        </div>
      )}

      {!supported && <WarnBox>Para este tipo de activo todavía no hay historial diario de precios, así que no se puede calcular volatilidad ni tendencia.</WarnBox>}

      {supported && (
        <Panel title="Último año, en dólares" right={hist.value ? <SourceBadge meta={hist.value.meta} receivedAt={hist.receivedAt} stale={!!hist.error} /> : undefined}>
          {hist.error && !hist.value && <ErrorBox>Historial: {hist.error}</ErrorBox>}
          {!hist.value && !hist.error && <Loading />}
          {year && year.close.length >= 2 && <LineChart dates={year.dates} values={year.close} format={(v) => money(v, 'USD')} label={`Precio de ${sym} en el último año`} />}
          {hist.value?.meta.note && <p className="mt-2 text-[11px] text-slate-500">{hist.value.meta.note}</p>}
        </Panel>
      )}

      {s && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Score title="Cómo viene (tendencia)" score={s.trend?.score ?? null} low="viene muy mal" high="viene muy bien">
              {s.trend ? (
                <ul className="mt-3 space-y-1 text-xs">
                  {s.trend.checks.map((c) => (
                    <li key={c.label} className="flex gap-2">
                      <span className={c.ok ? 'text-up' : 'text-down'}>{c.ok ? '✓' : '✗'}</span>
                      <span className="text-slate-300">{c.label}</span>
                      <span className="ml-auto text-slate-500">{c.ok ? `+${c.points}` : '0'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-400">Hacen falta al menos 200 ruedas de historia; tiene {s.points}.</p>
              )}
              <p className="mt-2 text-[11px] text-slate-500">Mide cómo se movió el precio, no si conviene comprar. Una tendencia buena se puede dar vuelta y una mala no es una oferta.</p>
            </Score>
            <Score title="Riesgo (volatilidad)" score={s.risk} low="muy estable" high="extremadamente volátil">
              <div className="mt-3 text-sm">
                Volatilidad anual: <b className="font-mono">{plain(s.volPct)}</b>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Cuánto se mueve el precio, en un año, hacia arriba o abajo. Referencia: un índice amplio de EE.UU. suele andar entre 15 % y 20 %; acciones de tecnología, 40 % a 60 %; bitcoin, 50 % o más.
              </p>
            </Score>
          </div>

          <Panel title="Rendimiento y caídas (en dólares)">
            <div className="overflow-x-auto">
              <table className="data">
                <thead>
                  <tr>
                    <th>1 mes</th>
                    <th>3 meses</th>
                    <th>6 meses</th>
                    <th>1 año</th>
                    <th>Peor caída del año</th>
                    <th>Distancia al máximo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {[s.returns.m1, s.returns.m3, s.returns.m6, s.returns.y1].map((v, k) => (
                      <td key={k} className={changeClass(v)}>
                        {pct(v, 1)}
                      </td>
                    ))}
                    <td className="text-down">{pct(s.maxDrawdownPct, 1)}</td>
                    <td className={changeClass(s.fromHighPct)}>{pct(s.fromHighPct, 1)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Último cierre: {money(s.last, 'USD')} el {when(s.lastDate)}. "Peor caída": lo máximo que bajó desde un pico, dentro del último año.
            </p>
          </Panel>

          <Panel title="¿Y a futuro?">
            <p className="text-sm text-slate-300">Nadie sabe qué precio va a tener. Lo que sí se puede medir es cuánto suele moverse:</p>
            {s.typicalYear ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                <li>
                  Con su volatilidad ({plain(s.volPct)}), un año "normal" termina entre <b className="text-down">{pct(s.typicalYear.down, 0)}</b> y <b className="text-up">{pct(s.typicalYear.up, 0)}</b>.
                  {pos?.valueUsd ? ` Sobre tus ${usd(pos.valueUsd)}, eso es entre ${usd(pos.valueUsd * (1 + s.typicalYear.down / 100))} y ${usd(pos.valueUsd * (1 + s.typicalYear.up / 100))}.` : ''}
                </li>
                <li>Si el pasado se repite, 1 de cada 3 años queda afuera de ese rango, para arriba o para abajo.</li>
                <li>En el último año llegó a caer {plain(s.maxDrawdownPct === null ? null : -s.maxDrawdownPct)} desde un pico. Puede volver a pasar.</li>
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-400">Tiene muy poca historia ({s.points} ruedas) para medir cuánto se mueve. Eso ya es un riesgo en sí: no hay forma de saber cómo reacciona a una mala noticia.</p>
            )}
            <p className="mt-3 text-[11px] text-slate-500">
              Esta ficha mira solo el precio. No mira ganancias, deuda, valuación ni noticias, que son lo que mueve el precio a largo plazo. Es un rango estadístico, no un pronóstico.
            </p>
          </Panel>
        </>
      )}

      {supported && (
        <Panel title="De qué se trata" right={prof.value?.data ? <span className="text-[11px] text-slate-400">Fuente: {prof.value.meta.source}</span> : undefined}>
          {prof.error && !prof.value && <ErrorBox>Descripción: {prof.error}</ErrorBox>}
          {!prof.value && !prof.error && <Loading />}
          {prof.value && !prof.value.data && <p className="text-sm text-slate-400">No se encontró una descripción confiable para este ticker. Mejor nada que la empresa equivocada.</p>}
          {prof.value?.data && (
            <>
              {prof.value.data.matchedBy === 'name' && (
                <WarnBox>Encontrada buscando el nombre, no el ticker: puede no ser exactamente este activo. Verificalo en el enlace.</WarnBox>
              )}
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">{prof.value.data.text}</p>
              <p className="mt-2 text-[11px] text-slate-500">
                <a className="underline decoration-dotted" href={prof.value.data.url} target="_blank" rel="noreferrer noopener">
                  {prof.value.data.title}
                </a>{' '}
                · texto de {prof.value.data.matchedBy === 'coingecko' ? 'CoinGecko' : 'Wikipedia'}, puede estar desactualizado.
              </p>
            </>
          )}
        </Panel>
      )}
    </>
  )
}
