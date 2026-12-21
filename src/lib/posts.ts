import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { posts } from '@/db/schema'
import type { Post } from '@/lib/types'

/**
 * The guides the site shows come from the posts table. Notion is only read by the sync (POST /api/sync),
 * which also moves each guide's images to R2, so a page never has to wait for Notion or carry a link that expires.
 */

const syncHint = 'Fill it from Notion first: curl -X POST <site>/api/sync -H "Authorization: Bearer $WEBHOOK_SECRET"'

/** Every guide, newest first */
export async function getPosts(): Promise<Post[]> {
  const rows = await db.select().from(posts).orderBy(desc(posts.date), desc(posts.title))
  if (rows.length === 0) throw new Error(`There are no guides in the database yet. ${syncHint}`)

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    date: row.date,
    category: row.category,
    summary: row.summary,
    url: row.url,
    editedAt: row.notionEditedAt ?? ''
  }))
}

/** A guide's content as HTML, as the sync stored it */
export async function getPostHtml(id: string): Promise<string> {
  const [row] = await db.select({ title: posts.title, html: posts.html }).from(posts).where(eq(posts.id, id))
  if (row?.html == null) throw new Error(`The guide "${row?.title ?? id}" has no content stored yet. Run the sync again.`)
  return row.html
}
