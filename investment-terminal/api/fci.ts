// GET /api/fci                     → names of funds that report daily (for the picker)
// GET /api/fci?names=A|B           → latest cuotaparte of those funds (exact names, max 30)
import { errorResponse, json } from './_lib/http.js'
import { requireSession } from './_lib/session.js'
import { fundNames, fundsByName } from './_lib/sources.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const raw = new URL(request.url).searchParams.get('names')
  try {
    if (raw === null) return json(200, await fundNames(), 6 * 3600)
    const names = [...new Set(raw.split('|').map((s) => s.trim()).filter(Boolean))].sort()
    if (!names.length || names.length > 30 || names.some((n) => n.length > 120)) return json(400, { error: 'names inválidos (máximo 30).' })
    return json(200, await fundsByName(names), 1800)
  } catch (err) {
    return errorResponse(err)
  }
}
