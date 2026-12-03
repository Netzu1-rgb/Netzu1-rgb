import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Store, Tx } from './portfolio'
import type { Plan } from './plan'
import { loadStore, parseStore, saveStore } from './storage'
import { api, IS_SNAPSHOT } from './api'

interface PortfolioCtx {
  store: Store
  warning: string | null
  addTx: (t: Tx) => void
  updateTx: (t: Tx) => void
  removeTx: (id: string) => void
  addPortfolio: (name: string) => string
  replace: (s: Store) => void
  markExported: () => void
  setPlan: (p: Plan) => void
}

const Ctx = createContext<PortfolioCtx | null>(null)

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const initial = useRef(loadStore())
  const [store, setStore] = useState<Store>(initial.current.store)
  const [warning, setWarning] = useState<string | null>(initial.current.error)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return // do not overwrite unreadable saved data before the user decides
    }
    const err = saveStore(store)
    if (err) setWarning(err)
  }, [store])

  // a browser with nothing saved starts from the copy kept in the Vercel project, if there is one
  useEffect(() => {
    if (IS_SNAPSHOT || store.transactions.length > 0) return
    let alive = true
    api<{ data: unknown }>('/api/portfolio')
      .then((r) => {
        if (!alive || !r.data) return
        const parsed = parseStore(JSON.stringify(r.data))
        if (parsed.ok) {
          setStore((cur) => (cur.transactions.length > 0 ? cur : parsed.store))
          setWarning(null)
        } else setWarning(`La cartera guardada en el servidor no es válida (${parsed.error}).`)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const value: PortfolioCtx = {
    store,
    warning,
    addTx: (t) => setStore((s) => ({ ...s, transactions: [...s.transactions, t] })),
    updateTx: (t) => setStore((s) => ({ ...s, transactions: s.transactions.map((x) => (x.id === t.id ? t : x)) })),
    removeTx: (id) => setStore((s) => ({ ...s, transactions: s.transactions.filter((x) => x.id !== id) })),
    addPortfolio: (name) => {
      const id = crypto.randomUUID().slice(0, 8)
      setStore((s) => ({ ...s, portfolios: [...s.portfolios, { id, name }] }))
      return id
    },
    replace: (s) => {
      setStore(s)
      setWarning(null)
    },
    markExported: () => setStore((s) => ({ ...s, lastExportAt: new Date().toISOString() })),
    setPlan: (plan) => setStore((s) => ({ ...s, plan })),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePortfolio(): PortfolioCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('PortfolioProvider missing')
  return c
}
