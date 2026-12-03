// POST /api/logout → clears the session cookie
import { json } from './_lib/http.js'
import { clearCookie } from './_lib/session.js'

export function POST(): Response {
  const res = json(200, { ok: true })
  res.headers.append('Set-Cookie', clearCookie())
  return res
}
