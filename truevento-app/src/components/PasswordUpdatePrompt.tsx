import { useEffect, useState, type FormEvent } from 'react'
import { friendlyError } from '../lib/errors'
import { PASSWORD_ERROR, PASSWORD_VERSION, passwordOk } from '../lib/password'
import { supabase } from '../lib/supabase'
import PasswordRules from './PasswordRules'
import { ErrorBox, Field, Spinner, useToast } from './ui'
import { storageKey } from '../school'

const SNOOZE_KEY = storageKey('pw-snooze')

const snoozed = () => {
  try { return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < 24 * 3600e3 } catch { return false }
}

/**
 * After the update with password requirements: a large notice for anyone signed in with an older
 * password, to choose a new one right there. "Not now" brings it back the next day.
 */
export default function PasswordUpdatePrompt() {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => {
        const meta = data.session?.user.user_metadata as { pw_v?: number } | undefined
        if (alive && data.session && (meta?.pw_v ?? 0) < PASSWORD_VERSION && !snoozed()) setOpen(true)
      })
    }, 1200)
    return () => { alive = false; clearTimeout(timer) }
  }, [])

  if (!open) return null
  const later = () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now())) } catch { /* not kept */ } setOpen(false) }

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!passwordOk(pw)) return setError(PASSWORD_ERROR)
    if (pw !== pw2) return setError('Las dos contraseñas no coinciden.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw, data: { pw_v: PASSWORD_VERSION } })
    if (!err) await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    setBusy(false)
    if (err) return setError(friendlyError(err))
    setOpen(false)
    toast('¡Listo! Tu cuenta ya tiene una contraseña segura.')
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-night-950/70 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog" aria-modal="true" aria-labelledby="pwu-title">
      <div className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl">
        <div className="brand-gradient px-6 pb-6 pt-7 text-white">
          <span className="inline-flex items-center rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wide">La app se actualizó</span>
          <div className="mt-4 flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30">
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <h2 id="pwu-title" className="font-display text-2xl font-bold leading-tight sm:text-3xl">Protegé tu cuenta con una contraseña nueva</h2>
          </div>
          <p className="mt-3 text-base text-white/90">Para mayor seguridad, ahora las contraseñas tienen requisitos. Cambiá la tuya ahora: te lleva un minuto.</p>
        </div>
        <form onSubmit={save} className="space-y-4 p-6" noValidate>
          <Field label="Nueva contraseña">
            {(id) => <input id={id} type="password" className="input" autoComplete="new-password" maxLength={72} value={pw} onChange={(e) => setPw(e.target.value)} />}
          </Field>
          <PasswordRules value={pw} />
          <Field label="Repetí la contraseña" error={pw2 && pw2 !== pw ? 'Las dos contraseñas no coinciden.' : null}>
            {(id) => <input id={id} type="password" className="input" autoComplete="new-password" maxLength={72} value={pw2} onChange={(e) => setPw2(e.target.value)} />}
          </Field>
          {error && <ErrorBox message={error} />}
          <button type="submit" className="btn-primary w-full text-lg" disabled={busy}>{busy && <Spinner />} Guardar mi nueva contraseña</button>
          <button type="button" className="w-full py-2 text-sm font-semibold text-ink-mute" onClick={later}>Ahora no, recordámelo mañana</button>
          <p className="text-center text-xs text-ink-mute">Con tu contraseña nueva se cierra la sesión en tus otros dispositivos.</p>
        </form>
      </div>
    </div>
  )
}
