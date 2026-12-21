import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

/**
 * The R2 bucket the images are copied to, reached through R2's S3 API. This is what runs locally, in tests and in the
 * Node build. On a Cloudflare Worker the build swaps this module for ./bucket-r2.ts, which uses the bucket bound to
 * the Worker instead (see astro.config.mjs). Both export the same `openBucket`.
 */

export type Bucket = {
  /** Where the bucket's files are served from, without a trailing slash */
  publicUrl: string
  exists(key: string): Promise<boolean>
  put(key: string, body: Uint8Array, contentType: string, cacheControl: string): Promise<void>
}

/** Opens the R2 bucket named in the environment, or says which settings are missing */
export function openBucket(): Bucket {
  const settings = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID ?? import.meta.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID ?? import.meta.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY ?? import.meta.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET ?? import.meta.env.R2_BUCKET,
    R2_PUBLIC_URL: process.env.R2_PUBLIC_URL ?? import.meta.env.R2_PUBLIC_URL
  }
  const missing = Object.entries(settings)
    .filter(([, value]) => !value)
    .map(([name]) => name)
  if (missing.length > 0) throw new Error(`Set ${missing.join(', ')} to store images in R2 (see .env.example)`)

  const name = settings.R2_BUCKET!
  // R2_ENDPOINT is only for pointing tests at a fake S3 server
  const endpoint = process.env.R2_ENDPOINT ?? import.meta.env.R2_ENDPOINT ?? `https://${settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`

  const s3 = new S3Client({
    region: 'auto',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: settings.R2_ACCESS_KEY_ID!, secretAccessKey: settings.R2_SECRET_ACCESS_KEY! },
    // R2 does not accept the checksums newer SDK versions add by default
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
  })

  return {
    publicUrl: settings.R2_PUBLIC_URL!.replace(/\/+$/, ''),

    async exists(key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: name, Key: key }))
        return true
      } catch (error) {
        if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return false
        throw error
      }
    },

    async put(key, body, contentType, cacheControl) {
      await s3.send(new PutObjectCommand({ Bucket: name, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }))
    }
  }
}
