/**
 * Clears the cached pages. The Node build and the dev server cache nothing, so there is nothing to do; the Cloudflare
 * build swaps this module for ./purge-cloudflare.ts (see astro.config.mjs).
 */
export async function purgePages(): Promise<void> {}
