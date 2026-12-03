const nf = (opts: Intl.NumberFormatOptions) => new Intl.NumberFormat('es-AR', opts)

export function money(value: number | null | undefined, currency: 'USD' | 'ARS'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs === 0 || abs >= 1 ? (abs >= 1000 ? 0 : 2) : abs >= 0.01 ? 4 : 8
  return `${currency === 'USD' ? 'US$' : '$'} ${nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)}`
}

export function compact(value: number | null | undefined, currency?: 'USD' | 'ARS'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const s = nf({ notation: 'compact', maximumFractionDigits: 2 }).format(value)
  return currency ? `${currency === 'USD' ? 'US$' : '$'} ${s}` : s
}

export function pct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value > 0 ? '+' : ''}${nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)} %`
}

export function qty(value: number): string {
  return nf({ maximumFractionDigits: 8 }).format(value)
}

export function rate(value: number): string {
  return nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function when(iso: string | null | undefined): string {
  if (!iso) return 'sin fecha'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (Number.isNaN(d.getTime())) return iso
  if (iso.length === 10) return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function changeClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || Math.abs(value) < 0.005) return 'text-slate-400'
  return value > 0 ? 'text-up' : 'text-down'
}

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
