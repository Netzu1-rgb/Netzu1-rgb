// GET /api/portfolio → the starting portfolio saved privately in the Vercel project (env PORTFOLIO_JSON), or null.
// The browser uses it only when it has nothing saved, so a new phone or computer opens with the portfolio loaded.
// It is a starting copy: changes made in the app stay in that browser (export a file to move them).
import { json } from './_lib/http.js'
import { requireSession } from './_lib/session.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const raw = process.env.PORTFOLIO_JSON
  if (!raw) return json(200, { data: null })
  try {
    return json(200, { data: JSON.parse(raw) })
  } catch {
    return json(500, { error: 'La cartera guardada en Vercel (PORTFOLIO_JSON) no es un JSON válido.' })
  }
}
