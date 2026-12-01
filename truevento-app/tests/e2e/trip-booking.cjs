// A student books the Full day from the students app and the school confirms it in the management app
// (LOCAL database). Starts the students app on :5175; the management app must be built against the
// local database and served on :5182 with its vercel.json headers. Usage: node tests/e2e/trip-booking.cjs
const { chromium } = require('playwright')
const { execFileSync, spawn } = require('child_process')
const path = require('path')
const env = Object.fromEntries(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd: path.join(__dirname, '..', '..'), stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-d', 'postgres', '-qtAX', '-c', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim()
const run = Date.now().toString(36)
const APP = 'http://127.0.0.1:5175', GEST = 'http://127.0.0.1:5182'
const out = []
const step = (n, ok, x = '') => { out.push(ok); console.log(`${ok ? 'OK  ' : 'FAIL'} ${out.length}. ${n}${x ? ' — ' + x : ''}`) }
;(async () => {
  sql(`insert into school_settings (setup_completed_at) select now() where not exists (select 1 from school_settings where setup_completed_at is not null)`)
  const adm = await fetch(`${env.API_URL}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `tadm.${run}@truevento.com`, password: 'Gestion#2026', email_confirm: true, user_metadata: { pw_v: 2 } }) }).then((r) => r.json())
  sql(`insert into profiles (id, full_name, username, role, active) values ('${adm.id}', 'Admin', 'tadm.${run}', 'admin', true) on conflict (id) do update set role='admin', active=true`)
  const vite = spawn('npx', ['vite', '--port', '5175', '--strictPort', '--host', '127.0.0.1'], { cwd: path.join(__dirname, '..', '..', '..', 'truevento-alumnos'), env: { ...process.env, VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_ANON_KEY: env.ANON_KEY }, stdio: 'ignore' })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(APP)).ok) break } catch {} await new Promise((r) => setTimeout(r, 500)) }
  const b = await chromium.launch(); const bad = []
  const watch = (p, w) => { p.on('pageerror', (e) => bad.push(`${w}: ${e.message}`)); p.on('console', (m) => { if (/Refused|Content Security/.test(m.text())) bad.push(`${w}: ${m.text()}`) }) }
  try {
    // 1. the student books the Full day with 1:30 h of class
    const s = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-AR', deviceScaleFactor: 2 })).newPage(); watch(s, 'alumnos')
    await s.goto(APP); await s.waitForTimeout(1200)
    await s.getByRole('tab', { name: 'Crear cuenta' }).click(); await s.getByLabel('Nombre y apellido').fill(`Ana Trip ${run}`); await s.getByLabel('WhatsApp').fill('+55 88 99999-1234')
    await s.getByText(/Nunca/).first().click().catch(() => {}); await s.getByLabel('Elige un usuario').fill(`anat.${run}`); await s.getByLabel('Elige una contraseña', { exact: true }).fill('Viento#2026')
    await s.locator('input[type=checkbox]').first().check(); await s.getByRole('button', { name: 'Crear mi cuenta' }).click(); await s.getByText('¡Hola,').first().waitFor({ timeout: 15000 })
    await s.getByRole('button', { name: /Pedir/ }).first().click(); await s.waitForTimeout(500)
    await s.getByRole('button', { name: /Full day en la lagoa/ }).click(); await s.waitForTimeout(300)
    await s.screenshot({ path: path.join(__dirname, 'trip-1-elegir.png') })
    await s.getByRole('button', { name: /Siguiente/ }).click(); await s.waitForTimeout(300)
    await s.getByRole('button', { name: '1:30', exact: true }).click().catch(async () => s.getByRole('button', { name: /1:30|1,5/ }).first().click())
    await s.waitForTimeout(500); await s.screenshot({ path: path.join(__dirname, 'trip-2-horas.png') })
    await s.getByRole('button', { name: /Siguiente/ }).click(); await s.waitForTimeout(300)
    await s.getByRole('dialog').locator('input[type=checkbox]').check()
    await s.screenshot({ path: path.join(__dirname, 'trip-3-resumen.png') })
    await s.getByRole('button', { name: 'Enviar pedido' }).click(); await s.getByText('¡Pedido enviado!').waitFor({ timeout: 10000 })
    const req = sql(`select kind || '|' || hours from lessons l join students st on st.id = l.student_id where st.full_name = 'Ana Trip ${run}'`)
    step('el alumno pide el Full day con 1:30 h de clase', req === 'trip|1.50', req)
    await s.getByRole('button', { name: /Listo|Cerrar|Volver/ }).first().click().catch(() => s.keyboard.press('Escape'))
    // 2. the admin confirms it in the management app
    const g = await (await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-AR', deviceScaleFactor: 2 })).newPage(); watch(g, 'gestión')
    await g.goto(GEST); await g.waitForTimeout(1200)
    await g.getByLabel(/Usuario/).first().fill(`tadm.${run}`); await g.getByLabel('Contraseña', { exact: true }).fill('Gestion#2026'); await g.getByRole('button', { name: /Entrar|Ingresar/ }).first().click()
    await g.waitForTimeout(2500); await g.goto(`${GEST}/solicitudes`); await g.waitForTimeout(2500)
    const card = g.locator('article').filter({ hasText: `Ana Trip ${run}` })
    step('la escuela ve el pedido de trip en Solicitudes', await card.getByText('Pedido de trip').count() === 1)
    await card.getByLabel('Precio del trip (acordado)').fill('300'); await card.getByLabel('Horario de salida').fill('09:00')
    await card.getByLabel('Instructor', { exact: true }).selectOption({ label: '+ Nuevo instructor…' })
    await card.getByLabel('Nombre del instructor').fill(`Lucas ${run}`); await card.getByLabel('Pago por hora', { exact: true }).fill('50')
    await card.getByLabel('Precio por hora (alumno)').fill('150'); await g.waitForTimeout(300)
    await card.screenshot({ path: path.join(__dirname, 'trip-4-solicitud.png') })
    await card.getByRole('button', { name: 'Confirmar trip' }).click(); await g.waitForTimeout(2500)
    const part = sql(`select tp.price || '|' || tp.class_hours || '|' || tp.class_rate || '|' || tp.class_pay from trip_participants tp join students st on st.id = tp.student_id where st.full_name = 'Ana Trip ${run}'`)
    step('confirmado: el alumno queda en el trip con su precio y la clase pedida', part === '300.00|1.50|150.00|50.00', part)
    // 3. the student sees it confirmed
    await s.goto(`${APP}/agenda`); await s.waitForTimeout(3000)
    const ag = await s.locator('main').innerText()
    step('el alumno ve el trip confirmado en su agenda', /Full day en la lagoa/.test(ag) && /Sale a las 09:00/.test(ag) && /\+ 1:30 (hs )?de clase/.test(ag), ag.replace(/\s+/g, ' ').slice(0, 120))
    await s.screenshot({ path: path.join(__dirname, 'trip-5-agenda.png') })
    // 4. the school registers the class given during the trip
    const tripId = sql(`select trip_id from trip_participants tp join students st on st.id = tp.student_id where st.full_name = 'Ana Trip ${run}'`)
    await g.goto(`${GEST}/trips/${tripId}`); await g.waitForTimeout(2500)
    await g.getByRole('button', { name: 'Registrar clase' }).click(); await g.waitForTimeout(2500)
    const cls = sql(`select c.hours || '|' || c.total_amount || '|' || c.instructor_pay from classes c join trip_participants tp on tp.class_id = c.id join students st on st.id = tp.student_id where st.full_name = 'Ana Trip ${run}'`)
    step('la escuela registra la clase del trip (entra en la liquidación del instructor)', cls === '1.50|225.00|75.00', cls)
    const txt = await g.locator('main').innerText()
    step('el trip muestra al alumno con su precio y la clase registrada', /Clase registrada/.test(txt) && new RegExp(`Ana Trip ${run}\\s*R\\$\\s*300,00`).test(txt))
    await g.screenshot({ path: path.join(__dirname, 'trip-6-gestion.png'), fullPage: true })
    step('sin errores ni bloqueos', bad.length === 0, bad.join(' | '))
  } catch (e) {
    step('se detuvo', false, e.message.split('\n')[0])
  } finally { await b.close(); vite.kill() }
  console.log(out.every(Boolean) ? `\nTRIP OK (${out.length} pasos)` : '\nTRIP FAIL'); process.exit(out.every(Boolean) ? 0 : 1)
})()
