// One copy of the apps per school: everything that belongs to a school (its name, logo, icons,
// WhatsApp, wind spot, time zone, trip name...) lives in schools/<slug>/. The school is chosen at
// build time with VITE_SCHOOL (default "truevento"); its brand files replace the app's own.
//
// The canonical copy of this folder is /schools at the repository root; `node scripts/sync-schools.mjs`
// copies it into each app (each app is uploaded to Vercel on its own).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

import type { SchoolConfig } from './types'
export type { SchoolConfig }

const REQUIRED: string[] = ['slug', 'name', 'fullName', 'appName', 'storagePrefix', 'urls.web', 'urls.students', 'urls.management',
  'usernameDomain', 'whatsapp', 'email', 'timezone', 'region.es', 'address', 'spot.name', 'spot.lat', 'spot.lon', 'trip.name.es', 'theme.background']

/** The school's settings, checked: a missing field stops the build with a clear message. */
export function loadSchool(appDir: string, slug = process.env.VITE_SCHOOL || 'truevento'): SchoolConfig {
  const file = join(appDir, 'schools', slug, 'school.json')
  if (!existsSync(file)) throw new Error(`School "${slug}" not found: ${file} (VITE_SCHOOL)`)
  const cfg = JSON.parse(readFileSync(file, 'utf8')) as SchoolConfig
  const missing = REQUIRED.filter((p) => p.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], cfg) == null)
  if (missing.length) throw new Error(`schools/${slug}/school.json is missing: ${missing.join(', ')}`)
  const todo = REQUIRED.filter((p) => String(p.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], cfg)).includes('CAMBIAR'))
  if (todo.length) throw new Error(`schools/${slug}/school.json: fill in ${todo.join(', ')} (still "CAMBIAR")`)
  if (cfg.spot.lat === 0 && cfg.spot.lon === 0) throw new Error(`schools/${slug}/school.json: spot.lat / spot.lon are the beach's coordinates`)
  try { new Intl.DateTimeFormat('en', { timeZone: cfg.timezone }) } catch { throw new Error(`schools/${slug}/school.json: unknown timezone "${cfg.timezone}"`) }
  if (cfg.slug !== slug) throw new Error(`schools/${slug}/school.json: "slug" must be "${slug}"`)
  return cfg
}

/** {{school.name}}, {{school.urls.students}}... in a text, from the settings. */
export function fillSchool(text: string, cfg: SchoolConfig): string {
  // also {{school.studentsHost}}: the students app's address without https:// (app.truevento.com)
  const all = { ...cfg, studentsHost: new URL(cfg.urls.students).host }
  return text.replace(/\{\{school\.([a-zA-Z.]+)\}\}/g, (m, path: string) => {
    const v = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], all)
    return v == null ? m : String(v)
  })
}

/** public/ with the school's brand files on top, and {{school.*}} filled in its html and js files. */
function mergedPublic(appDir: string, cfg: SchoolConfig): string {
  const out = join(appDir, 'node_modules', '.school-public', cfg.slug)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  cpSync(join(appDir, 'public'), out, { recursive: true })
  const brand = join(appDir, 'schools', cfg.slug, 'brand')
  if (existsSync(brand)) cpSync(brand, out, { recursive: true })
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(html|js)$/.test(f)) writeFileSync(p, fillSchool(readFileSync(p, 'utf8'), cfg))
    }
  }
  walk(out)
  return out
}

export function schoolPlugin(appDir: string, cfg: SchoolConfig): Plugin[] {
  const theme = existsSync(join(appDir, 'schools', cfg.slug, 'brand', 'theme.css'))
  return [{
    name: 'school',
    config: () => ({
      publicDir: mergedPublic(appDir, cfg),
      define: { __SCHOOL__: JSON.stringify(cfg) },
    }),
    // before Vite reads the page, so the filled values also go through its minifier
    transformIndexHtml: { order: 'pre', handler: (html) => fillSchool(html, cfg) },
  }, {
    name: 'school-theme',
    // the school's colors: brand/theme.css overrides the app's color variables (--color-brand,
    // --gradient-button...). Last in <head>, after the app's styles, so it wins.
    transformIndexHtml: {
      order: 'post',
      handler: (html) => theme ? html.replace('</head>', '  <link rel="stylesheet" href="/theme.css" />\n  </head>') : html,
    },
  }]
}
