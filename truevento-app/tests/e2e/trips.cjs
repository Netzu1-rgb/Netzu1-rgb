// Trips in the management app, end to end (LOCAL database; the app built against it and served on :5182
// with its vercel.json headers). Usage: node tests/e2e/trips.cjs
const { chromium } = require('playwright')
const { execFileSync } = require('child_process')
const env = Object.fromEntries(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd: '/home/user/Netzu1-rgb/truevento-app', stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-d', 'postgres', '-qtAX', '-c', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim()
const run = Date.now().toString(36)
const BASE = 'http://127.0.0.1:5182'
;(async () => {
  sql(`insert into school_settings (setup_completed_at) select now() where not exists (select 1 from school_settings where setup_completed_at is not null)`)
  sql(`insert into students (full_name, hourly_rate) values ('Ana Trip ${run}', 150), ('Beto Trip ${run}', 140)`)
  sql(`insert into instructors (full_name, kind, owner_slot, hourly_pay) select 'Victoria Dueña', 'owner', 1, 0 where not exists (select 1 from instructors where owner_slot = 1)`)
  const adm = await fetch(`${env.API_URL}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `trip.${run}@truevento.com`, password: 'Gestion#2026', email_confirm: true, user_metadata: { pw_v: 2 } }) }).then((r) => r.json())
  sql(`insert into profiles (id, full_name, username, role, active) values ('${adm.id}', 'Admin', 'trip.${run}', 'admin', true) on conflict (id) do update set role='admin', active=true`)
  const b = await chromium.launch(); const out = []; const bad = []
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-AR', deviceScaleFactor: 2 })).newPage()
  p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (/Refused|Content Security/.test(m.text())) bad.push(m.text()) })
  await p.goto(BASE); await p.waitForTimeout(1200)
  await p.getByLabel(/Usuario/).first().fill(`trip.${run}`); await p.getByLabel('Contraseña', { exact: true }).fill('Gestion#2026'); await p.getByRole('button', { name: /Entrar|Ingresar/ }).first().click()
  await p.waitForTimeout(3000)
  // a new trip
  await p.goto(`${BASE}/trips`); await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Nuevo trip' }).click(); await p.getByLabel('Fecha').fill('2026-11-20')
  await p.getByRole('button', { name: 'Crear trip' }).click(); await p.waitForURL(/\/trips\/.+/); await p.waitForTimeout(1500)
  out.push(['crea el trip', await p.getByRole('heading', { name: 'Full day en la lagoa' }).count() === 1])
  // two students, each with their own price
  const addStudent = async (name, price) => { await p.getByLabel('Alumno').first().selectOption({ label: name }); await p.getByLabel('Pagó por el trip').fill(price); await p.getByRole('button', { name: 'Agregar', exact: true }).first().click(); await p.waitForTimeout(900) }
  await addStudent(`Ana Trip ${run}`, '300'); await addStudent(`Beto Trip ${run}`, '250')
  // expenses: driver and food
  const addExpense = async (kind, name, amount) => { await p.getByLabel('Tipo').selectOption({ label: kind }); await p.getByLabel(kind === 'Conductor' ? 'Conductor' : kind === 'Comida' ? 'Lugar' : 'Concepto').fill(name); await p.getByLabel('Monto').fill(amount); await p.getByRole('button', { name: 'Agregar', exact: true }).nth(1).click(); await p.waitForTimeout(900) }
  await addExpense('Conductor', `João ${run}`, '200'); await addExpense('Comida', 'Barraca do Zé', '120')
  // a class during the trip, with a NEW instructor
  await p.getByLabel('Alumno').nth(1).selectOption({ label: `Ana Trip ${run}` })
  await p.getByLabel('Instructor', { exact: true }).selectOption({ label: '+ Nuevo instructor…' })
  await p.getByLabel('Nombre del instructor').fill(`Lucas ${run}`); await p.getByLabel('Pago por hora', { exact: true }).fill('50')
  await p.getByLabel('Horas').fill('2'); await p.waitForTimeout(300)
  await p.getByRole('button', { name: 'Agregar clase del trip' }).click(); await p.waitForTimeout(2000)
  const txt = await p.locator('main').innerText()
  out.push(['cobrado del trip R$ 550', /Cobrado del trip\s*R\$\s*550,00/i.test(txt)])
  out.push(['gastos R$ 320 (conductor 200 + comida 120)', /Gastos\s*R\$\s*320,00/i.test(txt)])
  out.push(['clase del trip: 2 hs, alumno paga 300, instructor 100', /Ana Trip[\s\S]*Lucas[\s\S]*R\$\s*300,00[\s\S]*instructor R\$\s*100,00/.test(txt)])
  out.push(['le quedó a la escuela R$ 430 (230 del trip + 200 de la clase)', /Le quedó a la escuela\s*R\$\s*430,00/i.test(txt)])
  out.push(['el instructor nuevo quedó guardado', sql(`select count(*) from instructors where full_name = 'Lucas ${run}' and hourly_pay = 50`) === '1'])
  await p.screenshot({ path: __dirname + '/trip-detail.png', fullPage: true })
  // history by name
  await p.goto(`${BASE}/trips`); await p.waitForTimeout(1500); await p.getByRole('tab', { name: 'Pagos por nombre' }).click(); await p.waitForTimeout(1200)
  out.push(['historial por nombre: el conductor con lo que se le pagó', /João [\s\S]*R\$\s*200,00/.test(await p.locator('main').innerText())])
  // the school's summary counts the trip
  await p.goto(`${BASE}/`); await p.getByRole('button', { name: 'Año', exact: true }).click(); await p.waitForTimeout(2500)
  const dash = await p.locator('main').innerText()
  // every trip of the year that is not cancelled (earlier runs may have left some on this local database)
  const expected = Number(sql(`select coalesce((select sum(price) from trip_participants tp join trips t on t.id = tp.trip_id where t.status <> 'cancelled' and t.trip_date between '2026-01-01' and '2026-12-31'), 0) - coalesce((select sum(amount) from trip_expenses te join trips t on t.id = te.trip_id where t.status <> 'cancelled' and t.trip_date between '2026-01-01' and '2026-12-31'), 0)`))
  const shown = (/Trips\s*R\$\s*([\d.]+,\d{2})/i.exec(dash) || [])[1]
  out.push([`resumen: tarjeta de trips con la ganancia de los trips del año (R$ ${expected})`, Boolean(shown) && Number(shown.replace(/\./g, '').replace(',', '.')) === expected])
  await p.screenshot({ path: __dirname + '/trip-dashboard.png' })
  out.push(['sin errores ni bloqueos', bad.length === 0])
  console.log(out.map(([n, v]) => (v ? 'OK   ' : 'FAIL ') + n).join('\n')); if (bad.length) console.log(bad.join('\n'))
  await b.close()
})().catch((e) => { console.error('stopped:', e.message.split('\n')[0]); process.exit(1) })
