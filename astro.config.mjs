// @ts-check
import { defineConfig } from 'astro/config'

// Lerd runs the dev server with HOST (the address its nginx proxies to),
// PORT and ALLOWED_HOSTS set; Astro only honours them when told to
const { HOST, PORT, ALLOWED_HOSTS } = process.env

// https://astro.build/config
export default defineConfig({
  server: {
    host: HOST || false,
    port: PORT ? Number(PORT) : 4322,
    allowedHosts: ALLOWED_HOSTS ? ALLOWED_HOSTS.split(',').map((h) => h.trim()) : ['.test']
  }
})
