import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { PostStatus } from '@/lib/enums'
import { categories, posts, type PostRow } from '@/db/schema'
import { capitalize } from '@/lib/format'
import type { Post } from '@/lib/types'

/**
 * The guides the site shows come from the posts table, and only those with the status Done. Notion is only read by the sync (POST /api/sync),
 * which also moves each guide's images to R2, so a page never has to wait for Notion or carry a link that expires.
 */

type PostWithCategory = { post: PostRow; category: string; categoryNotionId: string | null }

const toPost = ({ post: row, category, categoryNotionId }: PostWithCategory): Post => ({
  id: row.id,
  title: row.title,
  slug: row.slug,
  createdAt: row.createdAt.toISOString(),
  // Shown with a capital letter whatever the case it has in Notion; the stored value is left as it is
  category: capitalize(category),
  categoryNotionId,
  status: row.status,
  publishedAt: row.publishedAt,
  editedAt: row.updatedAt.toISOString()
})

const syncHint = 'Fill it from Notion first: curl -X POST <site>/api/sync -H "Authorization: Bearer $WEBHOOK_SECRET"'

/** Every guide, newest first */
export async function getPosts(): Promise<Post[]> {
  const rows = await db
    .select({ post: posts, category: categories.name, categoryNotionId: categories.notionId })
    .from(posts)
    .innerJoin(categories, eq(posts.categoryId, categories.id))
    .where(eq(posts.status, PostStatus.Done))
    .orderBy(desc(posts.createdAt), desc(posts.title))
  if (rows.length === 0)
    throw new Error(`There are no finished guides in the database yet (only guides with the status Done are shown). ${syncHint}`)

  return rows.map(toPost)
}

/** The guide at an address, or undefined when there is none */
export async function getPostBySlug(slug: string): Promise<Post | undefined> {
  const [row] = await db
    .select({ post: posts, category: categories.name, categoryNotionId: categories.notionId })
    .from(posts)
    .innerJoin(categories, eq(posts.categoryId, categories.id))
    .where(and(eq(posts.slug, slug), eq(posts.status, PostStatus.Done)))
  return row && toPost(row)
}

/** A guide's content as HTML, as the sync stored it */
export async function getPostHtml(id: string): Promise<string> {
  const [row] = await db.select({ title: posts.title, html: posts.html }).from(posts).where(eq(posts.id, id))
  if (row?.html == null) throw new Error(`The guide "${row?.title ?? id}" has no content stored yet. Run the sync again.`)
  return row.html
}
