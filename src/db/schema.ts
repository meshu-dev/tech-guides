import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/** What a guide is about, e.g. Dev or Home Lab. A guide belongs to one category. */
export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique()
})

/** A guide stored from its Notion page */
export const posts = sqliteTable(
  'posts',
  {
    /** The Notion page ID */
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    /** The guide's date as YYYY-MM-DD */
    date: text('date'),
    summary: text('summary').notNull().default(''),
    /** The page's address in Notion */
    url: text('url').notNull(),
    /** The page's content as markdown, exactly as Notion returns it. Empty until the content has been fetched. */
    markdown: text('markdown'),
    /** The same content as HTML, ready to show on the guide's page. Empty until the content has been fetched. */
    html: text('html'),
    /** When the page was last edited in Notion, used to tell whether the stored copy is out of date */
    notionEditedAt: text('notion_edited_at'),
    syncedAt: integer('synced_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`)
  },
  (table) => [index('posts_date_idx').on(table.date), index('posts_category_id_idx').on(table.categoryId)]
)

export type CategoryRow = typeof categories.$inferSelect
export type PostRow = typeof posts.$inferSelect
export type NewPostRow = typeof posts.$inferInsert
