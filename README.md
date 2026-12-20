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
| Slug | Text | Optional; defaults to the title as a slug |
| Date | Date | Optional; newest first |
| Summary | Text | Optional; shown on the home page |

`NOTION_BASE_URL` is only for pointing tests at a fake Notion API.
