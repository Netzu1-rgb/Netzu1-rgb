// GET /api/fx               → MEP, CCL, oficial, blue… (DolarApi) + BCRA
// GET /api/fx?mep=YYYY-MM-DD → MEP of that day (ArgentinaDatos), for operations entered in pesos
import { errorResponse, json } from './_lib/http.js'
import { requireSession } from './_lib/session.js'
import { fxBoard, mepOn } from './_lib/sources.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const date = new URL(request.url).searchParams.get('mep')
  try {
    if (date !== null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > new Date().toISOString().slice(0, 10))
        return json(400, { error: 'Fecha inválida.' })
      return json(200, await mepOn(date), 6 * 3600)
    }
    return json(200, await fxBoard(), 120)
  } catch (err) {
    return errorResponse(err)
  }
}
