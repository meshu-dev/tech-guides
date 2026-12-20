import { notInArray } from 'drizzle-orm'
import { db } from '../db'
import { posts } from '../db/schema'
import { fetchPosts, getPostMarkdown } from './notion'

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
  const pages = await fetchPosts()

  const stored = new Map(
    (await db.select({ id: posts.id, content: posts.content, notionEditedAt: posts.notionEditedAt }).from(posts)).map((row) => [row.id, row])
  )

  // Only pages that are new or were edited since the last sync need their content fetched again
  const changed = pages.filter((page) => {
    const existing = stored.get(page.id)
    return !existing || existing.content === null || existing.notionEditedAt !== page.editedAt
  })

  const content = new Map<string, string>()
  for (let i = 0; i < changed.length; i += CONCURRENCY) {
    await Promise.all(
      changed.slice(i, i + CONCURRENCY).map(async (page) => content.set(page.id, await getPostMarkdown(page.id)))
    )
  }

  let removed = 0
  db.transaction((tx) => {
    // A Notion database with no pages is more likely a failed request than an emptied blog, so keep what is stored
    if (pages.length > 0) {
      removed = tx.delete(posts).where(notInArray(posts.id, pages.map((page) => page.id))).run().changes
    }

    for (const page of pages) {
      const row = {
        title: page.title,
        slug: page.slug,
        category: page.category,
        date: page.date,
        summary: page.summary,
        url: page.url,
        content: content.get(page.id) ?? stored.get(page.id)?.content ?? null,
        notionEditedAt: page.editedAt,
        syncedAt: new Date()
      }
      tx.insert(posts).values({ id: page.id, ...row }).onConflictDoUpdate({ target: posts.id, set: row }).run()
    }
  })

  const created = changed.filter((page) => !stored.has(page.id)).length
  return {
    total: pages.length,
    created,
    updated: changed.length - created,
    unchanged: pages.length - changed.length,
    removed,
    contentFetched: changed.length,
    seconds: Math.round((Date.now() - started) / 100) / 10
  }
}
