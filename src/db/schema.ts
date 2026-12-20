import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

// An example table to build from: replace it, or add tables beside it, then run `npm run db:generate`
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull()
})
