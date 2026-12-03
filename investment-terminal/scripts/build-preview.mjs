// Builds the one-file preview page (for a Claude artifact) with a snapshot of real data taken now.
// Usage: node scripts/build-preview.mjs <output.html> [portfolio.json]
// The optional portfolio file is embedded only in the output page (keep that page private; never commit it).
import { spawn, execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const out = process.argv[2]
if (!out) throw new Error('usage: node scripts/build-preview.mjs <output.html>')
const portfolioFile = process.argv[3]
const preload = portfolioFile ? JSON.stringify(JSON.parse(readFileSync(portfolioFile, 'utf8'))).replace(/</g, '\\u003c') : null
const SNAP = 'src/snapshot/data.json'
const placeholder = readFileSync(SNAP, 'utf8')

const PASSWORD = 'preview-' + Math.random().toString(36).slice(2) + 'xxxxxxxx'
const env = { ...process.env, APP_PASSWORD: PASSWORD, SESSION_SECRET: 'preview-secret-'.repeat(4) }
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5197', '--strictPort'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
try {
  await new Promise((ok, fail) => {
    server.stdout.on('data', (d) => String(d).includes('5197') && ok())
    setTimeout(() => fail(new Error('vite did not start')), 20000)
  })
  const base = 'http://localhost:5197'
  const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const get = async (p) => {
    const r = await fetch(base + p, { headers: { cookie } })
    if (!r.ok) throw new Error(`${p}: ${r.status} ${await r.text()}`)
    return r.json()
  }
  const markets = await get('/api/crypto/markets')
  if (markets.data.some((c) => c.stable === null)) throw new Error('stablecoin list missing (rate limit?) — retry in a minute')
  for (const c of markets.data) c.image = null // the preview page cannot load outside images
  const global = await get('/api/crypto/global')
  const fx = await get('/api/fx')
  const hist = await (await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa')).json()
  const mep = hist.slice(-500).map((r) => ({ fecha: r.fecha, venta: r.venta }))
  const lists = [
    ['cedear', 'live/arg_cedears', 'ARS'],
    ['stock_ar', 'live/arg_stocks', 'ARS'],
    ['stock_us', 'live/usa_stocks', 'USD'],
    ['stock_us', 'live/usa_adrs', 'USD'],
  ]
  const rows = []
  let quotesAt = null
  for (const [market, path, currency] of lists) {
    const r = await fetch(`https://data912.com/${path}`)
    if (!r.ok) throw new Error(`data912 ${path}: ${r.status}`)
    quotesAt ??= r.headers.get('last-modified') ? new Date(r.headers.get('last-modified')).toISOString() : null
    for (const x of await r.json())
      if (x.c > 0) rows.push({ market, symbol: String(x.symbol).toUpperCase(), price: x.c, currency, changePct: x.pct_change ?? null, volume: null })
  }
  const names = (await get('/api/fci')).data.map((f) => f.name)
  const fundRows = []
  for (let i = 0; i < names.length; i += 30) fundRows.push(...Object.values((await get('/api/fci?names=' + encodeURIComponent(names.slice(i, i + 30).join('|')))).data))
  // detail pages of the preloaded portfolio's assets (history + description)
  const details = {}
  if (preload) {
    for (const t of JSON.parse(readFileSync(portfolioFile, 'utf8')).transactions) {
      const key = t.assetClass === 'crypto' ? `crypto:${t.coingeckoId}` : `${t.assetClass}:${t.symbol.trim().toUpperCase()}`
      if (details[key] || !/^(cedear|stock_ar|stock_us|etf|crypto):/.test(key)) continue
      const q = encodeURIComponent(key)
      details[key] = {
        history: await get(`/api/asset/history?key=${q}`).catch((e) => ({ error: String(e.message) })),
        profile: await get(`/api/asset/profile?key=${q}&name=${encodeURIComponent(t.name ?? t.symbol)}`).catch((e) => ({ error: String(e.message) })),
      }
    }
  }
  const takenAt = new Date().toISOString()
  writeFileSync(SNAP, JSON.stringify({ takenAt, markets, global, fx, mep, quotes: { at: quotesAt, rows }, funds: fundRows, assets: details }))
  server.kill()

  const dist = mkdtempSync(join(tmpdir(), 'preview-'))
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', dist, '--emptyOutDir'], {
    env: { ...process.env, VITE_SNAPSHOT: '1', VITE_SNAPSHOT_AT: takenAt },
    stdio: 'inherit',
  })
  const assets = readdirSync(join(dist, 'assets'))
  const js = assets.filter((f) => f.endsWith('.js'))
  if (js.length !== 1) throw new Error(`expected one JS file, got ${js}`)
  const css = assets.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n')
  const script = readFileSync(join(dist, 'assets', js[0]), 'utf8').replace(/<\/script/gi, '<\\/script')
  const page = `<meta charset="utf-8">
<title>Terminal de inversiones</title>
<meta name="robots" content="noindex">
<style>${css}</style>
<div id="root"></div>
${preload ? `<script type="application/json" id="preload-portfolio">${preload}</script>\n` : ''}<script type="module">${script}</script>
`
  writeFileSync(out, page)
  rmSync(dist, { recursive: true })
  console.log(`preview written: ${out} (${Math.round(page.length / 1024)} KB, data from ${takenAt})`)
} finally {
  server.kill()
  writeFileSync(SNAP, placeholder)
}
