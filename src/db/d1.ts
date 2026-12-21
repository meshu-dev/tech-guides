import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import * as schema from '@/db/schema'
import type { Database, Statement } from '@/db/driver'

/**
 * The database when the site is deployed to a Cloudflare Worker: the D1 database bound to the Worker as DB
 * (see cloudflare.config.ts). Used instead of ./driver.ts, which holds the local SQLite file.
 *
 * D1 answers every query asynchronously, and the site only awaits its queries, so it is typed as the same Database.
 */
export const db = drizzle(env.DB, { schema }) as unknown as Database

/** D1 has no interactive transactions; a batch is how it applies several statements together. */
export async function batch(statements: Statement[]): Promise<void> {
  if (statements.length === 0) return
  await (db as unknown as { batch(statements: Statement[]): Promise<unknown> }).batch(statements)
}
