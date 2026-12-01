// Password recovery against the LOCAL database (cd truevento-app && npx supabase start): only admins
// create codes, weak passwords and wrong codes are refused, the new password works with the real
// sign-in, the old one and the old sessions stop working, codes are single use and stored hashed.
// Usage: node tests/security/password-recovery.cjs
const { execFileSync } = require('child_process')
const env = Object.fromEntries(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { cwd: '/home/user/Netzu1-rgb/truevento-app', stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-d', 'postgres', '-qtAX', '-c', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim()
const H = { apikey: env.ANON_KEY, 'Content-Type': 'application/json' }
const post = (p, b, tok) => fetch(env.API_URL + p, { method: 'POST', headers: { ...H, Authorization: `Bearer ${tok || env.ANON_KEY}` }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
const run = Date.now().toString(36)
;(async () => {
  // a student account (as the app creates it) and an admin
  const stu = await post('/auth/v1/signup', { email: `rec.${run}@truevento.com`, password: 'Viejo2026!', data: { username: `rec.${run}` } })
  const sTok = stu.body.access_token
  await post('/rest/v1/rpc/register_student', { p_full_name: 'Recupera Prueba', p_phone: '+55 88 99999-1234', p_weight: null, p_experience: null }, sTok)
  const studentId = sql(`select student_id from profiles where username = 'rec.${run}'`)
  const adm = await fetch(`${env.API_URL}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `radm.${run}@truevento.com`, password: 'Gestion2026', email_confirm: true }) }).then((r) => r.json())
  sql(`insert into profiles (id, full_name, username, role, active) values ('${adm.id}', 'Adm', 'radm.${run}', 'admin', true) on conflict (id) do update set role='admin', active=true`)
  const aTok = (await post('/auth/v1/token?grant_type=password', { email: `radm.${run}@truevento.com`, password: 'Gestion2026' })).body.access_token
  const out = []
  // the student cannot create codes; the admin can
  out.push(['alumno no puede crear códigos', (await post('/rest/v1/rpc/create_password_reset', { p_student: studentId }, sTok)).status >= 400])
  const made = await post('/rest/v1/rpc/create_password_reset', { p_student: studentId }, aTok)
  out.push(['admin crea código', made.status === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(made.body.code)])
  const code = made.body.code
  out.push(['contraseña débil rechazada', /requisitos/.test((await post('/rest/v1/rpc/reset_password_with_code', { p_username: `rec.${run}`, p_code: code, p_password: 'debil123' })).body.error ?? '')])
  out.push(['código equivocado rechazado', /no son válidos/.test((await post('/rest/v1/rpc/reset_password_with_code', { p_username: `rec.${run}`, p_code: 'AAAA-BBBB', p_password: 'Nueva2026!' })).body.error ?? '')])
  out.push(['otro usuario con ese código rechazado', /no son válidos/.test((await post('/rest/v1/rpc/reset_password_with_code', { p_username: `radm.${run}`, p_code: code, p_password: 'Nueva2026!' })).body.error ?? '')])
  const ok = await post('/rest/v1/rpc/reset_password_with_code', { p_username: `REC.${run} `, p_code: code.toLowerCase().replace('-', ' '), p_password: 'Nueva2026!' })
  out.push(['código correcto (sin importar mayúsculas/espacios)', ok.body?.ok === true])
  out.push(['entra con la contraseña nueva (sistema real de login)', (await post('/auth/v1/token?grant_type=password', { email: `rec.${run}@truevento.com`, password: 'Nueva2026!' })).status === 200])
  out.push(['la contraseña vieja ya no sirve', (await post('/auth/v1/token?grant_type=password', { email: `rec.${run}@truevento.com`, password: 'Viejo2026!' })).status === 400])
  out.push(['la sesión vieja quedó cerrada', (await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: stu.body.refresh_token })).status >= 400])
  out.push(['el código no se puede usar dos veces', /no son válidos/.test((await post('/rest/v1/rpc/reset_password_with_code', { p_username: `rec.${run}`, p_code: code, p_password: 'Otra2026!' })).body.error ?? '')])
  out.push(['los códigos no se guardan en claro', sql(`select count(*) from private.password_resets where code_hash like '%${code.replace('-', '')}%'`) === '0'])
  console.log(out.map(([n, v]) => (v ? 'OK   ' : 'FAIL ') + n).join('\n'))
})().catch((e) => console.error('stopped', e.message))
