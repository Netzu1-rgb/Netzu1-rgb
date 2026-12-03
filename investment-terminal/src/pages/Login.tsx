import iconUrl from '../assets/icon.svg'
import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { ErrorBox } from '../components/ui'

export default function Login({ configError, onDone }: { configError: string | null; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-lg border border-line bg-panel p-6">
        <div className="flex items-center gap-3">
          <img src={iconUrl} alt="" className="h-9 w-9" />
          <div>
            <h1 className="font-semibold">Terminal de inversiones</h1>
            <p className="text-xs text-slate-400">Uso personal</p>
          </div>
        </div>
        {configError && <ErrorBox>{configError}</ErrorBox>}
        <label className="block space-y-1 text-sm">
          <span className="text-slate-300">Contraseña</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" autoFocus />
        </label>
        {error && <ErrorBox>{error}</ErrorBox>}
        <button className="btn btn-primary w-full" disabled={busy || !password}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}
