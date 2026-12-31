[![CI](https://github.com/meshu-dev/tech-guides/actions/workflows/ci.yml/badge.svg)](https://github.com/meshu-dev/tech-guides/actions)&nbsp;&nbsp;
[![Deploy](https://github.com/meshu-dev/tech-guides/actions/workflows/deploy.yml/badge.svg)](https://github.com/meshu-dev/tech-guides/actions)

# Tech Guides

Setup guides for machines, servers and tools, written in Notion and published with Astro. A sync copies the Notion database into SQLite (or Cloudflare D1) and copies each guide's images to R2. The pages are built from the database, never from Notion directly.

## Getting started

Needs Node 22 (see `.node-version`).

```sh
npm install
cp .env.example .env   # fill in the values
npm run db:migrate
npm run db:seed        # sample guides, to try the site without Notion
npm run dev            # http://localhost:4322
```

Restart the dev server after changing `.env`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Build for Node into `dist/` |
| `npm start` | Run the built server |
| `npm run build:cloudflare` | Build the Cloudflare Worker |
| `npm run check` | Lint, type check and format check |
| `npm test`, `npm run test:coverage` | Unit tests |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run db:generate` | Make a migration from a schema change |
| `npm run db:migrate` | Apply migrations to the local database |
| `npm run db:seed` | Add the sample guides |
| `npm run db:studio` | Browse the database |

The browser tests in `e2e/` build the site from the sample guides in their own database (`data/e2e.db`). Run `npx playwright install chromium` once first.

## Project layout

| Folder | What is in it |
| --- | --- |
| `src/pages/` | The pages and the sync webhook (`api/sync.ts`) |
| `src/components/`, `src/layouts/` | Astro and Svelte components |
| `src/db/` | Schema, queries, database drivers and seed data |
| `src/lib/cache/` | Caching the pages on Cloudflare and clearing them |
| `src/lib/notion/` | Reading from Notion and syncing it |
| `src/lib/storage/` | Copying images to R2 |
| `src/lib/ui/` | Helpers used by the pages |
| `src/lib/utils/` | Small helpers shared across the folders |

## Notion setup

1. Create an integration at https://www.notion.so/profile/integrations and copy its token.
2. In the guides database, open `...` → **Connections** and add the integration.
3. Fill in `NOTION_TOKEN` and `NOTION_DATABASE_ID` (the 32-character ID in the database URL) in `.env`.

Database properties (names are not case sensitive):

| Property | Type | Notes |
| --- | --- | --- |
| Name (any title property) | Title | The guide's title |
| Status | Status or select | Only guides with the status `Done` are shown |
| Category | Select | Optional; defaults to `Misc` |
| URL | URL or text | Optional; the guide's address, defaults to the title as a slug. If two pages ask for one address, the guide already there (or the oldest page) keeps it and the sync lists the other under `slugClashes` |
| Published | Date | Optional; the date shown on the guide and used to sort, defaults to the day the page was created. A guide with a future date stays hidden until that day (UTC) |
| Published | Checkbox | An alternative to the date above: when `Published` is a checkbox instead, only ticked pages are synced, and guides that are unticked are removed |

`NOTION_BASE_URL` is only for pointing tests at a fake Notion API.

## Syncing

With the server running:

```sh
curl -X POST "http://localhost:4322/api/sync?wait=true" -H "Authorization: Bearer $WEBHOOK_SECRET"
```

Without `?wait=true` it answers straight away and syncs in the background. A sync fetches only new and edited pages. The site built by `npm run build` is static, so build it again after a sync to see the changes; the dev server and the Cloudflare site show them straight away.

On Cloudflare the sync also runs by itself once a day, at 07:00 UTC, from a [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) set in [cloudflare.config.ts](cloudflare.config.ts). Call the webhook to see a change sooner.

## Caching

On Cloudflare the list and guide pages are kept in [Workers Cache](https://developers.cloudflare.com/workers/cache/). Pages are kept until a sync clears them (a year at most). Every sync, from the webhook or the daily Cron Trigger, does that, so new and edited guides show as soon as it has run. A guide dated in the future appears with the first sync on or after its day (UTC). A deploy starts with an empty cache. "Not found" pages are never cached.

A change made to the D1 database by hand shows after the next sync. The dev server and the Node build cache nothing.

## Deploying to Cloudflare

On Cloudflare the site runs as a Worker that reads its guides from a **D1** database and copies images to an **R2** bucket bound to the Worker. Locally nothing changes: `npm run dev` and `npm run build` use the SQLite file and the R2 S3 API. Setting `DEPLOY_TARGET=cloudflare` (`npm run build:cloudflare`) builds the Cloudflare version instead, with every page rendered on demand, because D1 can only be read from inside the Worker. [astro.config.mjs](astro.config.mjs) swaps the database module (`src/db/d1.ts`) and the image bucket module (`src/lib/storage/bucket-r2.ts`) for the Cloudflare ones, and [cloudflare.config.ts](cloudflare.config.ts) declares the bindings.

Pushing a version tag (`git tag v0.2.0 && git push origin v0.2.0`), or running **Deploy** by hand from the Actions tab, runs `.github/workflows/deploy.yml`: it checks that CI passed for that commit, builds, applies the Drizzle migrations in `drizzle/` to D1 and deploys.

The guides are not part of a deploy. Fill the D1 database from Notion by calling the webhook on the deployed site, the same as locally, and call it again whenever Notion changes (a sync shows on the site straight away):

```sh
curl -X POST https://<your-worker>/api/sync -H "Authorization: Bearer $WEBHOOK_SECRET"
```

One-time setup:

1. Create the database and note its ID: `npx cf d1 create --name tech-guides`
2. Make an R2 bucket and turn on public access for it (an r2.dev address or a custom domain).
3. In a GitHub environment named **Production**, add
   - Secrets: `CLOUDFLARE_API_TOKEN` (the "Edit Cloudflare Workers" template, plus D1 edit), `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`, `NOTION_TOKEN`, `NOTION_DATABASE_ID`, `WEBHOOK_SECRET`
   - Variables: `R2_BUCKET` (the bucket's name), `R2_PUBLIC_URL`, `SITE_URL` (the site's public address, for canonical links)

To try the Cloudflare build on your own machine, put `NOTION_TOKEN`, `NOTION_DATABASE_ID` and `WEBHOOK_SECRET` in a `.dev.vars` file, set `DEPLOY_TARGET=cloudflare`, `D1_DATABASE_ID` (any UUID) and the variables above, then run `npx cf d1 migrations apply "$D1_DATABASE_ID" --local --dir drizzle`, `npm run build:cloudflare` and `npx astro preview`.

Limits to know about: a Worker allows a limited number of outgoing requests per call (50 on the free plan, 1000 on the paid one). The first sync makes one Notion request and a few image requests per guide, so a large database may need the paid plan or several calls; later syncs only fetch changed guides. A sync saves guides a few at a time, so one that is cut short is continued by calling it again.
