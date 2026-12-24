import { inArray } from 'drizzle-orm'
import { batch, db, type Statement } from '@/db'
import { addCategory, categoryId } from '@/db/queries/categories'
import { posts } from '@/db/schema'
import { imageStore, type ImageSummary } from '@/lib/storage/images'
import { getPageMarkdown, markdownToHtml } from '@/lib/notion/client'
import { fetchPosts } from '@/lib/notion/guides'

export type SyncResult = {
  /** Pages in the Notion database */
  total: number
  created: number
  /** Pages edited in Notion since the last sync */
  updated: number
  unchanged: number
  /** Rows deleted because their page is no longer in the database */
  removed: number
  /** Content requests made to Notion, one per created or updated page */
  contentFetched: number
  /** Images in the guides, copied to the R2 bucket */
  images: ImageSummary
  seconds: number
}

// Notion allows about three requests a second, and the client retries when it is told to slow down
const CONCURRENCY = 3
const DELETE_CHUNK = 50

let running: Promise<SyncResult> | undefined

export const isSyncing = () => running !== undefined

/** Copies every page of the Notion database into the posts table. A sync already in progress is shared, not started twice. */
export function syncPosts(): Promise<SyncResult> {
  return (running ??= run().finally(() => (running = undefined)))
}

async function run(): Promise<SyncResult> {
  const started = Date.now()
  // Checked first so a missing R2 setting stops the sync before anything is changed
  const images = imageStore()
  const pages = await fetchPosts()

  const stored = new Map(
    (
      await db
        .select({ notionPageId: posts.notionPageId, markdown: posts.markdown, html: posts.html, updatedAt: posts.updatedAt })
        .from(posts)
    ).map((row) => [row.notionPageId, row])
  )

  // Guides are matched by the Notion page they came from (notion_page_id); each gets its own UUID as `id` when first stored
  // Only pages that are new or were edited since the last sync need their content fetched again
  const changed = pages.filter((page) => {
    const existing = stored.get(page.id)
    return (
      !existing ||
      existing.markdown === null ||
      existing.html === null ||
      existing.updatedAt.getTime() !== new Date(page.editedAt).getTime() ||
      // An image that could not be copied last time is tried again
      images.hasUnstoredImages(existing.markdown)
    )
  })

  const summary: ImageSummary = { uploaded: 0, reused: 0, failed: 0 }
  const content = new Map<string, { markdown: string; html: string }>()
  for (let i = 0; i < changed.length; i += CONCURRENCY) {
    await Promise.all(
      changed.slice(i, i + CONCURRENCY).map(async (page) => {
        const stored = await images.store(await getPageMarkdown(page.id))
        for (const key of Object.keys(summary) as (keyof ImageSummary)[]) summary[key] += stored.summary[key]
        content.set(page.id, { markdown: stored.markdown, html: markdownToHtml(stored.markdown) })
      })
    )
  }

  const writes: Statement[] = []

  // A Notion database with no pages is more likely a failed request than an emptied blog, so keep what is stored
  const inNotion = new Set(pages.map((page) => page.id))
  const gone = pages.length > 0 ? [...stored.keys()].filter((id) => !inNotion.has(id)) : []
  // D1 allows 100 values in one statement, so the ids are removed a few at a time
  for (let i = 0; i < gone.length; i += DELETE_CHUNK) {
    writes.push(db.delete(posts).where(inArray(posts.notionPageId, gone.slice(i, i + DELETE_CHUNK))))
  }

  // A category has to exist before the guides that use it
  const categoryNotionIds = new Map<string, string | null>()
  for (const page of pages) categoryNotionIds.set(page.category, categoryNotionIds.get(page.category) ?? page.categoryNotionId)
  for (const [name, notionId] of categoryNotionIds) writes.push(...addCategory(name, notionId))

  for (const page of pages) {
    const row = {
      title: page.title,
      slug: page.slug,
      categoryId: categoryId(page.category),
      status: page.status,
      publishedAt: page.publishedAt,
      notionPageId: page.id,
      markdown: content.get(page.id)?.markdown ?? stored.get(page.id)?.markdown ?? null,
      html: content.get(page.id)?.html ?? stored.get(page.id)?.html ?? null,
      createdAt: new Date(page.createdAt),
      updatedAt: new Date(page.editedAt)
    }
    writes.push(db.insert(posts).values(row).onConflictDoUpdate({ target: posts.notionPageId, set: row }))
  }
  await batch(writes)

  const created = changed.filter((page) => !stored.has(page.id)).length
  return {
    total: pages.length,
    created,
    updated: changed.length - created,
    unchanged: pages.length - changed.length,
    removed: gone.length,
    contentFetched: changed.length,
    images: summary,
    seconds: Math.round((Date.now() - started) / 100) / 10
  }
}
