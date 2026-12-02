// Starts a new school: schools/<slug>/ with its settings to fill in and, for now, Truevento's
// logos (to replace). Usage: node scripts/new-school.mjs <slug>
// Then: edit schools/<slug>/school.json and brand/, run node scripts/sync-schools.mjs,
// and follow NUEVA-ESCUELA.md.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const slug = process.argv[2]
if (!slug || !/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) {
  console.error('Usage: node scripts/new-school.mjs <slug>   (lowercase letters, digits and -, e.g. "kite-bahia")')
  process.exit(1)
}
const dir = join(root, 'schools', slug)
if (existsSync(dir)) { console.error(`schools/${slug} already exists`); process.exit(1) }

const base = JSON.parse(readFileSync(join(root, 'schools', 'truevento', 'school.json'), 'utf8'))
const TODO = 'CAMBIAR'
const cfg = {
  ...base,
  slug,
  name: TODO, fullName: TODO, appName: TODO,
  storagePrefix: slug,
  urls: { web: `https://${TODO}`, students: `https://${TODO}`, management: `https://${TODO}` },
  usernameDomain: TODO, whatsapp: TODO, email: TODO,
  address: TODO,
  spot: { name: TODO, lat: 0, lon: 0 },
}
cpSync(join(root, 'schools', 'truevento', 'brand'), join(dir, 'brand'), { recursive: true })
writeFileSync(join(dir, 'school.json'), JSON.stringify(cfg, null, 2) + '\n')
console.log(`schools/${slug}/ created. Fill every "${TODO}" in school.json (the build stops while one is left),
replace the logos in schools/${slug}/brand/, then run: node scripts/sync-schools.mjs`)
