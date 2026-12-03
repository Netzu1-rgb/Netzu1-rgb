// Display currency and which dollar converts USD ⇄ ARS. Shared by every screen.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { FxBoard, FxKind, FxRate } from '../../api/_lib/sources'
import { useLive, type Live } from './api'

export type Display = 'USD' | 'ARS'
export const FX_CHOICES: FxKind[] = ['mep', 'ccl', 'oficial']

interface Settings {
  display: Display
  setDisplay: (d: Display) => void
  fxKind: FxKind
  setFxKind: (k: FxKind) => void
  fx: Live<FxBoard>
  /** the rate in use, or null while it loads / if it failed */
  rate: FxRate | null
}

const Ctx = createContext<Settings | null>(null)

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* preference only */
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [display, setDisplayState] = useState<Display>(() => read('terminal.display', ['USD', 'ARS'] as const, 'USD'))
  const [fxKind, setFxKindState] = useState<FxKind>(() => read('terminal.fx', FX_CHOICES, 'mep'))
  const fx = useLive<FxBoard>('/api/fx', 300)
  const rate = useMemo(() => fx.value?.data.rates.find((r) => r.kind === fxKind) ?? null, [fx.value, fxKind])
  const value: Settings = {
    display,
    setDisplay: (d) => {
      setDisplayState(d)
      write('terminal.display', d)
    },
    fxKind,
    setFxKind: (k) => {
      setFxKindState(k)
      write('terminal.fx', k)
    },
    fx,
    rate,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSettings(): Settings {
  const s = useContext(Ctx)
  if (!s) throw new Error('SettingsProvider missing')
  return s
}

/** Converts a USD amount to the display currency. Returns null in ARS mode while there is no rate. */
export function useConvert(): { currency: Display; convert: (usd: number | null) => number | null } {
  const { display, rate } = useSettings()
  if (display === 'USD') return { currency: 'USD', convert: (v) => v }
  return { currency: 'ARS', convert: (v) => (v === null || !rate ? null : v * rate.sell) }
}
