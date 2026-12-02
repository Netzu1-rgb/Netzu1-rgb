import { useState } from 'react'
import { t } from '../i18n'
import * as api from '../lib/api'
import { friendlyError } from '../lib/errors'
import { openWhatsApp, waLink } from '../lib/whatsapp'
import { ErrorBox, Icon, Spinner } from './ui'
import { SCHOOL } from '../school'

const MESSAGE: Record<'es' | 'pt' | 'en', string> = {
  es: `Hola {name}, este es tu código para recuperar tu contraseña de ${SCHOOL.appName}: *{code}*\nVence en 2 horas y sirve una sola vez. Abre este enlace y crea tu contraseña nueva:\n{link}`,
  pt: `Olá {name}, este é o seu código para recuperar a senha do ${SCHOOL.appName}: *{code}*\nVale por 2 horas e só uma vez. Abra este link e crie a sua nova senha:\n{link}`,
  en: `Hi {name}, this is your code to recover your ${SCHOOL.appName} password: *{code}*\nIt is valid for 2 hours and only once. Open this link and create your new password:\n{link}`,
}

/** Admin, on a student's page: a one-time code so the student can choose a new password. */
export default function ResetPasswordCard({ studentId }: { studentId: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<Awaited<ReturnType<typeof api.createPasswordReset>> | null>(null)
  const [copied, setCopied] = useState(false)

  async function create() {
    setBusy(true); setError(null); setCopied(false)
    try { setMade(await api.createPasswordReset(studentId)) } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }

  const link = made ? `${location.origin}/recuperar?u=${encodeURIComponent(made.username)}&c=${encodeURIComponent(made.code)}` : ''
  const lang = made?.lang === 'pt' || made?.lang === 'en' ? made.lang : 'es'
  const text = made ? MESSAGE[lang].replace('{name}', made.name.trim().split(/\s+/)[0] || made.name).replace('{code}', made.code).replace('{link}', link) : ''
  const wa = made ? waLink(made.phone, text) : null
  const until = made ? new Date(made.expires_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''

  return (
    <section className="card p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep"><Icon name="key" /></span>
        <div className="min-w-0">
          <h2 className="font-semibold text-heading">{t('reset.title')}</h2>
          <p className="text-sm text-ink-mute">{t('reset.text')}</p>
        </div>
      </div>
      {!made ? (
        <button type="button" className="btn-ghost mt-4 w-full" disabled={busy} onClick={() => void create()}>
          {busy && <Spinner />} {t('reset.create')}
        </button>
      ) : (
        <div className="page-enter mt-4 space-y-3">
          <div className="rounded-2xl bg-tile p-4 text-center text-white">
            <div className="text-xs font-semibold uppercase tracking-wide text-brand-200">{t('reset.codeFor', { user: made.username })}</div>
            <div className="tabular mt-1 font-display text-3xl font-bold tracking-[0.18em]">{made.code}</div>
            <div className="mt-1 text-sm text-brand-100">{t('reset.until', { time: until })}</div>
          </div>
          {wa ? (
            <a href={wa} target="_blank" rel="noreferrer" onClick={(e) => openWhatsApp(e, wa)}
              className="btn w-full bg-[#11803f] text-white shadow-[0_8px_20px_-8px_rgba(17,128,63,0.55)] hover:brightness-110">
              <Icon name="whatsapp" /> {t('reset.send')}
            </a>
          ) : <p className="text-sm text-ink-mute">{t('reset.noPhone')}</p>}
          <button type="button" className="btn-ghost w-full" onClick={async () => {
            try { await navigator.clipboard.writeText(text); setCopied(true) } catch { /* not allowed */ }
          }}>
            <Icon name={copied ? 'check' : 'note'} /> {t(copied ? 'reset.copied' : 'reset.copy')}
          </button>
          <p className="text-xs text-ink-mute">{t('reset.note')}</p>
        </div>
      )}
      {error && <div className="mt-3"><ErrorBox message={error} /></div>}
    </section>
  )
}
