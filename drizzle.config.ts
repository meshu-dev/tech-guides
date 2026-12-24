import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { defineConfig } from 'drizzle-kit'

const url = process.env.DATABASE_URL || './data/tech-guides.db'

// SQLite creates the file but not the folder it sits in
mkdirSync(dirname(url), { recursive: true })

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url }
})
