import { rate, when } from '../lib/format'
import { FX_CHOICES, useSettings } from '../lib/settings'
import { ErrorBox, Loading, Panel, SourceBadge, WarnBox } from '../components/ui'

export default function Dollar() {
  const { fx, fxKind, setFxKind } = useSettings()
  const board = fx.value?.data
  return (
    <>
      <h1 className="text-lg font-semibold">Dólar</h1>
      {fx.error && !fx.value && <ErrorBox>{fx.error}</ErrorBox>}
      {!fx.value && !fx.error && <Loading />}
      {board && (
        <>
          {board.errors.length > 0 && <WarnBox>Una fuente no respondió: {board.errors.join(' · ')}</WarnBox>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {board.rates.map((r) => {
              const usable = FX_CHOICES.includes(r.kind)
              const active = r.kind === fxKind
              return (
                <div key={r.kind} className={`rounded-lg border bg-panel px-4 py-3 ${active ? 'border-sky-500' : 'border-line'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{r.name}</span>
                    {active ? (
                      <span className="text-[11px] text-sky-300">en uso</span>
                    ) : usable ? (
                      <button className="text-[11px] text-slate-400 underline" onClick={() => setFxKind(r.kind)}>
                        usar para convertir
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-baseline gap-4 font-mono tabular-nums">
                    {r.buy !== null && r.buy !== r.sell && (
                      <span className="text-sm text-slate-400">
                        compra <span className="text-slate-200">$ {rate(r.buy)}</span>
                      </span>
                    )}
                    <span className="text-lg">$ {rate(r.sell)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {r.source} · {when(r.updatedAt)}
                  </div>
                </div>
              )
            })}
            {board.bcra && (
              <div className="rounded-lg border border-line bg-panel px-4 py-3">
                <div className="text-sm font-medium">BCRA (cotización oficial)</div>
                <div className="mt-2 font-mono text-lg tabular-nums">$ {rate(board.bcra.rate)}</div>
                <div className="mt-1 text-[11px] text-slate-500">BCRA · {when(board.bcra.date)} · fuente oficial</div>
              </div>
            )}
          </div>
          <SourceBadge meta={fx.value!.meta} receivedAt={fx.receivedAt} stale={!!fx.error} />
          <Panel title="Cómo se usa">
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
              <li>Todo se guarda en la moneda en que lo cargaste. El botón USD/ARS solo cambia cómo se muestra.</li>
              <li>Para ver en pesos se usa el dólar elegido arriba (MEP por defecto), al valor de hoy.</li>
              <li>Una compra en pesos se pasa a dólares con el MEP de ese día (se completa solo y lo podés corregir).</li>
            </ul>
          </Panel>
        </>
      )}
    </>
  )
}
