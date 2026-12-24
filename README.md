# Astro Starter Kit: Minimal

```sh
npm create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).

## Notion blog

Posts come from a Notion database at build time, and the site is built as static HTML.

1. Create an integration at https://www.notion.so/profile/integrations and copy its token.
2. In the blog database, open `...` → **Connections** and add the integration.
3. Copy `.env.example` to `.env` and fill in `NOTION_TOKEN` and `NOTION_DATABASE_ID` (the 32-character ID in the database URL).
4. `npm run build` writes the site to `dist/`. `npm run dev` fetches live from Notion on each request.

Database properties (names are not case sensitive):

| Property | Type | Notes |
| --- | --- | --- |
| Name (any title property) | Title | Post title |
| Published | Checkbox | Only ticked posts are built |
| URL | URL or text | Optional; the guide's address, defaults to the title as a slug. If two pages ask for one address, the guide already there (or the oldest page) keeps it and the sync lists the other under `slugClashes` |
| Status | Status or select | Optional; stored as the guide's status |
| Date | Date | Optional; becomes the guide's published date |

`NOTION_BASE_URL` is only for pointing tests at a fake Notion API.

## Deploying to Cloudflare

On Cloudflare the site runs as a Worker that reads its guides from a **D1** database and copies images to an **R2** bucket bound to the Worker. Locally nothing changes: `npm run dev` and `npm run build` use the SQLite file and the R2 S3 API. Setting `DEPLOY_TARGET=cloudflare` (`npm run build:cloudflare`) builds the Cloudflare version instead, with every page rendered on demand, because D1 can only be read from inside the Worker. [astro.config.mjs](astro.config.mjs) swaps the database module (`src/db/d1.ts`) and the image bucket module (`src/lib/storage/bucket-r2.ts`) for the Cloudflare ones, and [cloudflare.config.ts](cloudflare.config.ts) declares the bindings.

Pushing a version tag (`git tag v0.2.0 && git push origin v0.2.0`), or running **Deploy** by hand from the Actions tab, runs `.github/workflows/deploy.yml`: it checks that CI passed for that commit, applies the Drizzle migrations in `drizzle/` to D1, builds and deploys.

The guides are not part of a deploy. Fill the D1 database from Notion by calling the webhook on the deployed site, the same as locally, and call it again whenever Notion changes (a sync shows on the site straight away):

```sh
curl -X POST https://<your-worker>/api/sync -H "Authorization: Bearer $WEBHOOK_SECRET"
```

One-time setup:

1. Create the database and note its ID: `npx cf d1 create --name tech-guides`
2. Make an R2 bucket and turn on public access for it (an r2.dev address or a custom domain).
3. In a GitHub environment named **Production**, add
   - Secrets: `CLOUDFLARE_API_TOKEN` (the "Edit Cloudflare Workers" template, plus D1 edit), `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`, `NOTION_TOKEN`, `NOTION_DATABASE_ID`, `WEBHOOK_SECRET`
   - Variables: `R2_BUCKET` (the bucket's name), `R2_PUBLIC_URL`

To try the Cloudflare build on your own machine, put `NOTION_TOKEN` and `WEBHOOK_SECRET` in a `.dev.vars` file, set `DEPLOY_TARGET=cloudflare`, `D1_DATABASE_ID` (any UUID) and the variables above, then run `npx cf d1 migrations apply "$D1_DATABASE_ID" --local --dir drizzle`, `npm run build:cloudflare` and `npx astro preview`.

Limits to know about: a Worker allows a limited number of outgoing requests per call (50 on the free plan, 1000 on the paid one). The first sync makes one Notion request and a few image requests per guide, so a large database may need the paid plan or several calls; later syncs only fetch changed guides. A sync saves guides a few at a time, so one that is cut short is continued by calling it again.
