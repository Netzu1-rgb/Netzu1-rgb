// The large notice after the password-rules update (LOCAL database; app on :5181 and management on :5182,
// both built against it). Usage: node tests/security/password-update-notice.cjs
const { chromium, devices } = require('playwright')
const { execFileSync } = require('child_process')
const env = Object.fromEntries(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd: '/home/user/Netzu1-rgb/truevento-app', stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const run = Date.now().toString(36)
const H = { apikey: env.ANON_KEY, 'Content-Type': 'application/json' }
const post = (p, b, tok) => fetch(env.API_URL + p, { method: 'POST', headers: { ...H, Authorization: `Bearer ${tok || env.ANON_KEY}` }, body: JSON.stringify(b) }).then((r) => r.json())
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-d', 'postgres', '-qtAX', '-c', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim()
// an account made before the update: old password, no mark
async function oldAccount(user, pass) {
  const s = await post('/auth/v1/signup', { email: `${user}@truevento.com`, password: pass, data: { username: user } })
  await post('/rest/v1/rpc/register_student', { p_full_name: 'Vieja Cuenta', p_phone: '+55 88 99999-1234', p_weight: null, p_experience: null }, s.access_token)
  return s
}
const ctx = (b) => b.newContext({ ...devices['iPhone 14'], userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36', locale: 'es-AR', deviceScaleFactor: 2 })
const notice = (p) => p.getByRole('dialog', { name: 'Protege tu cuenta con una contraseña nueva' })
;(async () => {
  const b = await chromium.launch(); const out = []
  // 1. already signed in from before the update (the session is in the phone)
  const sess = await oldAccount(`vieja.${run}`, 'viento12')
  const c1 = await ctx(b)
  await c1.addInitScript((s) => { if (!localStorage.getItem('truevento-alumnos-auth')) localStorage.setItem('truevento-alumnos-auth', JSON.stringify(s)) }, sess)
  const p = await c1.newPage(); await p.goto('http://127.0.0.1:5181/'); await p.waitForTimeout(3500)
  out.push(['ya tenía la sesión abierta: ve el cartel grande', await notice(p).count() === 1])
  await p.screenshot({ path: __dirname + '/pwp-1.png' })
  await p.getByLabel('Nueva contraseña', { exact: true }).fill('Kite#2027'); await p.getByLabel('Repite la contraseña', { exact: true }).fill('Kite#2027'); await p.waitForTimeout(200)
  await p.screenshot({ path: __dirname + '/pwp-2.png' })
  await p.getByRole('button', { name: 'Guardar mi nueva contraseña' }).click(); await p.waitForTimeout(1500)
  out.push(['cambia la contraseña y el cartel se va', await notice(p).count() === 0 && await p.getByText('¡Listo! Tu cuenta ya tiene una contraseña segura.').count() > 0])
  await p.reload(); await p.waitForTimeout(3000)
  out.push(['no vuelve a aparecer', await notice(p).count() === 0])
  // 2. signs in typing a password that already follows the rules: no notice
  await oldAccount(`buena.${run}`, 'Kite#2026x')
  const q = await (await ctx(b)).newPage(); await q.goto('http://127.0.0.1:5181/'); await q.waitForTimeout(1200)
  await q.getByLabel('Usuario').fill(`buena.${run}`); await q.getByLabel('Contraseña', { exact: true }).fill('Kite#2026x'); await q.getByRole('button', { name: 'Entrar', exact: true }).click()
  await q.waitForTimeout(4000)
  out.push(['entra con una contraseña que ya cumple: sin cartel', await notice(q).count() === 0])
  // 3. "not now": gone until tomorrow
  const s3 = await oldAccount(`tarde.${run}`, 'viento12')
  const c3 = await ctx(b); await c3.addInitScript((s) => { if (!localStorage.getItem('truevento-alumnos-auth')) localStorage.setItem('truevento-alumnos-auth', JSON.stringify(s)) }, s3)
  const r = await c3.newPage(); await r.goto('http://127.0.0.1:5181/'); await r.waitForTimeout(3500)
  await r.getByRole('button', { name: 'Ahora no, recordármelo mañana' }).click(); await r.reload(); await r.waitForTimeout(3500)
  out.push(['"Ahora no": no aparece hasta mañana', await notice(r).count() === 0])
  // 4. management app: the same notice for an admin with an old password
  const adm = await fetch(`${env.API_URL}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `gadm.${run}@truevento.com`, password: 'gestion12', email_confirm: true }) }).then((x) => x.json())
  sql(`insert into profiles (id, full_name, username, role, active) values ('${adm.id}', 'Admin', 'gadm.${run}', 'admin', true) on conflict (id) do update set role='admin', active=true`)
  const g = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage()
  await g.goto('http://127.0.0.1:5182/'); await g.waitForTimeout(1500); await g.getByLabel(/Usuario/).first().fill(`gadm.${run}`); await g.getByLabel('Contraseña', { exact: true }).fill('gestion12'); await g.getByRole('button', { name: /Entrar|Ingresar/ }).first().click()
  await g.waitForTimeout(4000)
  out.push(['gestión: también muestra el cartel', await g.getByRole('dialog', { name: 'Protegé tu cuenta con una contraseña nueva' }).count() === 1])
  await g.screenshot({ path: __dirname + '/pwp-gestion.png' })
  console.log(out.map(([n, v]) => (v ? 'OK   ' : 'FAIL ') + n).join('\n'))
  await b.close()
})().catch((e) => { console.error('stopped:', e.message.split('\n')[0]); process.exit(1) })
