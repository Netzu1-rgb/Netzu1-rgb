// End-to-end check against `vite dev` with real sources. Usage: node tests/e2e.mjs (starts its own server)
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const PASSWORD = 'clave-de-prueba-local-e2e'
const env = { ...process.env, APP_PASSWORD: PASSWORD, SESSION_SECRET: 'e2e-'.repeat(10) }
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5199', '--strictPort'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((ok, fail) => {
  server.stdout.on('data', (d) => String(d).includes('5199') && ok())
  setTimeout(() => fail(new Error('vite did not start')), 20000)
})
const base = 'http://localhost:5199'
const browser = await chromium.launch()
const errors = []
let failed = false
const step = (name) => console.log(`· ${name}`)
try {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))

  step('API rejects calls without session')
  const anon = await page.request.get(`${base}/api/crypto/markets`)
  if (anon.status() !== 401) throw new Error(`expected 401, got ${anon.status()}`)

  step('wrong password')
  await page.goto(base)
  await page.getByLabel('Contraseña').fill('incorrecta')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByText('Contraseña incorrecta.').waitFor()

  step('login')
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('heading', { name: 'Mapa de calor' }).waitFor()

  step('heatmap: tiles, hover, period, no stablecoins')
  await page.locator('[role=img][aria-label]').nth(40).waitFor({ timeout: 20000 })
  const tiles = await page.locator('[role=img][aria-label]').count()
  if (tiles < 90) throw new Error(`only ${tiles} tiles`)
  const stableListFailed = await page.getByText('No se pudo cargar la lista de stablecoins').count()
  if (stableListFailed) console.log('  (CoinGecko limitó la consulta de stablecoins: la app lo avisa y muestra todas)')
  else {
    const labels = await page.locator('[role=img][aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
    const stable = labels.filter((l) => /^(Tether|USDC|Dai) [+\-—\d]/.test(l))
    if (stable.length) throw new Error(`stablecoin shown: ${stable.join(', ')}`)
  }
  const unlabeled = await page.locator('[role=img][aria-label]').evaluateAll((els) => els.filter((e) => !e.querySelector('span')).length)
  if (unlabeled > 0) throw new Error(`${unlabeled} tiles too small to show their ticker`)
  await page.getByRole('img', { name: /^Bitcoin [+\-—\d]/ }).hover()
  await page.getByText('Capitalización', { exact: true }).last().waitFor()
  await page.getByRole('button', { name: 'Semana' }).click()
  await page.getByText('≥ +10 %').waitFor()
  await page.getByText('−0,8 %').waitFor()
  await page.screenshot({ path: 'test-results/mapa.png' })

  step('crypto table with source badge')
  await page.getByRole('link', { name: /Cripto/ }).click()
  await page.locator('table.data tbody tr').first().waitFor({ timeout: 20000 })
  const rows = await page.locator('table.data tbody tr').count()
  if (rows < 100) throw new Error(`only ${rows} coins`)
  await page.getByText('Fuente:').first().waitFor()
  await page.screenshot({ path: 'test-results/cripto.png' })

  step('dollar board')
  await page.getByRole('link', { name: /Dólar/ }).click()
  await page.getByText('MEP (bolsa)').waitFor({ timeout: 20000 })

  step('add a crypto buy and see the position priced')
  await page.getByRole('link', { name: /Cartera/ }).click()
  await page.getByRole('button', { name: '+ Operación' }).click()
  await page.getByPlaceholder('Escribí Bitcoin, ETH…').fill('Bitcoin (BTC)')
  await page.getByText('· bitcoin', { exact: true }).waitFor({ timeout: 20000 })
  await page.getByLabel('Cantidad').fill('0,5')
  await page.getByLabel('Precio por unidad').fill('40.000')
  await page.getByText('= 40.000', { exact: true }).waitFor()
  await page.getByLabel('Broker / exchange').fill('Binance')
  await page.getByRole('button', { name: 'Guardar operación' }).click()
  await page.locator('table.data').first().getByText('BTC').first().waitFor()
  await page.waitForFunction(() => !document.body.innerText.includes('sin cotización'), null, { timeout: 20000 })

  step('add a CEDEAR in pesos with automatic MEP')
  await page.getByRole('button', { name: '+ Operación' }).click()
  await page.getByLabel('Tipo de activo').selectOption('cedear')
  await page.getByLabel('Ticker').fill('aapl')
  await page.getByLabel('Fecha').fill('2026-11-28')
  await page.getByLabel('Moneda de la operación').selectOption('ARS')
  await page.getByText(/MEP venta del 2026-11-28/).waitFor({ timeout: 20000 })
  await page.getByLabel('Cantidad').fill('10')
  await page.getByLabel('Precio por unidad').fill('20000')
  await page.getByRole('button', { name: 'Guardar operación' }).click()
  await page.getByText('sin cotización').first().waitFor()

  step('a sale bigger than the holding is refused in the totals and flagged')
  await page.getByRole('button', { name: '+ Operación' }).click()
  await page.locator('select:has(option[value=sell])').selectOption('sell')
  await page.getByPlaceholder('Escribí Bitcoin, ETH…').fill('Bitcoin (BTC)')
  await page.getByText('· bitcoin', { exact: true }).waitFor()
  await page.getByLabel('Cantidad').fill('2')
  await page.getByLabel('Precio por unidad').fill('50000')
  await page.getByRole('button', { name: 'Guardar operación' }).click()
  await page.getByText(/pero en ese momento había 0,5|pero en ese momento había 0.5/).waitFor()

  step('heatmap of my portfolio, since purchase')
  await page.getByRole('link', { name: /Mapa/ }).click()
  await page.getByRole('button', { name: 'Mi cartera' }).click()
  await page.getByRole('button', { name: 'Desde compra' }).click()
  await page.getByRole('button', { name: 'Mi exposición' }).click()
  await page.getByRole('img', { name: /^Bitcoin [+\-—\d]/ }).waitFor()
  await page.getByText(/Sin cotización, no se dibujan: AAPL/).waitFor()
  await page.getByRole('link', { name: /Cartera/ }).click()

  step('ARS display shows the rate in use')
  await page.getByRole('button', { name: 'ARS', exact: true }).click()
  await page.getByText(/^\$ [\d.]+,\d\d · /).waitFor()
  await page.screenshot({ path: 'test-results/cartera.png', fullPage: true })

  step('export, wipe, import')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar archivo' }).click()])
  const file = await download.path()
  const exported = JSON.parse(readFileSync(file, 'utf8'))
  if (exported.transactions.length !== 3) throw new Error('export incomplete')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByText('Todavía no hay operaciones.').waitFor()
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByText('Operaciones (3)').waitFor()

  step('logout')
  await page.getByRole('button', { name: 'Salir' }).click()
  await page.getByLabel('Contraseña').waitFor()

  step('phone width: no horizontal page scroll')
  const phone = await browser.newContext({ viewport: { width: 390, height: 800 } })
  const p2 = await phone.newPage()
  await p2.goto(base)
  await p2.getByLabel('Contraseña').fill(PASSWORD)
  await p2.getByRole('button', { name: 'Entrar' }).click()
  await p2.getByRole('heading', { name: 'Mapa de calor' }).waitFor()
  await p2.locator('[role=img][aria-label]').nth(20).waitFor({ timeout: 20000 })
  const phoneUnlabeled = await p2.locator('[role=img][aria-label]').evaluateAll((els) => els.filter((e) => !e.querySelector('span')).length)
  if (phoneUnlabeled > 0) throw new Error(`phone: ${phoneUnlabeled} tiles without ticker`)
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (overflow > 0) throw new Error(`horizontal overflow ${overflow}px`)
  await p2.screenshot({ path: 'test-results/phone.png' })

  if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`)
  console.log('E2E OK')
} catch (err) {
  failed = true
  console.error('E2E FAILED:', err.message)
} finally {
  await browser.close()
  server.kill()
  process.exit(failed ? 1 : 0)
}
