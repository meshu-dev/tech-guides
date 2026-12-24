import { eq, isNull, and, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db'
import type { Statement } from '@/db'
import { categories } from '@/db/schema'

/**
 * The statements that make sure a category exists. Run them before the posts that use the category.
 *
 * Without a Notion id the category is told apart by its name. With one, the Notion id is what identifies it, so renaming the option in Notion
 * renames the category instead of adding a second one. A category stored earlier without a Notion id, found by its name, is given the id first.
 */
export function addCategory(name: string, notionId?: string | null): Statement[] {
  if (!notionId) return [db.insert(categories).values({ name }).onConflictDoNothing()]

  return [
    db
      .update(categories)
      .set({ notionId })
      .where(and(eq(categories.name, name), isNull(categories.notionId))),
    db.insert(categories).values({ name, notionId }).onConflictDoUpdate({ target: categories.notionId, set: { name } })
  ]
}

/** The id of a category, looked up inside the statement that uses it, so a batch needs no round trip to learn it */
export const categoryId = (name: string): SQL<string> =>
  sql`(${db.select({ id: categories.id }).from(categories).where(eq(categories.name, name))})`

/** The statements for every category in the map (name to Notion id), so they all exist before the posts that use them */
export const upsertCategories = (categoryNotionIds: Map<string, string | null>): Statement[] =>
  [...categoryNotionIds].flatMap(([name, notionId]) => addCategory(name, notionId))
