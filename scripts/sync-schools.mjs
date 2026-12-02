// Copies /schools (each school's settings, brand files and the build step) into both apps,
// since each app is uploaded to Vercel on its own. Run after changing anything in /schools.
// Usage: node scripts/sync-schools.mjs [--check]
import { cpSync, rmSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
const apps = ['truevento-alumnos', 'truevento-app']
const check = process.argv.includes('--check')
const list = (d, base = d) => readdirSync(d).flatMap((f) => statSync(join(d, f)).isDirectory() ? list(join(d, f), base) : [join(d, f).slice(base.length + 1)])
let stale = 0
for (const app of apps) {
  const dest = join(root, app, 'schools')
  if (!check) {
    rmSync(dest, { recursive: true, force: true })
    cpSync(join(root, 'schools'), dest, { recursive: true })
    console.log(`schools/ -> ${app}/schools`)
    continue
  }
  let theirs = []
  try { theirs = list(dest) } catch { /* missing */ }
  for (const f of new Set([...list(join(root, 'schools')), ...theirs])) {
    let same = false
    try { same = readFileSync(join(root, 'schools', f)).equals(readFileSync(join(dest, f))) } catch { /* one side missing */ }
    if (!same) { stale++; console.log(`${app}/schools/${f} out of date`) }
  }
}
if (check) {
  console.log(stale ? `${stale} file(s) out of date: run node scripts/sync-schools.mjs` : 'schools in sync')
  process.exit(stale ? 1 : 0)
}
