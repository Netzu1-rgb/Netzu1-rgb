// The password rules, the same as the database's public.password_ok().
import type { Key } from '../i18n/messages'

export const PASSWORD_RULES: { key: Key; ok: (p: string) => boolean }[] = [
  { key: 'pw.rule.length', ok: (p) => p.length >= 8 },
  { key: 'pw.rule.case', ok: (p) => /[A-Z]/.test(p) && /[a-z]/.test(p) },
  { key: 'pw.rule.number', ok: (p) => /[0-9]/.test(p) },
  { key: 'pw.rule.symbol', ok: (p) => /[^A-Za-z0-9]/.test(p) },
]

export const passwordOk = (p: string) => p.length <= 72 && PASSWORD_RULES.every((r) => r.ok(p))

/** 0..4: how many rules are met (for the strength bar). */
export const passwordScore = (p: string) => PASSWORD_RULES.filter((r) => r.ok(p)).length
