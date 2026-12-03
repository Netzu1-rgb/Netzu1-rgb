// Statistics of a daily price series. They describe the past; none of them is a forecast.

export interface Check {
  label: string
  ok: boolean
  points: number
}

export interface Stats {
  points: number
  last: number
  lastDate: string
  returns: { m1: number | null; m3: number | null; m6: number | null; y1: number | null }
  /** annualized standard deviation of daily log returns over the last year, in % */
  volPct: number | null
  /** worst fall from a previous peak within the last year, in % (negative) */
  maxDrawdownPct: number | null
  ma50: number | null
  ma200: number | null
  high1y: number
  fromHighPct: number
  /** 1–10: how the price has been doing (trend). Not whether it is a good buy. */
  trend: { score: number; checks: Check[] } | null
  /** 1–10 from the volatility: 1 calm, 10 extremely volatile */
  risk: number | null
  /** ±1 standard deviation over a year: about 2 of 3 years ended inside it in the past */
  typicalYear: { down: number; up: number } | null
}

const RISK_STEPS = [10, 15, 20, 25, 30, 40, 50, 65, 85]

export function riskScore(volPct: number): number {
  return 1 + RISK_STEPS.filter((t) => volPct > t).length
}

const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

export function computeStats(dates: string[], close: number[], periodsPerYear: number): Stats | null {
  const n = close.length
  if (n < 2 || dates.length !== n) return null
  const last = close[n - 1]
  const back = (months: number) => {
    const k = Math.round((periodsPerYear * months) / 12)
    return n > k ? (last / close[n - 1 - k] - 1) * 100 : null
  }
  const year = close.slice(-(periodsPerYear + 1))

  let volPct: number | null = null
  if (year.length >= 61) {
    const r = year.slice(1).map((p, i) => Math.log(p / year[i]))
    const m = avg(r)
    const sd = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1))
    volPct = sd * Math.sqrt(periodsPerYear) * 100
  }

  let peak = year[0]
  let dd = 0
  for (const p of year) {
    peak = Math.max(peak, p)
    dd = Math.min(dd, p / peak - 1)
  }
  const high1y = Math.max(...year)
  const ma = (k: number) => (n >= k ? avg(close.slice(-k)) : null)
  const ma50 = ma(50)
  const ma200 = ma(200)
  const returns = { m1: back(1), m3: back(3), m6: back(6), y1: back(12) }
  const fromHighPct = (last / high1y - 1) * 100

  let trend: Stats['trend'] = null
  if (ma50 !== null && ma200 !== null && returns.m6 !== null && returns.m3 !== null && returns.m1 !== null) {
    const checks: Check[] = [
      { label: 'Precio arriba de su promedio de 200 ruedas', ok: last > ma200, points: 3 },
      { label: 'Promedio de 50 ruedas arriba del de 200', ok: ma50 > ma200, points: 2 },
      { label: 'Sube en los últimos 6 meses', ok: returns.m6 > 0, points: 2 },
      { label: 'Sube en los últimos 3 meses', ok: returns.m3 > 0, points: 1 },
      { label: 'Sube en el último mes', ok: returns.m1 > 0, points: 1 },
      { label: 'A menos de 10 % de su máximo del año', ok: fromHighPct > -10, points: 1 },
    ]
    trend = { score: Math.max(1, checks.reduce((s, c) => s + (c.ok ? c.points : 0), 0)), checks }
  }

  return {
    points: n,
    last,
    lastDate: dates[n - 1],
    returns,
    volPct,
    maxDrawdownPct: year.length >= 61 ? dd * 100 : null,
    ma50,
    ma200,
    high1y,
    fromHighPct,
    trend,
    risk: volPct === null ? null : riskScore(volPct),
    typicalYear: volPct === null ? null : { down: (Math.exp(-volPct / 100) - 1) * 100, up: (Math.exp(volPct / 100) - 1) * 100 },
  }
}

export type TrendBucket = 'pos' | 'neu' | 'neg'
export const TREND_LABEL: Record<TrendBucket, string> = { pos: 'Positiva', neu: 'Neutra', neg: 'Negativa' }

/** 6–10 positive, 4–5 neutral, 1–3 negative. */
export function trendBucket(score: number): TrendBucket {
  return score >= 6 ? 'pos' : score >= 4 ? 'neu' : 'neg'
}
