import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { api } from './lib/api'
import { SettingsProvider } from './lib/settings'
import { PortfolioProvider } from './lib/store'
import Layout from './components/Layout'
import Login from './pages/Login'
import Overview from './pages/Overview'
import Heatmap from './pages/Heatmap'
import Crypto from './pages/Crypto'
import Dollar from './pages/Dollar'
import Portfolio from './pages/Portfolio'
import Plan from './pages/Plan'
import Asset from './pages/Asset'
import { Loading } from './components/ui'
import { DialogProvider } from './components/Dialog'

type Auth = { state: 'loading' } | { state: 'out'; configError: string | null } | { state: 'in' }

export default function App() {
  const [auth, setAuth] = useState<Auth>({ state: 'loading' })

  const check = () =>
    api<{ authenticated: boolean; configError: string | null }>('/api/session')
      .then((s) => setAuth(s.authenticated ? { state: 'in' } : { state: 'out', configError: s.configError }))
      .catch(() => setAuth({ state: 'out', configError: 'No se pudo contactar al servidor.' }))

  useEffect(() => {
    void check()
    const out = () => setAuth({ state: 'out', configError: null })
    window.addEventListener('terminal:logout', out)
    return () => window.removeEventListener('terminal:logout', out)
  }, [])

  if (auth.state === 'loading') return <Loading />
  if (auth.state === 'out') return <Login configError={auth.configError} onDone={() => setAuth({ state: 'in' })} />

  return (
    <SettingsProvider>
      <PortfolioProvider>
        <DialogProvider>
        <Routes>
          <Route element={<Layout onLogout={() => setAuth({ state: 'out', configError: null })} />}>
            <Route index element={<Heatmap />} />
            <Route path="resumen" element={<Overview />} />
            <Route path="cripto" element={<Crypto />} />
            <Route path="dolar" element={<Dollar />} />
            <Route path="cartera" element={<Portfolio />} />
            <Route path="aportes" element={<Plan />} />
            <Route path="activo/:key" element={<Asset />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </DialogProvider>
      </PortfolioProvider>
    </SettingsProvider>
  )
}
