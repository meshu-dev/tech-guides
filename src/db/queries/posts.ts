import { and, desc, eq, getTableColumns, inArray, lte, sql, type SQL } from 'drizzle-orm'
import { db, type Statement } from '@/db'
import { PostStatus } from '@/lib/enums'
import { categories, posts, type NewPostRow } from '@/db/schema'
import { capitalize } from '@/lib/ui/format'
import type { Post, PostWithCategory } from '@/lib/types'

/**
 * The guides the site shows come from the posts table, and only those that are Done and not dated in the future. Notion is only read by the sync (POST /api/sync),
 * which also moves each guide's images to R2, so a page never has to wait for Notion or carry a link that expires.
 */

// Lists and lookups leave out the content, which only a guide's own page needs
const { markdown: _markdown, html: _html, ...postColumns } = getTableColumns(posts)

// The day shown on a guide, which lists are ordered by: published, or else created in Notion
const shownDate = sql`coalesce(substr(${posts.publishedAt}, 1, 10), date(${posts.createdAt} / 1000, 'unixepoch'))`

// Finished, and dated today (UTC) or earlier. Worked out on every call, so a scheduled guide appears once its day comes.
const isPublic = () => and(eq(posts.status, PostStatus.Done), lte(shownDate, new Date().toISOString().slice(0, 10)))

const toPost = ({ post: row, category, categoryNotionId }: PostWithCategory): Post => ({
  id: row.id,
  // Shown with a capital letter whatever the case it has in Notion; the stored value is left as it is
  category: capitalize(category),
  categoryNotionId,
  title: row.title,
  slug: row.slug,
  status: row.status,
  publishedAt: row.publishedAt,
  createdAt: row.createdAt.toISOString(),
  editedAt: row.updatedAt.toISOString()
})

/** Every guide visitors can see, newest first. Empty until a sync has stored one that is Done and not dated in the future. */
export async function getPosts(): Promise<Post[]> {
  const rows = await db
    .select({ post: postColumns, category: categories.name, categoryNotionId: categories.notionId })
    .from(posts)
    .innerJoin(categories, eq(posts.categoryId, categories.id))
    .where(isPublic())
    .orderBy(desc(shownDate), desc(posts.title))
  return rows.map(toPost)
}

/** The guide at an address, or undefined when there is none visitors can see */
export async function getPostBySlug(slug: string): Promise<Post | undefined> {
  const [row] = await db
    .select({ post: postColumns, category: categories.name, categoryNotionId: categories.notionId })
    .from(posts)
    .innerJoin(categories, eq(posts.categoryId, categories.id))
    .where(and(eq(posts.slug, slug), isPublic()))
  return row && toPost(row)
}

/** A guide's content as HTML, as the sync stored it */
export async function getPostHtml(id: string): Promise<string> {
  const [row] = await db.select({ title: posts.title, html: posts.html }).from(posts).where(eq(posts.id, id))
  if (row?.html == null) throw new Error(`The guide "${row?.title ?? id}" has no content stored yet. Run the sync again.`)
  return row.html
}

/** A post to store. Its category is a subselect (see categoryId), so a batch needs no round trip to learn the category's id. */
export type PostWrite = Omit<NewPostRow, 'categoryId'> & { categoryId: SQL<string> }

/** What the sync compares with Notion, for every stored post, by the Notion page it came from */
export async function getStoredPosts() {
  const rows = await db
    .select({
      notionPageId: posts.notionPageId,
      slug: posts.slug,
      markdown: posts.markdown,
      html: posts.html,
      updatedAt: posts.updatedAt
    })
    .from(posts)
  return new Map(rows.map((row) => [row.notionPageId, row]))
}

// D1 allows 100 values in one statement, so the ids are removed a few at a time
const DELETE_CHUNK = 50

/** The statements that delete the posts that came from these Notion pages */
export function deletePostsByNotionPageIds(notionPageIds: string[]): Statement[] {
  const statements: Statement[] = []
  for (let i = 0; i < notionPageIds.length; i += DELETE_CHUNK) {
    statements.push(db.delete(posts).where(inArray(posts.notionPageId, notionPageIds.slice(i, i + DELETE_CHUNK))))
  }
  return statements
}

/** The statement that changes a stored post's address, and nothing else */
export const setSlug = (notionPageId: string, slug: string): Statement =>
  db.update(posts).set({ slug }).where(eq(posts.notionPageId, notionPageId))

/** The statement that stores a post, or updates the one already stored for the same Notion page */
export const upsertPost = (post: PostWrite): Statement =>
  db.insert(posts).values(post).onConflictDoUpdate({ target: posts.notionPageId, set: post })
