// The portfolio lives only in this browser (localStorage). Export/import a JSON file to keep a copy or move it.
import { emptyStore, storeSchema, type Store } from './portfolio'

const KEY = 'terminal.portfolio.v1'

export function loadStore(): { store: Store; error: string | null } {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return { store: emptyStore(), error: 'El navegador no deja guardar datos (¿modo incógnito?). Lo que cargues se pierde al cerrar.' }
  }
  if (!raw) return { store: emptyStore(), error: null }
  const parsed = parseStore(raw)
  if (parsed.ok) return { store: parsed.store, error: null }
  return { store: emptyStore(), error: `Los datos guardados no son válidos (${parsed.error}). No se borraron: importá tu último archivo.` }
}

export function saveStore(store: Store): string | null {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
    return null
  } catch {
    return 'No se pudo guardar en este navegador. Exportá un archivo para no perder los cambios.'
  }
}

export function parseStore(text: string): { ok: true; store: Store } | { ok: false; error: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'no es un archivo JSON' }
  }
  const r = storeSchema.safeParse(data)
  if (!r.success) {
    const first = r.error.issues[0]
    return { ok: false, error: `${first.path.join('.') || 'archivo'}: ${first.message}` }
  }
  const ids = new Set(r.data.portfolios.map((p) => p.id))
  const orphan = r.data.transactions.find((t) => !ids.has(t.portfolioId))
  if (orphan) return { ok: false, error: `la operación ${orphan.id} es de una cartera que no existe` }
  return { ok: true, store: r.data }
}

export function exportFileName(now = new Date()): string {
  return `cartera-${now.toISOString().slice(0, 10)}.json`
}
