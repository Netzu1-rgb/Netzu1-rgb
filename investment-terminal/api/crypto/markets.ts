// GET /api/crypto/markets            top 250 coins by market cap
// GET /api/crypto/markets?ids=a,b,c  those CoinGecko ids (max 50)
import { errorResponse, json } from '../_lib/http.js'
import { requireSession } from '../_lib/session.js'
import { COIN_ID, coinMarkets } from '../_lib/sources.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const raw = new URL(request.url).searchParams.get('ids')
  const ids = raw ? [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))].sort() : []
  if (ids.length > 50 || ids.some((id) => !COIN_ID.test(id))) return json(400, { error: 'ids inválidos (máximo 50).' })
  try {
    return json(200, await coinMarkets(ids), 60)
  } catch (err) {
    return errorResponse(err)
  }
}
