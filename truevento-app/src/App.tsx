import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import PasswordUpdatePrompt from './components/PasswordUpdatePrompt'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './context/AuthContext'
import { isConfigured } from './lib/supabase'
import Layout from './components/Layout'
import { RequestCountProvider } from './lib/requestCount'
import UpdateBanner from './components/UpdateBanner'
import Login from './pages/Login'
import FirstAdmin from './pages/FirstAdmin'
import Setup from './pages/Setup'
import NoAccess from './pages/NoAccess'
import { Loading } from './components/ui'

// each screen loads on demand (all are precached by the service worker for offline use)
const Dashboard = lazy(() => import('./pages/Dashboard'))
const RegisterClass = lazy(() => import('./pages/RegisterClass'))
const Students = lazy(() => import('./pages/Students'))
const StudentDetail = lazy(() => import('./pages/StudentDetail'))
const Instructors = lazy(() => import('./pages/Instructors'))
const Trips = lazy(() => import('./pages/Trips'))
const TripDetail = lazy(() => import('./pages/TripDetail'))
const Requests = lazy(() => import('./pages/Requests'))
const Settlements = lazy(() => import('./pages/Settlements'))
const History = lazy(() => import('./pages/History'))
const Settings = lazy(() => import('./pages/Settings'))

// the launch screen (logo in the middle) stays at least this long so it reads as a
// proper intro instead of a flash, then fades into the app
const SPLASH_MIN_MS = 2400
const startedAt = performance.now()

function hideSplash() {
  const el = document.getElementById('splash')
  if (!el || el.classList.contains('hide')) return
  const wait = Math.max(0, SPLASH_MIN_MS - (performance.now() - startedAt))
  setTimeout(() => {
    el.classList.add('hide')
    setTimeout(() => el.remove(), 700)
  }, wait)
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  return isAdmin ? children : <Navigate to="/" replace />
}

export default function App() {
  return (
    <>
      <Screens />
      <UpdateBanner />
    </>
  )
}

function Screens() {
  const { loading, session, profile, setupCompleted } = useAuth()

  useEffect(() => {
    if (!loading || !isConfigured) hideSplash()
  }, [loading])

  if (!isConfigured) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="card max-w-md p-6">
          <h1 className="text-xl font-bold text-heading">Falta configurar Supabase</h1>
          <p className="mt-2 text-sm text-ink-mute">
            Definí VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver README) y volvé a compilar la app.
          </p>
        </div>
      </div>
    )
  }
  if (loading) return null // the launch screen is still visible

  if (!session) return setupCompleted === false ? <FirstAdmin /> : <Login />
  if (setupCompleted === false) return <Setup />
  // accounts made only for the students app (e.g. its admin) do not enter here
  if (session.user.app_metadata?.only_app === 'alumnos') return <NoAccess />
  if (!profile?.role || !profile.active) return <NoAccess />

  return (
    <RequestCountProvider>
    <Layout>
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/registrar" element={<RegisterClass />} />
        <Route path="/clases/:id/editar" element={<AdminOnly><RegisterClass /></AdminOnly>} />
        <Route path="/alumnos" element={<Students />} />
        <Route path="/alumnos/:id" element={<StudentDetail />} />
        <Route path="/instructores" element={<AdminOnly><Instructors /></AdminOnly>} />
        <Route path="/solicitudes" element={<AdminOnly><Requests /></AdminOnly>} />
        <Route path="/trips" element={<AdminOnly><Trips /></AdminOnly>} />
        <Route path="/trips/:id" element={<AdminOnly><TripDetail /></AdminOnly>} />
        <Route path="/liquidaciones" element={<Settlements />} />
        <Route path="/historial" element={<History />} />
        <Route path="/configuracion" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Layout>
    {/* after the password-rules update: a large notice to choose a new password (once) */}
    <PasswordUpdatePrompt />
    </RequestCountProvider>
  )
}
