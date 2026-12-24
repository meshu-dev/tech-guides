import { sql } from 'drizzle-orm'
import { postStatuses, PostStatus } from '@/lib/enums'
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/** What a guide is about, e.g. Dev or Home Lab. A guide belongs to one category. */
export const categories = sqliteTable('categories', {
  /** The category's own id, a UUID made when it is first stored */
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  /** The id of the category's option in Notion's Category property. Empty for a category Notion does not know, like the Misc a guide falls back to. */
  notionId: text('notion_id').unique(),
  name: text('name').notNull().unique()
})

/** A guide stored from its Notion page */
export const posts = sqliteTable(
  'posts',
  {
    /** The guide's own id, a UUID made when it is first stored */
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** The Notion page the guide was copied from */
    notionPageId: text('notion_page_id').notNull().unique(),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    /** The page's content as markdown, exactly as Notion returns it. Empty until the content has been fetched. */
    markdown: text('markdown'),
    /** The same content as HTML, ready to show on the guide's page. Empty until the content has been fetched. */
    html: text('html'),
    /** The guide's status as set in Notion */
    status: text('status', { enum: postStatuses }).notNull().default(PostStatus.NotStarted),
    /** The day the guide was published, as YYYY-MM-DD, from the Notion Date property. Empty when Notion has none. */
    publishedAt: text('published_at'),
    /** When the page was created in Notion. Shown on a guide, and sorts it, when there is no published date. */
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    /** When the guide was last edited in Notion. The sync compares it with Notion's time to tell whether the stored copy is out of date. */
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
  },
  (table) => [
    index('posts_created_at_idx').on(table.createdAt),
    index('posts_category_id_idx').on(table.categoryId),
    check('posts_status_check', sql`${table.status} in (${sql.raw(postStatuses.map((status) => `'${status}'`).join(', '))})`)
  ]
)

export type CategoryRow = typeof categories.$inferSelect
export type PostRow = typeof posts.$inferSelect
export type NewPostRow = typeof posts.$inferInsert
