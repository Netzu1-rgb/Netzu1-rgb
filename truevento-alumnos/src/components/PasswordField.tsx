import { useId, useState } from 'react'
import { t } from '../i18n'
import { PASSWORD_RULES, passwordScore } from '../lib/password'

const EYE = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
const EYE_OFF = 'M3 3l18 18M10.6 5.1A9.9 9.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2'
const BAR = ['bg-surface-2', 'bg-coral', 'bg-[#f59e0b]', 'bg-[#eab308]', 'bg-[#11803f]']

/**
 * A password input with a show/hide button. With `rules`, a list under it turns green rule by
 * rule while typing, with a strength bar (for choosing a new password).
 */
export default function PasswordField({ label, value, onChange, autoComplete, rules = false, hint }: {
  label: string; value: string; onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'; rules?: boolean; hint?: string
}) {
  const id = useId()
  const [show, setShow] = useState(false)
  const score = passwordScore(value)
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} className="input pr-12" autoComplete={autoComplete}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={72}
          aria-describedby={rules ? `${id}-rules` : undefined}
          value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShow(!show)} aria-label={t(show ? 'pw.hide' : 'pw.show')} aria-pressed={show}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-ink-mute hover:text-heading">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={show ? EYE_OFF : EYE} />
          </svg>
        </button>
      </div>
      {rules ? (
        <div id={`${id}-rules`} className="mt-2.5 rounded-xl border border-line bg-surface-2/60 p-3">
          <div className="mb-2.5 flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${n <= score ? BAR[score] : 'bg-line'}`} />)}
          </div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">{t('pw.rulesTitle')}</p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {PASSWORD_RULES.map((r) => {
              const ok = r.ok(value)
              return (
                <li key={r.key} className={`flex items-center gap-2 text-sm transition-colors ${ok ? 'font-medium text-[#11803f]' : 'text-ink-mute'}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors ${ok ? 'bg-[#11803f] text-white' : 'border border-line-strong'}`} aria-hidden="true">
                    {ok && <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>}
                  </span>
                  <span>{t(r.key)}<span className="sr-only">{ok ? ` — ${t('pw.met')}` : ''}</span></span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : hint ? <p className="mt-1.5 text-sm text-ink-mute">{hint}</p> : null}
    </div>
  )
}
