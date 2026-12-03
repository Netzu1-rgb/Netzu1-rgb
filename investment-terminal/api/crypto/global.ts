// GET /api/crypto/global → total market cap, volume, BTC dominance
import { errorResponse, json } from '../_lib/http.js'
import { requireSession } from '../_lib/session.js'
import { cryptoGlobal } from '../_lib/sources.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    return json(200, await cryptoGlobal(), 120)
  } catch (err) {
    return errorResponse(err)
  }
}
