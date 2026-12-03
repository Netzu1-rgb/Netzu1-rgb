// Password gate for the whole app. One password (APP_PASSWORD) set by the owner in Vercel; the session is a
// signed cookie (HMAC-SHA256 with SESSION_SECRET). No database: nothing about the session is stored.

const COOKIE = 'it_session'
const MAX_AGE = 60 * 60 * 24 * 14 // 14 days
const encoder = new TextEncoder()

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('base64url')
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

/** Null when the server is configured, otherwise what is missing (shown to the owner on the login screen). */
export function configError(): string | null {
  const pass = process.env.APP_PASSWORD ?? ''
  const secret = process.env.SESSION_SECRET ?? ''
  if (pass.length < 12) return 'Falta APP_PASSWORD en Vercel (12 caracteres o más).'
  if (secret.length < 32) return 'Falta SESSION_SECRET en Vercel (32 caracteres o más, aleatorio).'
  return null
}

/** Constant-time password check: compares HMACs, so length and content do not leak through timing. */
export async function checkPassword(input: string): Promise<boolean> {
  const secret = process.env.SESSION_SECRET ?? ''
  const pass = process.env.APP_PASSWORD ?? ''
  if (configError()) return false
  return sameBytes(await hmac(secret, `pw:${input}`), await hmac(secret, `pw:${pass}`))
}

export async function sessionCookie(now = Date.now()): Promise<string> {
  const payload = b64url(encoder.encode(JSON.stringify({ v: 1, exp: Math.floor(now / 1000) + MAX_AGE })))
  const sig = b64url(await hmac(process.env.SESSION_SECRET ?? '', `session:${payload}`))
  return `${COOKIE}=${payload}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`
}

export function clearCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
}

function readCookie(request: Request): string | null {
  const header = request.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
  return null
}

export async function isAuthenticated(request: Request, now = Date.now()): Promise<boolean> {
  if (configError()) return false
  const value = readCookie(request)
  if (!value) return false
  const [payload, sig] = value.split('.')
  if (!payload || !sig) return false
  const expected = await hmac(process.env.SESSION_SECRET ?? '', `session:${payload}`)
  if (!sameBytes(expected, new Uint8Array(Buffer.from(sig, 'base64url')))) return false
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { v?: number; exp?: number }
    return data.v === 1 && typeof data.exp === 'number' && data.exp * 1000 > now
  } catch {
    return false
  }
}

/** Use at the top of every data endpoint: returns a 401 response, or null when the caller is logged in. */
export async function requireSession(request: Request): Promise<Response | null> {
  if (await isAuthenticated(request)) return null
  return new Response(JSON.stringify({ error: 'Sesión requerida.' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}
