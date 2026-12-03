// GET /api/asset/history?key=cedear:NVDA | stock_ar:YPFD | stock_us:ANT | crypto:bitcoin  → daily closes in USD
import { history, ASSET_KEY } from '../_lib/asset.js'
import { errorResponse, json } from '../_lib/http.js'
import { requireSession } from '../_lib/session.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const key = new URL(request.url).searchParams.get('key') ?? ''
  if (!ASSET_KEY.test(key)) return json(400, { error: 'activo inválido' })
  try {
    return json(200, await history(key), 3600)
  } catch (err) {
    return errorResponse(err)
  }
}
