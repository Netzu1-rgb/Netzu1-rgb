// GET /api/quotes?keys=cedear:NVDA,stock_ar:YPFD,stock_us:TSM  (max 60)
import { errorResponse, json } from './_lib/http.js'
import { requireSession } from './_lib/session.js'
import { QUOTE_KEY, quotes } from './_lib/sources.js'

export async function GET(request: Request): Promise<Response> {
  const denied = await requireSession(request)
  if (denied) return denied
  const raw = new URL(request.url).searchParams.get('keys') ?? ''
  const keys = [...new Set(raw.split(',').map((s) => s.trim().toUpperCase().replace(/^(CEDEAR|STOCK_AR|STOCK_US):/, (m) => m.toLowerCase())).filter(Boolean))].sort()
  if (!keys.length || keys.length > 60 || keys.some((k) => !QUOTE_KEY.test(k))) return json(400, { error: 'keys inválidas (máximo 60).' })
  try {
    return json(200, await quotes(keys), 60)
  } catch (err) {
    return errorResponse(err)
  }
}
