// The database behind the site: a SQLite file locally and in tests, D1 on a Cloudflare Worker.
// The build picks which one `@/db/driver` is (see astro.config.mjs).
export { db, batch, type Database, type Statement } from '@/db/driver'
