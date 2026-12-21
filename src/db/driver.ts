import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import type { BatchItem } from 'drizzle-orm/batch'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '@/db/schema'

/**
 * The database the site runs on locally, in tests and in the Node build: a SQLite file.
 * When the site is deployed to a Cloudflare Worker the build swaps this module for ./d1.ts (see astro.config.mjs).
 * Both export the same `db` and `batch`, so nothing else knows which one it is talking to.
 */

export const databasePath = process.env.DATABASE_URL ?? import.meta.env?.DATABASE_URL ?? './data/tech-guides.db'

// SQLite creates the file but not the folder it sits in
mkdirSync(dirname(databasePath), { recursive: true })

const sqlite = new Database(databasePath)
sqlite.pragma('journal_mode = WAL')
sqlite.pragma('foreign_keys = ON')

export const db = drizzle(sqlite, { schema })

export type Database = typeof db

/** A write that has been built but not run yet, e.g. `db.insert(posts).values(row)` */
export type Statement = BatchItem<'sqlite'>

/** Runs the statements together: either all of them are applied or none. */
export async function batch(statements: Statement[]): Promise<void> {
  sqlite.transaction(() => {
    for (const statement of statements) (statement as unknown as { run(): unknown }).run()
  })()
}
