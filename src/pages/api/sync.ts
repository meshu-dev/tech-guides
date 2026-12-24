import { timingSafeEqual } from 'node:crypto'
import type { APIRoute } from 'astro'
import { isSyncing, syncPosts } from '@/lib/notion/sync'

// Runs on the server when called; every other page is built as static files
export const prerender = false

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function authorised(request: Request, secret: string) {
  const sent = Buffer.from(request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '')
  const expected = Buffer.from(secret)
  return sent.length === expected.length && timingSafeEqual(sent, expected)
}

/**
 * Copies the Notion database into the posts table.
 *
 *   curl -X POST https://guides.test/api/sync -H "Authorization: Bearer $WEBHOOK_SECRET"
 *
 * It answers straight away with 202 and syncs in the background, because the first sync can take longer than a
 * webhook sender is willing to wait. Add ?wait=true to hold the request open and get the result instead.
 */
export const POST: APIRoute = async ({ request, url, locals }) => {
  const secret = process.env.WEBHOOK_SECRET ?? import.meta.env.WEBHOOK_SECRET
  if (!secret) return json({ error: 'WEBHOOK_SECRET is not set on the server.' }, 503)
  if (!authorised(request, secret)) return json({ error: 'Send the webhook secret as a bearer token.' }, 401)

  const wait = url.searchParams.get('wait') === 'true'
  const alreadyRunning = isSyncing()
  const job = syncPosts().then(
    (result) => {
      console.log('[sync]', JSON.stringify(result))
      return result
    },
    (error) => {
      console.error('[sync] failed:', error)
      throw error
    }
  )

  if (!wait) {
    job.catch(() => {})
    // A Worker stops working when it has answered, unless it is told the work is still going
    ;(locals as { cfContext?: { waitUntil(promise: Promise<unknown>): void } }).cfContext?.waitUntil(job.catch(() => {}))
    return json({ status: alreadyRunning ? 'already running' : 'started' }, 202)
  }

  try {
    return json({ status: 'done', ...(await job) })
  } catch (error) {
    return json({ status: 'failed', error: error instanceof Error ? error.message : String(error) }, 500)
  }
}
