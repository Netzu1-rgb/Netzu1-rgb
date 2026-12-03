import { beforeEach, describe, expect, it } from 'vitest'
import { checkPassword, configError, isAuthenticated, sessionCookie } from '../api/_lib/session'

const withCookie = (cookie: string) => new Request('https://x.test/api/session', { headers: { cookie: cookie.split(';')[0] } })

describe('session', () => {
  beforeEach(() => {
    process.env.APP_PASSWORD = 'una-clave-larga-de-prueba'
    process.env.SESSION_SECRET = 'x'.repeat(40)
  })

  it('reports missing configuration', () => {
    process.env.APP_PASSWORD = 'corta'
    expect(configError()).toMatch(/APP_PASSWORD/)
  })

  it('checks the password', async () => {
    expect(await checkPassword('una-clave-larga-de-prueba')).toBe(true)
    expect(await checkPassword('una-clave-larga-de-prueb')).toBe(false)
    expect(await checkPassword('')).toBe(false)
  })

  it('accepts its own cookie and rejects tampered or expired ones', async () => {
    const cookie = await sessionCookie()
    expect(cookie).toMatch(/HttpOnly; Secure; SameSite=Strict/)
    expect(await isAuthenticated(withCookie(cookie))).toBe(true)
    expect(await isAuthenticated(withCookie(cookie.replace(/\.(.)/, '.A$1')))).toBe(false)
    expect(await isAuthenticated(withCookie(cookie), Date.now() + 15 * 86_400_000)).toBe(false)
    expect(await isAuthenticated(new Request('https://x.test/'))).toBe(false)
  })

  it('a new SESSION_SECRET logs everyone out', async () => {
    const cookie = await sessionCookie()
    process.env.SESSION_SECRET = 'y'.repeat(40)
    expect(await isAuthenticated(withCookie(cookie))).toBe(false)
  })
})
