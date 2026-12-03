// POST /api/login { password }  → sets the session cookie
import { json } from './_lib/http.js'
import { checkPassword, configError, sessionCookie } from './_lib/session.js'

export async function POST(request: Request): Promise<Response> {
  const missing = configError()
  if (missing) return json(500, { error: missing })
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json(415, { error: 'Formato inválido.' })
  let password = ''
  try {
    const body = (await request.json()) as { password?: unknown }
    if (typeof body.password === 'string' && body.password.length <= 200) password = body.password
  } catch {
    return json(400, { error: 'Formato inválido.' })
  }
  if (!(await checkPassword(password))) {
    await new Promise((r) => setTimeout(r, 800)) // slows down guessing
    return json(401, { error: 'Contraseña incorrecta.' })
  }
  const res = json(200, { ok: true })
  res.headers.append('Set-Cookie', await sessionCookie())
  return res
}
