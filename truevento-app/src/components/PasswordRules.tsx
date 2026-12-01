import { PASSWORD_RULES } from '../lib/password'

/** The password rules under a "new password" field; each one turns green when met. */
export default function PasswordRules({ value }: { value: string }) {
  const score = PASSWORD_RULES.filter((r) => r.ok(value)).length
  const bar = ['', 'bg-coral', 'bg-[#f59e0b]', 'bg-[#eab308]', 'bg-[#11803f]'][score]
  return (
    <div className="mt-2.5 rounded-xl border border-line bg-surface-2/60 p-3">
      <div className="mb-2.5 flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${n <= score ? bar : 'bg-line'}`} />)}
      </div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">La contraseña necesita</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.ok(value)
          return (
            <li key={r.label} className={`flex items-center gap-2 text-sm transition-colors ${ok ? 'font-medium text-[#11803f]' : 'text-ink-mute'}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors ${ok ? 'bg-[#11803f] text-white' : 'border border-line-strong'}`} aria-hidden="true">
                {ok && <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>}
              </span>
              <span>{r.label}<span className="sr-only">{ok ? ' — cumplido' : ''}</span></span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
