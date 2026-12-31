/**
 * How the list and guide pages are cached on Cloudflare. A sync purges them (see ./purge-cloudflare.ts). Nothing is
 * cached where no cache is configured (see astro.config.mjs): the dev server, tests and the Node build.
 */

/** Every cached page carries this tag, so a sync can purge them all at once */
export const PAGES_TAG = 'guides'

/** As good as indefinitely (a year): a page is kept until a sync purges it, which is also when new guides are released */
export const PAGES_MAX_AGE = 31_536_000

type PageCache = { enabled: boolean; set(options: { maxAge: number; tags: string[] }): void }

export function cachePage(cache: PageCache) {
  if (cache.enabled) cache.set({ maxAge: PAGES_MAX_AGE, tags: [PAGES_TAG] })
}
