import { migrate } from 'drizzle-orm/better-sqlite3/migrator'

// Every test file gets its own empty in-memory database, so the real one in data/ is never touched
process.env.DATABASE_URL = ':memory:'

const { db } = await import('@/db')
migrate(db, { migrationsFolder: './drizzle' })
