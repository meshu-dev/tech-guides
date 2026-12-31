import { cache } from 'cloudflare:workers'
import { PAGES_TAG } from '@/lib/cache/pages'

/** Clears the cached list and guide pages everywhere (Workers Cache). Used instead of ./purge.ts on a Cloudflare Worker. */
export async function purgePages(): Promise<void> {
  const { success, errors } = await cache.purge({ tags: [PAGES_TAG] })
  if (!success) {
    throw new Error(`The cached pages could not be cleared, run the sync again: ${errors.map((error) => error.message).join(', ')}`)
  }
}
