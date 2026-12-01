import { useState, type FormEvent } from 'react'
import { t } from '../i18n'
import * as api from '../lib/api'
import { friendlyError } from '../lib/errors'
import { normalizeCode } from '../lib/format'
import { passwordOk } from '../lib/password'
import { openWhatsApp, waLink } from '../lib/whatsapp'
import PasswordField from './PasswordField'
import { SCHOOL_WHATSAPP } from './Privacy'
import { ErrorBox, Field, Icon, Spinner } from './ui'

/** What the school's WhatsApp link carries: /recuperar?u=usuario&c=CODE-1234 */
export function recoverFromUrl(): { username: string; code: string } | null {
  if (typeof location === 'undefined' || !location.pathname.startsWith('/recuperar')) return null
  const q = new URLSearchParams(location.search)
  return { username: q.get('u') ?? '', code: normalizeCode(q.get('c') ?? '') }
}

/**
 * Forgot password: 1) ask the school for a code (WhatsApp, with the username written in),
 * 2) the code and a new password. Then it signs in with the new password.
 */
export default function RecoverPassword({ initialUser = '', initialCode = '', onBack, onDone }: {
  initialUser?: string; initialCode?: string; onBack: () => void; onDone: () => Promise<void>
}) {
  const [step, setStep] = useState<1 | 2>(initialCode ? 2 : 1)
  const [username, setUsername] = useState(initialUser)
  const [code, setCode] = useState(initialCode)
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ask = waLink(SCHOOL_WHATSAPP, t('recover.waText', { user: username.trim() || '—' }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!api.validUsername(username)) return setError(t('err.username'))
    if (code.replace(/-/g, '').length !== 8) return setError(t('recover.err.code'))
    if (!passwordOk(password)) return setError(t('pw.notOk'))
    if (password !== password2) return setError(t('pw.mismatch'))
    setBusy(true)
    try {
      await api.resetPasswordWithCode(username, code, password)
      await api.signIn(username, password)
      try { history.replaceState(null, '', '/') } catch { /* fine */ }
      await onDone()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-enter space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-deep">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('recover.back')}
      </button>
      <div>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand-deep"><Icon name="key" /></span>
        <h2 className="mt-3 font-display text-xl font-bold text-heading">{t('recover.title')}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t('recover.intro')}</p>
      </div>

      {/* the two steps, always visible so the person knows where they are */}
      <ol className="grid grid-cols-2 gap-2 text-xs font-semibold" aria-label={t('recover.title')}>
        {[1, 2].map((n) => (
          <li key={n}>
            <button type="button" onClick={() => setStep(n as 1 | 2)} aria-current={step === n ? 'step' : undefined}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition ${step === n ? 'bg-brand-soft text-brand-deep' : 'bg-surface-2 text-ink-mute'}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${step === n ? 'bg-brand text-white' : 'bg-surface text-ink-mute'}`}>{n}</span>
              {t(n === 1 ? 'recover.step1' : 'recover.step2')}
            </button>
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <div className="space-y-4">
          <Field label={t('welcome.user')} hint={t('recover.userHint')}>
            {(id) => <input id={id} className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off"
              value={username} onChange={(e) => setUsername(e.target.value)} />}
          </Field>
          {ask && (
            <a href={ask} target="_blank" rel="noreferrer" onClick={(e) => openWhatsApp(e, ask)}
              className="btn w-full bg-[#11803f] text-white shadow-[0_8px_20px_-8px_rgba(17,128,63,0.55)] hover:brightness-110">
              <Icon name="whatsapp" /> {t('recover.askCode')}
            </a>
          )}
          <p className="text-center text-sm text-ink-mute">{t('recover.askNote')}</p>
          <button type="button" className="btn-ghost w-full" onClick={() => setStep(2)}>
            {t('recover.haveCode')} <Icon name="chevronRight" />
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label={t('welcome.user')}>
            {(id) => <input id={id} className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off"
              value={username} onChange={(e) => setUsername(e.target.value)} />}
          </Field>
          <Field label={t('recover.code')} hint={t('recover.codeHint')}>
            {(id) => <input id={id} className="input tabular text-center text-xl font-bold tracking-[0.2em] uppercase" autoComplete="one-time-code"
              autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={9} placeholder="XXXX-XXXX"
              value={code} onChange={(e) => setCode(normalizeCode(e.target.value))} />}
          </Field>
          <PasswordField label={t('recover.newPassword')} value={password} onChange={setPassword} autoComplete="new-password" rules />
          <PasswordField label={t('pw.repeat')} value={password2} onChange={setPassword2} autoComplete="new-password"
            hint={password2 && password2 !== password ? t('pw.mismatch') : undefined} />
          {error && <ErrorBox message={error} />}
          <button type="submit" className="btn-primary w-full text-lg" disabled={busy}>
            {busy && <Spinner />} {t('recover.save')}
          </button>
        </form>
      )}
    </div>
  )
}
