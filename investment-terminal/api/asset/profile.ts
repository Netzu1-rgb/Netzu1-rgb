// GET /api/asset/profile?key=cedear:NVDA&name=NVIDIA  → short description (Wikidata/Wikipedia or CoinGecko)
import { ASSET_KEY, profile } from '../_lib/asset.js'
import { errorResponse, json } from '../_lib/http.js'
import { requireSession } from '../_lib/session.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const params = new URL(request.url).searchParams
  const key = params.get('key') ?? ''
  if (!ASSET_KEY.test(key)) return json(400, { error: 'activo inválido' })
  try {
    return json(200, await profile(key, params.get('name')), 86400)
  } catch (err) {
    return errorResponse(err)
  }
}
