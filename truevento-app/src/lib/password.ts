// The password rules, the same as the students app and the database (public.password_ok).
export const PASSWORD_RULES: { label: string; ok: (p: string) => boolean }[] = [
  { label: '8 caracteres o más', ok: (p) => p.length >= 8 },
  { label: 'Una mayúscula y una minúscula', ok: (p) => /[A-Z]/.test(p) && /[a-z]/.test(p) },
  { label: 'Un número', ok: (p) => /[0-9]/.test(p) },
  { label: 'Un carácter especial (!@#$…)', ok: (p) => /[^A-Za-z0-9]/.test(p) },
]
/** Marks an account whose password already follows these rules (the account's metadata). */
export const PASSWORD_VERSION = 2
export const passwordOk = (p: string) => p.length <= 72 && PASSWORD_RULES.every((r) => r.ok(p))
export const PASSWORD_ERROR = 'La contraseña no cumple los requisitos de la lista.'
