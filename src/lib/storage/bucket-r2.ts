import { env } from 'cloudflare:workers'
import type { Bucket } from '@/lib/storage/bucket'

/**
 * The image bucket when the site is deployed to a Cloudflare Worker: the R2 bucket bound to the Worker as BUCKET
 * (see cloudflare.config.ts). Used instead of ./bucket.ts, which reaches R2 over its S3 API with access keys.
 */
export function openBucket(): Bucket {
  const publicUrl = env.R2_PUBLIC_URL
  if (!publicUrl) throw new Error('Set R2_PUBLIC_URL to store images in R2 (see .env.example)')

  return {
    publicUrl: publicUrl.replace(/\/+$/, ''),

    async exists(key) {
      return (await env.BUCKET.head(key)) !== null
    },

    async put(key, body, contentType, cacheControl) {
      await env.BUCKET.put(key, body, { httpMetadata: { contentType, cacheControl } })
    }
  }
}
