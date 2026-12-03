import iconUrl from '../assets/icon.svg'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { api, IS_SNAPSHOT } from '../lib/api'
import { rate as fmtRate, when } from '../lib/format'
import { FX_CHOICES, useSettings } from '../lib/settings'

const NAV = [
  { to: '/', label: 'Mapa', icon: '▦' },
  { to: '/resumen', label: 'Resumen', icon: '◧' },
  { to: '/cartera', label: 'Cartera', icon: '▤' },
  { to: '/aportes', label: 'Aportes', icon: '⊕' },
  { to: '/cripto', label: 'Cripto', icon: '◈' },
  { to: '/dolar', label: 'Dólar', icon: '$' },
]

const FX_LABEL: Record<string, string> = { mep: 'MEP', ccl: 'CCL', oficial: 'Oficial' }

export default function Layout({ onLogout }: { onLogout: () => void }) {
  const { display, setDisplay, fxKind, setFxKind, rate, fx } = useSettings()
  const [open, setOpen] = useState(false)

  async function logout() {
    await api('/api/logout', { method: 'POST' }).catch(() => undefined)
    onLogout()
  }

  return (
    <div className="flex min-h-dvh">
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-52 shrink-0 border-r border-line bg-panel transition-transform md:static md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <img src={iconUrl} alt="" className="h-7 w-7" />
          <span className="text-sm font-semibold">Terminal</span>
        </div>
        <nav className="space-y-0.5 p-2">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-sky-500/15 text-sky-200' : 'text-slate-300 hover:bg-panel-2'}`
              }
            >
              <span className="w-4 text-center text-slate-400">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="absolute bottom-0 w-full border-t border-line p-2">
          <button onClick={logout} hidden={IS_SNAPSHOT} className="w-full rounded-md px-3 py-2 text-left text-sm text-slate-400 hover:bg-panel-2">
            Salir
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}
      {/* phone: tab bar at the bottom, like an app */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-line bg-panel/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Secciones"
      >
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] ${isActive ? 'text-sky-300' : 'text-slate-400'}`}
          >
            <span className="text-base leading-none" aria-hidden>
              {n.icon}
            </span>
            {n.label}
          </NavLink>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
          <button className="btn md:hidden" onClick={() => setOpen(true)} aria-label="Menú">
            ☰
          </button>
          <div className="ml-auto flex items-center gap-2 text-xs">
            <div className="flex overflow-hidden rounded-md border border-line" role="group" aria-label="Moneda">
              {(['USD', 'ARS'] as const).map((c) => (
                <button key={c} onClick={() => setDisplay(c)} className={`px-3 py-1.5 font-medium ${display === c ? 'bg-sky-600 text-white' : 'text-slate-300'}`}>
                  {c}
                </button>
              ))}
            </div>
            <select value={fxKind} onChange={(e) => setFxKind(e.target.value as typeof fxKind)} aria-label="Dólar para convertir" className="!py-1 !text-xs">
              {FX_CHOICES.map((k) => (
                <option key={k} value={k}>
                  Dólar {FX_LABEL[k]}
                </option>
              ))}
            </select>
            <span className="hidden font-mono text-slate-400 sm:inline" title={rate ? `Fuente: ${rate.source}` : undefined}>
              {rate ? `$ ${fmtRate(rate.sell)} · ${when(rate.updatedAt)}` : fx.error ? 'sin cotización' : '…'}
            </span>
          </div>
        </header>
        {IS_SNAPSHOT && (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-100">
            Vista previa · datos reales tomados el {when(import.meta.env.VITE_SNAPSHOT_AT)} · no se actualizan (la app publicada los trae en vivo)
          </div>
        )}
        <main className="mx-auto max-w-7xl space-y-4 p-4">
          <Outlet />
        </main>
        <footer className="px-4 pb-24 text-center text-[11px] text-slate-500 md:pb-6">
          Información, no recomendación de inversión. Cada dato indica su fuente y su demora.
        </footer>
      </div>
    </div>
  )
}
