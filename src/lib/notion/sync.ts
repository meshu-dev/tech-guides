import { batch, type Statement } from '@/db'
import { categoryId, upsertCategories } from '@/db/queries/categories'
import { deletePostsByNotionPageIds, getStoredPosts, setSlug, upsertPost, type PostWrite } from '@/db/queries/posts'
import { purgePages } from '@/lib/cache/purge'
import { imageStore, type ImageSummary } from '@/lib/storage/images'
import type { Post } from '@/lib/types'
import { getPageMarkdown, markdownToHtml } from '@/lib/notion/client'
import { fetchPosts } from '@/lib/notion/posts'
import { assignSlugs, type SlugClash } from '@/lib/notion/slugs'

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
  /** Pages that asked for an address another guide has */
  slugClashes: SlugClash[]
  seconds: number
}

// Notion allows about three requests a second, and the client retries when it is told to slow down
const CONCURRENCY = 3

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

  const stored = await getStoredPosts()

  const { slugs, clashes } = assignSlugs(pages, stored)
  for (const clash of clashes) console.warn(`[sync] "${clash.title}" asks for the address "${clash.slug}", which another guide has`)
  // A new page with no address to itself is left out until its URL is changed in Notion
  const writable = pages.filter((page) => slugs.has(page.id))

  // Guides are matched by the Notion page they came from (notion_page_id); each gets its own UUID as `id` when first stored
  // Only pages that are new or were edited since the last sync need their content fetched again
  const changed = writable.filter((page) => {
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

  const toRow = (page: Post, markdown: string | null): PostWrite => ({
    title: page.title,
    slug: slugs.get(page.id)!,
    categoryId: categoryId(page.category),
    status: page.status,
    publishedAt: page.publishedAt,
    notionPageId: page.id,
    markdown,
    // Rendered on every sync, so a change to markdownToHtml reaches guides that were not edited in Notion
    html: markdown === null ? null : markdownToHtml(markdown),
    createdAt: new Date(page.createdAt),
    updatedAt: new Date(page.editedAt)
  })

  // A Notion database with no pages is more likely a failed request than an emptied blog, so keep what is stored
  const inNotion = new Set(pages.map((page) => page.id))
  const gone = pages.length > 0 ? [...stored.keys()].filter((id) => !inNotion.has(id)) : []

  // First everything that needs no content from Notion, so it is saved even if fetching the content fails
  const writes: Statement[] = deletePostsByNotionPageIds(gone)

  // A category has to exist before the guides that use it
  const categoryNotionIds = new Map<string, string | null>()
  for (const page of writable) categoryNotionIds.set(page.category, categoryNotionIds.get(page.category) ?? page.categoryNotionId)
  writes.push(...upsertCategories(categoryNotionIds))

  // Guides can swap addresses, so each one that moves is parked at a unique placeholder before any takes its new address
  const moved = writable.filter((page) => stored.has(page.id) && stored.get(page.id)!.slug !== slugs.get(page.id))
  writes.push(...moved.map((page) => setSlug(page.id, page.id)))
  writes.push(...moved.map((page) => setSlug(page.id, slugs.get(page.id)!)))

  const changedIds = new Set(changed.map((page) => page.id))
  writes.push(
    ...writable.filter((page) => !changedIds.has(page.id)).map((page) => upsertPost(toRow(page, stored.get(page.id)?.markdown ?? null)))
  )
  const summary: ImageSummary = { uploaded: 0, reused: 0, failed: 0 }
  try {
    await batch(writes)

    // Then the new and edited guides, saved a few at a time. A sync that is cut short keeps what it saved, and the next
    // one carries on from there.
    for (let i = 0; i < changed.length; i += CONCURRENCY) {
      const rows = await Promise.all(
        changed.slice(i, i + CONCURRENCY).map(async (page) => {
          const stored = await images.store(await getPageMarkdown(page.id))
          for (const key of Object.keys(summary) as (keyof ImageSummary)[]) summary[key] += stored.summary[key]
          return toRow(page, stored.markdown)
        })
      )
      await batch(rows.map(upsertPost))
    }
  } finally {
    // Also when nothing changed, so another sync can clear pages an earlier one could not. Also after a failure, which
    // may have saved some guides.
    await purgePages()
  }

  const created = changed.filter((page) => !stored.has(page.id)).length
  return {
    total: pages.length,
    created,
    updated: changed.length - created,
    unchanged: writable.length - changed.length,
    removed: gone.length,
    contentFetched: changed.length,
    images: summary,
    slugClashes: clashes,
    seconds: Math.round((Date.now() - started) / 100) / 10
  }
}
