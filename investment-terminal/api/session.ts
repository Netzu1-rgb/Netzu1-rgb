// GET /api/session → { authenticated, configError }
import { json } from './_lib/http.js'
import { configError, isAuthenticated } from './_lib/session.js'

export async function GET(request: Request): Promise<Response> {
  return json(200, { authenticated: await isAuthenticated(request), configError: configError() })
}
