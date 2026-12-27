import { handle } from '@astrojs/cloudflare/handler'
import { syncPosts } from '@/lib/notion/sync'

/**
 * The Worker Cloudflare runs: Astro serves the requests, and the cron trigger (see cloudflare.config.ts) runs the sync.
 * A sync that fails throws, so Cloudflare records that run as failed.
 */
export default {
  fetch: handle,
  async scheduled() {
    console.log('[sync]', JSON.stringify(await syncPosts()))
  }
}
