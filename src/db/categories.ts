import { eq, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db'
import { categories } from '@/db/schema'

/** Adds a category unless it already exists. Run it before the posts that use the category. */
export const addCategory = (name: string) => db.insert(categories).values({ name }).onConflictDoNothing()

/** The id of a category, looked up inside the statement that uses it, so a batch needs no round trip to learn it */
export const categoryId = (name: string): SQL<number> =>
  sql`(${db.select({ id: categories.id }).from(categories).where(eq(categories.name, name))})`
