// Shared helpers for the Vercel functions. Files under api/_lib are not exposed as endpoints.

/** How fresh a value is. Shown next to every number in the app. */
export type Freshness = 'realtime' | 'near_realtime' | 'delayed' | 'close'

export interface Meta {
  source: string
  sourceUrl: string
  /** when our server got it */
  fetchedAt: string
  /** when the source says the value is from (null if the source does not say) */
  dataAt: string | null
  freshness: Freshness
  currency?: string
  note?: string
}

export interface Envelope<T> {
  data: T
  meta: Meta
}

export function json(status: number, body: unknown, cdnSeconds = 0): Response {
  const cache =
    status === 200 && cdnSeconds > 0
      ? `public, max-age=0, s-maxage=${cdnSeconds}, stale-while-revalidate=${cdnSeconds * 5}`
      : 'no-store'
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache },
  })
}

export class UpstreamError extends Error {
  constructor(
    readonly source: string,
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

/** GET a JSON document with a timeout. Throws UpstreamError on network errors and non-2xx answers. */
export async function fetchJson(source: string, url: string, headers: Record<string, string> = {}, timeoutMs = 8000): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    throw new UpstreamError(source, 0, err instanceof Error && err.name === 'TimeoutError' ? 'no respondió a tiempo' : 'sin conexión')
  }
  if (res.status === 429) throw new UpstreamError(source, 429, 'límite de consultas alcanzado; reintentar en un minuto')
  if (!res.ok) throw new UpstreamError(source, res.status, `respondió ${res.status}`)
  try {
    return await res.json()
  } catch {
    throw new UpstreamError(source, res.status, 'respuesta ilegible')
  }
}

// Small in-memory cache: an instance that serves several requests reuses the answer instead of spending
// the source's rate limit. The CDN cache (s-maxage) does the same across instances.
const memory = new Map<string, { until: number; value: unknown }>()

export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = memory.get(key)
  if (hit && hit.until > Date.now()) return hit.value as T
  const value = await load()
  memory.set(key, { until: Date.now() + ttlSeconds * 1000, value })
  if (memory.size > 200) memory.delete(memory.keys().next().value as string)
  return value
}

/** The cached value if it is still fresh, without loading it. */
export function peek<T>(key: string): T | undefined {
  const hit = memory.get(key)
  return hit && hit.until > Date.now() ? (hit.value as T) : undefined
}

/** Turns any error into the JSON answer the app shows (no stack traces, no secrets). */
export function errorResponse(err: unknown): Response {
  if (err instanceof UpstreamError) {
    console.error(`[upstream] ${err.source}: ${err.status} ${err.message}`)
    return json(502, { error: `${err.source} ${err.message}.`, source: err.source })
  }
  console.error('[internal]', err)
  return json(500, { error: 'Error interno del servidor.' })
}
