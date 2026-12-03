import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Serves the Vercel functions in /api during `vite dev`, so the whole app runs locally. */
function devApi(): Plugin {
  return {
    name: 'terminal-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.originalUrl ?? req.url ?? ''
        const path = /^\/api\/([a-z0-9/-]+?)\/?(?:\?|$)/.exec(url)?.[1]
        if (!path || path.split('/').some((p) => p.startsWith('_'))) return next()
        const file = `/api/${path}.ts`
        if (!existsSync(fileURLToPath(new URL(`.${file}`, import.meta.url)))) return next()
        try {
          const mod = (await server.ssrLoadModule(file)) as Record<string, (r: Request) => Promise<Response>>
          const handler = mod[req.method ?? 'GET']
          if (!handler) {
            res.statusCode = 405
            res.end()
            return
          }
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const request = new Request(`http://localhost${url}`, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          })
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.appendHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (err) {
          server.config.logger.error(String(err))
          res.statusCode = 500
          res.end(JSON.stringify({ error: 'Error interno' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // the functions read process.env, as on Vercel
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), tailwindcss(), devApi()],
    // preview build (scripts/build-preview.mjs): one JS file, so it can be inlined into a single page
    build: process.env.VITE_SNAPSHOT === '1' ? { assetsInlineLimit: 100_000, rollupOptions: { output: { inlineDynamicImports: true } } } : undefined,
    test: { include: ['tests/**/*.test.ts'] },
  }
})
