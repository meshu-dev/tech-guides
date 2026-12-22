import type { SQL } from 'drizzle-orm'
import { db } from '@/db'
import { addCategory, categoryId } from '@/db/categories'
import { PostStatus } from '@/lib/enums'
import { posts, type NewPostRow } from '@/db/schema'
import { markdownToHtml } from '@/lib/notion'
import seedGuides from '@/db/seed.json' with { type: 'json' }

// Sample guides for trying the site without Notion, read from seed.json. They are written the way Notion's markdown comes back
// (contents block, empty blocks, coloured spans) so every part of the pages gets exercised.
// Run with `npm run db:seed`. Running it again resets these guides; the guides from Notion are left alone.

type Seed = { slug: string; title: string; category: string; date: string; summary: string; markdown: string }

const guides: Seed[] = seedGuides

const rows: (Omit<NewPostRow, 'categoryId'> & { categoryId: SQL<number> })[] = guides.map((guide) => ({
  id: `seed-${guide.slug}`,
  title: guide.title,
  slug: guide.slug,
  categoryId: categoryId(guide.category),
  date: guide.date,
  status: PostStatus.Done,
  publishedAt: guide.date,
  summary: guide.summary,
  markdown: guide.markdown,
  html: markdownToHtml(guide.markdown),
  updatedAt: new Date(`${guide.date}T09:00:00.000Z`)
}))

db.transaction((tx) => {
  for (const name of new Set(guides.map((guide) => guide.category))) addCategory(name).run()
  for (const row of rows) {
    tx.insert(posts).values(row).onConflictDoUpdate({ target: posts.id, set: row }).run()
  }
})

console.log(`Seeded ${rows.length} guides`)
