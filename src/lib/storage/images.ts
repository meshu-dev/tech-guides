import { createHash } from 'node:crypto'
import { openBucket } from '@/lib/storage/bucket'

/**
 * Notion serves images from links that stop working after about an hour. This copies each image a guide uses to a
 * Cloudflare R2 bucket and points the guide at the copy.
 */

export type ImageSummary = {
  /** Images uploaded to the bucket */
  uploaded: number
  /** Images that were already in the bucket */
  reused: number
  /** Images that could not be copied; they keep their Notion link */
  failed: number
}

const MAX_BYTES = 25 * 1024 * 1024
const CONCURRENCY = 4

const extensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg'
}

// ![alt](url) in Notion's markdown, and <img src="url"> if it ever sends one
const markdownImage = /!\[[^\]]*\]\(([^)\s]+)\)/g
const htmlImage = /<img\b[^>]*?\bsrc="([^"]+)"/gi

/** The addresses of the images a piece of markdown uses */
export function imageUrls(markdown: string): string[] {
  const urls = [...markdown.matchAll(markdownImage), ...markdown.matchAll(htmlImage)].map((match) => match[1])
  return [...new Set(urls)].filter((url) => /^https?:\/\//i.test(url))
}

export type ImageStore = {
  publicUrl: string
  /** True if the markdown still has an image that is not in the bucket */
  hasUnstoredImages(markdown: string): boolean
  /** Copies the markdown's images to the bucket and returns the markdown pointing at the copies */
  store(markdown: string): Promise<{ markdown: string; summary: ImageSummary }>
}

/** Opens the R2 bucket named in the environment, or says which settings are missing */
export function imageStore(): ImageStore {
  const bucket = openBucket()
  const publicUrl = bucket.publicUrl

  const isStored = (url: string) => url.startsWith(`${publicUrl}/`)

  /** Downloads one image and puts it in the bucket. The file name comes from its content, so the same image is never stored twice. */
  async function copy(url: string): Promise<{ stored: string; uploaded: boolean }> {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)

    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'no content type'})`)

    const body = Buffer.from(await response.arrayBuffer())
    if (body.length > MAX_BYTES) throw new Error(`larger than ${MAX_BYTES / 1024 / 1024} MB`)

    const fromAddress = new URL(url).pathname
      .split('.')
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '')
    const extension = extensions[type] ?? (fromAddress || 'img')
    const key = `images/${createHash('sha256').update(body).digest('hex').slice(0, 32)}.${extension}`

    const found = await bucket.exists(key)
    if (!found) await bucket.put(key, body, type, 'public, max-age=31536000, immutable')
    return { stored: `${publicUrl}/${key}`, uploaded: !found }
  }

  return {
    publicUrl,

    hasUnstoredImages: (markdown) => imageUrls(markdown).some((url) => !isStored(url)),

    async store(markdown) {
      const urls = imageUrls(markdown).filter((url) => !isStored(url))
      const replacements = new Map<string, string>()
      const summary: ImageSummary = { uploaded: 0, reused: 0, failed: 0 }

      for (let i = 0; i < urls.length; i += CONCURRENCY) {
        await Promise.all(
          urls.slice(i, i + CONCURRENCY).map(async (url) => {
            try {
              const { stored, uploaded } = await copy(url)
              replacements.set(url, stored)
              summary[uploaded ? 'uploaded' : 'reused']++
            } catch (error) {
              // Keep the Notion link for this one; the next sync tries again
              summary.failed++
              console.warn(
                `[images] could not copy ${new URL(url).origin}${new URL(url).pathname}:`,
                error instanceof Error ? error.message : error
              )
            }
          })
        )
      }

      let result = markdown
      for (const [original, stored] of replacements) result = result.split(original).join(stored)
      return { markdown: result, summary }
    }
  }
}
