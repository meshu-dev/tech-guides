// @ts-check
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import svelte from '@astrojs/svelte'
import tailwindcss from '@tailwindcss/vite'

// Lerd runs the dev server with HOST (the address its nginx proxies to),
// PORT and ALLOWED_HOSTS set; Astro only honours them when told to
const { HOST, PORT, ALLOWED_HOSTS } = process.env

// https://astro.build/config
export default defineConfig({
  // Pages are still built as static files; only routes marked `prerender = false` (the sync webhook) run on the server
  adapter: node({ mode: 'standalone' }),
  integrations: [svelte()],

  vite: {
    plugins: [tailwindcss()]
  },

  server: {
    host: HOST || false,
    port: PORT ? Number(PORT) : 4322,
    allowedHosts: ALLOWED_HOSTS ? ALLOWED_HOSTS.split(',').map((h) => h.trim()) : ['.test']
  }
})
