import { useNavigate } from 'react-router'
import PasswordField from '../components/PasswordField'
import { passwordOk } from '../lib/password'
import { useEffect, useState } from 'react'
import { ErrorBox, PageHeader, Icon, Spinner, useConfirm, useToast } from '../components/ui'
import { friendlyError } from '../lib/errors'
import type { PersonalData } from '../lib/types'
import { experienceLabel } from '../lib/types'
import { PersonalFields, personalError } from './Welcome'
import { WindCalibrationCard, WindForecast } from '../components/wind'
import { useMe, useSession } from '../context/Session'
import { useTheme, type ThemeChoice } from '../lib/theme'
import * as api from '../lib/api'
import { LanguagePicker, t } from '../i18n'
import type { Key } from '../i18n/messages'
import { PrivacyModal } from '../components/Privacy'
import { SchoolRulesModal } from '../components/SchoolRules'
import { NotificationsCard } from '../components/Notifications'


export function WindPage() {
  const me = useMe()
  return (
    <div>
      <PageHeader title={t('wind.title')} />
      <WindForecast />
      {me.isStaff && <WindCalibrationCard />}
    </div>
  )
}

const THEMES: { value: ThemeChoice; label: Key }[] = [
  { value: 'light', label: 'settings.light' },
  { value: 'dark', label: 'settings.dark' },
  { value: 'system', label: 'settings.system' },
]

export function SettingsPage() {
  const me = useMe()
  const { signOut } = useSession()
  const { choice, setChoice } = useTheme()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [privacy, setPrivacy] = useState(false)
  const [rules, setRules] = useState(false)
  const roleLabel = t(me.role === 'student' ? 'settings.roleStudent' : me.role === 'admin' ? 'settings.roleAdmin' : 'settings.roleInstructor')

  return (
    <div className="space-y-4">
      <PageHeader title={t('settings.title')} />
      <section className="card flex items-center gap-3 p-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep"><Icon name="user" /></span>
        <div>
          <div className="font-semibold text-heading">{me.full_name}</div>
          <div className="text-sm text-ink-mute">{roleLabel} · {me.school_name}</div>
        </div>
      </section>

      {me.role === 'student' && <MyDetails />}
      {me.role === 'student' && <NotificationsCard />}
      {me.role === 'admin' && <NotificationsCard admin />}

      <ChangePasswordCard />

      <section className="card p-4">
        <h2 className="mb-3 font-semibold text-heading">{t('settings.language')}</h2>
        <LanguagePicker />
      </section>

      <section className="card p-4">
        <h2 className="mb-3 font-semibold text-heading">{t('settings.theme')}</h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((th) => (
            <button key={th.value} type="button" aria-pressed={choice === th.value} onClick={() => setChoice(th.value)}
              className={choice === th.value ? 'chip-on' : 'chip'}>{t(th.label)}</button>
          ))}
        </div>
      </section>


      <button type="button" className="btn-ghost w-full" onClick={async () => {
        if (!(await confirm({ title: t('settings.logout'), message: t('settings.logoutMsg'), confirmLabel: t('settings.logout') }))) return
        navigate('/', { replace: true })
        await signOut()
      }}>
        <Icon name="logout" /> {t('settings.logout')}
      </button>
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        <button type="button" className="text-sm font-semibold text-brand-deep underline underline-offset-2" onClick={() => setRules(true)}>
          {t('rules.title')}
        </button>
        <button type="button" className="text-sm font-semibold text-brand-deep underline underline-offset-2" onClick={() => setPrivacy(true)}>
          {t('settings.privacy')}
        </button>
      </div>
      <PrivacyModal open={privacy} onClose={() => setPrivacy(false)} />
      <SchoolRulesModal open={rules} onClose={() => setRules(false)} />
      <p className="text-center text-xs text-ink-mute">{t('settings.version', { v: __APP_VERSION__ })}</p>
    </div>
  )
}

/** The student's own contact data, which the school sees. */
function MyDetails() {
  const toast = useToast()
  const [data, setData] = useState<PersonalData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void api.myStudentSummary().then((s) => s && setData({ full_name: s.full_name, phone: s.phone ?? '', weight_kg: s.weight_kg, experience: s.experience }))
      .catch(() => setError(t('mydata.loadFailed')))
  }, [])
  const [open, setOpen] = useState(false)
  if (!data) return error ? <ErrorBox message={error} /> : null
  if (!open) {
    return (
      <button type="button" className="tap card flex w-full items-center gap-3 p-4 text-left" aria-expanded={false} onClick={() => setOpen(true)}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep"><Icon name="phone" className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-heading">{t('mydata.title')}</span>
          <span className="block truncate text-sm text-ink-mute">{data.phone}{data.experience ? ` · ${experienceLabel(data.experience)}` : ''}</span>
        </span>
        <Icon name="chevronRight" className="h-5 w-5 text-ink-mute" />
      </button>
    )
  }
  return (
    <form className="page-enter card space-y-4 p-4" noValidate onSubmit={async (e) => {
      e.preventDefault()
      const msg = personalError(data, false)
      if (msg) return setError(msg)
      setBusy(true)
      setError(null)
      try {
        await api.updateMyDetails({ phone: data.phone.trim(), weight_kg: data.weight_kg, experience: data.experience })
        toast(t('mydata.saved'))
        setOpen(false)
      } catch (err) {
        setError(friendlyError(err))
      } finally {
        setBusy(false)
      }
    }}>
      <h2 className="font-semibold text-heading">{t('mydata.title')}</h2>
      <PersonalFields value={data} onChange={setData} withName={false} />
      {error && <ErrorBox message={error} />}
      <button type="submit" className="btn-dark w-full" disabled={busy}>{busy && <Spinner />} {t('mydata.save')}</button>
    </form>
  )
}

/** A new password for this account (with the rules); the other devices are signed out. */
function ChangePasswordCard() {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = () => { setOpen(false); setPw(''); setPw2(''); setError(null) }
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep"><Icon name="key" /></span>
          <div>
            <h2 className="font-semibold text-heading">{t('pw.changeTitle')}</h2>
            <p className="text-sm text-ink-mute">{t('pw.changeText')}</p>
          </div>
        </div>
        {!open && <button type="button" className="btn-ghost shrink-0" onClick={() => setOpen(true)}>{t('pw.change')}</button>}
      </div>
      {open && (
        <form className="page-enter mt-4 space-y-4" noValidate onSubmit={async (e) => {
          e.preventDefault()
          setError(null)
          if (!passwordOk(pw)) return setError(t('pw.notOk'))
          if (pw !== pw2) return setError(t('pw.mismatch'))
          setBusy(true)
          try {
            await api.changePassword(pw)
            toast(t('pw.changed'))
            close()
          } catch (err) {
            setError(friendlyError(err))
          } finally {
            setBusy(false)
          }
        }}>
          <PasswordField label={t('recover.newPassword')} value={pw} onChange={setPw} autoComplete="new-password" rules />
          <PasswordField label={t('pw.repeat')} value={pw2} onChange={setPw2} autoComplete="new-password"
            hint={pw2 && pw2 !== pw ? t('pw.mismatch') : undefined} />
          {error && <ErrorBox message={error} />}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1" onClick={close}>{t('common.cancel')}</button>
            <button type="submit" className="btn-primary flex-[2]" disabled={busy}>{busy && <Spinner />} {t('pw.save')}</button>
          </div>
        </form>
      )}
    </section>
  )
}
