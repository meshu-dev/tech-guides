import type { SQL } from 'drizzle-orm'
import { db } from '@/db'
import { addCategory, categoryId } from '@/db/queries/categories'
import { PostStatus } from '@/lib/enums'
import { posts, type NewPostRow } from '@/db/schema'
import { markdownToHtml } from '@/lib/notion/client'
import seed from '@/db/seed.json' with { type: 'json' }

// Sample guides for trying the site without Notion, read from seed.json. They are written the way Notion's markdown comes back
// (contents block, empty blocks, coloured spans) so every part of the pages gets exercised.
// The categories come first, each with a fixed notionId (the id of its option in Notion), then the guides that use them.
// Each guide's notionPageId is a fixed UUID in seed.json, so running the seed again updates the same rows. The guide's own id is a
// different UUID, made when the row is first stored.
// Run with `npm run db:seed`. Running it again resets these guides; the guides from Notion are left alone.

type SeedCategory = { notionId: string; name: string }
type Seed = { notionPageId: string; category: string; title: string; slug: string; date: string; markdown: string }

const categories: SeedCategory[] = seed.categories
const guides: Seed[] = seed.guides

const unknown = guides.find((guide) => !categories.some((category) => category.name === guide.category))
if (unknown) throw new Error(`The guide "${unknown.title}" is in the category "${unknown.category}", which is not in the seed's categories`)

const rows: (Omit<NewPostRow, 'categoryId'> & { categoryId: SQL<string> })[] = guides.map((guide) => ({
  notionPageId: guide.notionPageId,
  categoryId: categoryId(guide.category),
  title: guide.title,
  slug: guide.slug,
  markdown: guide.markdown,
  html: markdownToHtml(guide.markdown),
  status: PostStatus.Done,
  publishedAt: guide.date,
  createdAt: new Date(`${guide.date}T09:00:00.000Z`),
  updatedAt: new Date(`${guide.date}T09:00:00.000Z`)
}))

db.transaction((tx) => {
  for (const category of categories)
    for (const statement of addCategory(category.name, category.notionId)) (statement as unknown as { run(): unknown }).run()
  for (const row of rows) {
    tx.insert(posts).values(row).onConflictDoUpdate({ target: posts.notionPageId, set: row }).run()
  }
})

console.log(`Seeded ${rows.length} guides in ${categories.length} categories`)
