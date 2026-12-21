// Lets plain Node run files that import with the "@/" alias (used by `npm run db:seed`)
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const src = new URL('../src/', import.meta.url)

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('@/')) return next(specifier, context)
    const base = specifier.slice(2)
    const file = ['.ts', '/index.ts', '']
      .map((ext) => new URL(base + ext, src))
      .find((url) => existsSync(url) && !url.pathname.endsWith('/'))
    return next(file ? pathToFileURL(file.pathname).href : specifier, context)
  }
})
