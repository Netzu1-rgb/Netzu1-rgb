import { useCallback, useEffect, useRef, useState } from 'react'
import type { Envelope } from '../../api/_lib/http'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export const IS_SNAPSHOT = import.meta.env.VITE_SNAPSHOT === '1'

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (IS_SNAPSHOT) {
    const { snapshotApi } = await import('./snapshot')
    try {
      return (await snapshotApi(path)) as T
    } catch (err) {
      throw new ApiError(0, err instanceof Error ? err.message : 'Error')
    }
  }
  let res: Response
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init })
  } catch {
    throw new ApiError(0, 'Sin conexión.')
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  if (res.status === 401 && !path.startsWith('/api/login')) window.dispatchEvent(new Event('terminal:logout'))
  if (!res.ok) throw new ApiError(res.status, body.error ?? `Error ${res.status}`)
  return body as T
}

export interface Live<T> {
  value: Envelope<T> | null
  error: string | null
  loading: boolean
  /** when the app last got a good answer; the value stays on screen if a later refresh fails */
  receivedAt: number | null
  reload: () => void
}

/** Fetches an endpoint and refreshes it every `everySeconds` while the tab is visible. */
export function useLive<T>(path: string | null, everySeconds: number): Live<T> {
  const [value, setValue] = useState<Envelope<T> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [receivedAt, setReceivedAt] = useState<number | null>(null)
  const current = useRef(path)
  current.current = path

  const load = useCallback(async () => {
    if (!path) return
    setLoading(true)
    try {
      const v = await api<Envelope<T>>(path)
      if (current.current !== path) return
      setValue(v)
      setError(null)
      setReceivedAt(Date.now())
    } catch (err) {
      if (current.current === path) setError(err instanceof Error ? err.message : 'Error')
    } finally {
      if (current.current === path) setLoading(false)
    }
  }, [path])

  useEffect(() => {
    setValue(null)
    setError(null)
    void load()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, everySeconds * 1000)
    return () => window.clearInterval(id)
  }, [load, everySeconds])

  return { value, error, loading, receivedAt, reload: () => void load() }
}
