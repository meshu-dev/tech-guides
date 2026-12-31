// @ts-check
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import cloudflare from '@astrojs/cloudflare'
import { cacheCloudflare } from '@astrojs/cloudflare/cache'
import node from '@astrojs/node'
import svelte from '@astrojs/svelte'
import tailwindcss from '@tailwindcss/vite'

// The site reads its settings from process.env only. Vite writes import.meta.env values into the built files, which
// would put the secrets in dist/, so .env is loaded here instead. Variables already set are kept.
const envFile = fileURLToPath(new URL('./.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

// Lerd runs the dev server with HOST (the address its nginx proxies to),
// PORT and ALLOWED_HOSTS set; Astro only honours them when told to
const { HOST, PORT, ALLOWED_HOSTS } = process.env

// DEPLOY_TARGET=cloudflare builds the site as a Cloudflare Worker that reads its guides from D1.
// Without it the site is built for Node and reads a SQLite file.
const onCloudflare = process.env.DEPLOY_TARGET === 'cloudflare'

// https://astro.build/config
export default defineConfig({
  // The site's public address, used for canonical links
  site: process.env.SITE_URL || undefined,
  // On Node the pages are built as static files, and only routes marked `prerender = false` (the sync webhook) run on
  // the server. On Cloudflare every page is rendered on demand, because D1 can only be read from inside the Worker.
  output: onCloudflare ? 'server' : 'static',
  // The site has no image processing and no sessions, so the adapter is not given the Images and KV bindings it would add
  adapter: onCloudflare ? cloudflare({ imageService: 'passthrough' }) : node({ mode: 'standalone' }),
  session: onCloudflare ? false : undefined,
  // Caches the list and guide pages on Cloudflare until the next sync (see src/lib/cache)
  cache: onCloudflare ? { provider: cacheCloudflare() } : undefined,
  integrations: [svelte()],

  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // The one place that decides which database and image bucket the site talks to: the local SQLite file and the S3
      // API, or the Worker's own D1 database and R2 bucket (see src/db/index.ts and src/lib/storage/images.ts). Only the
      // Worker has cached pages to clear.
      alias: onCloudflare
        ? {
            '@/lib/cache/purge': fileURLToPath(new URL('./src/lib/cache/purge-cloudflare.ts', import.meta.url)),
            '@/db/driver': fileURLToPath(new URL('./src/db/d1.ts', import.meta.url)),
            '@/lib/storage/bucket': fileURLToPath(new URL('./src/lib/storage/bucket-r2.ts', import.meta.url))
          }
        : {}
    }
  },

  server: {
    host: HOST || false,
    port: PORT ? Number(PORT) : 4322,
    allowedHosts: ALLOWED_HOSTS ? ALLOWED_HOSTS.split(',').map((h) => h.trim()) : ['.test']
  }
})
