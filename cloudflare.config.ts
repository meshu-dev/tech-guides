import { bindings, defineConfig, triggers } from 'cf/config'

// Used only when the site is built for Cloudflare (DEPLOY_TARGET=cloudflare, see astro.config.mjs and the README).
// Settings that are not secret are given at deploy time (see .github/workflows/deploy.yml).

const databaseId = process.env.D1_DATABASE_ID ?? ''

/** Settings that carry their value, declared only when given: a deploy fails while a declared setting has no value. */
const settings = (...names: string[]) =>
  Object.fromEntries(names.filter((name) => process.env[name]).map((name) => [name, bindings.text(process.env[name] as string)]))

/** Secrets are uploaded with the new version. The file names them; the values come from the deploy environment. */
const secrets = (...names: string[]) =>
  Object.fromEntries(names.filter((name) => process.env[name]).map((name) => [name, bindings.secret()]))

export default defineConfig({
  worker: {
    name: 'tech-guides',
    entrypoint: './src/worker.ts',
    compatibilityDate: '2026-11-23',
    // The Notion client, the image copy and the sync use Node's APIs
    compatibilityFlags: ['nodejs_compat'],
    assets: { notFoundHandling: '404-page' },
    observability: { enabled: true },
    // Copies the Notion database into D1 once a day, at 07:00 UTC (see src/worker.ts)
    triggers: [triggers.scheduled({ schedule: '0 7 * * *' })],
    env: {
      ASSETS: bindings.assets(),
      // The guides live here, in the posts table (see src/db/d1.ts). Created once with `cf d1 create tech-guides`.
      DB: bindings.d1({ id: databaseId }),
      // The bucket the guides' images are copied to, and where its files are served from
      BUCKET: bindings.r2({ name: process.env.R2_BUCKET }),
      ...settings('R2_PUBLIC_URL'),
      ...secrets('NOTION_TOKEN', 'NOTION_DATABASE_ID', 'WEBHOOK_SECRET')
    }
  }
})
