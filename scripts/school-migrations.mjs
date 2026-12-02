// The database for another school: Truevento's migrations with that school's time zone, name
// and trip title. Each school has its own Supabase project, set up once from these files.
// Usage: node scripts/school-migrations.mjs <slug>
//   -> build/schools/<slug>/migrations/*.sql   (for `supabase db push`)
//   -> build/schools/<slug>/todo.sql           (everything in one file, for the SQL Editor)
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const slug = process.argv[2]
if (!slug) { console.error('Usage: node scripts/school-migrations.mjs <slug>'); process.exit(1) }
const cfg = JSON.parse(readFileSync(join(root, 'schools', slug, 'school.json'), 'utf8'))
const quote = (s) => `'${String(s).replace(/'/g, "''")}'`

const src = join(root, 'truevento-app', 'supabase', 'migrations')
const out = join(root, 'build', 'schools', slug)
rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'migrations'), { recursive: true })

const all = []
for (const f of readdirSync(src).filter((f) => f.endsWith('.sql')).sort()) {
  let sql = readFileSync(join(src, f), 'utf8')
  sql = sql
    .replaceAll("'America/Fortaleza'", quote(cfg.timezone))
    .replaceAll("default 'Full day en la lagoa'", `default ${quote(cfg.trip.name.es)}`)
    .replaceAll("'TRUEVENTO'", quote(cfg.name))
  writeFileSync(join(out, 'migrations', f), sql)
  all.push(`-- ===== ${f} =====\n${sql}`)
}
writeFileSync(join(out, 'todo.sql'), all.join('\n\n'))
console.log(`${all.length} migrations for ${cfg.fullName} (${cfg.timezone}) in build/schools/${slug}/`)
