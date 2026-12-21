import { Client, isFullPage, iteratePaginatedAPI } from '@notionhq/client'
import type { PageObjectResponse } from '@notionhq/client'
import { marked } from 'marked'
import { structureHeadings } from './headings'
import type { Post, Property } from './types'

// Read at runtime (process.env) when the built server runs, and from .env (import.meta.env) in dev and builds
const token = process.env.NOTION_TOKEN ?? import.meta.env.NOTION_TOKEN
// Accepts a bare ID, a dashed ID, or a whole pasted URL: the database ID is the first 32 hex characters
const databaseId = (process.env.NOTION_DATABASE_ID ?? import.meta.env.NOTION_DATABASE_ID ?? '').replace(/-/g, '').match(/[0-9a-f]{32}/i)?.[0] ?? ''

function client() {
  if (!token || !databaseId) {
    throw new Error('Set NOTION_TOKEN and NOTION_DATABASE_ID (see .env.example)')
  }
  // NOTION_BASE_URL is only for pointing tests at a fake API
  return new Client({ auth: token, baseUrl: process.env.NOTION_BASE_URL ?? import.meta.env.NOTION_BASE_URL })
}

const plain = (items: { plain_text: string }[]) => items.map((item) => item.plain_text).join('')

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

function toPost(page: PageObjectResponse): Post {
  const properties = Object.entries(page.properties)
  const find = <T extends Property['type']>(name: string, type: T) =>
    properties.find(([key, value]) => key.toLowerCase() === name && value.type === type)?.[1] as
      | Extract<Property, { type: T }>
      | undefined

  const titleProperty = properties.find(([, value]) => value.type === 'title')?.[1] as Extract<Property, { type: 'title' }> | undefined
  const title = titleProperty ? plain(titleProperty.title) : 'Untitled'
  const slug = slugify(plain(find('slug', 'rich_text')?.rich_text ?? [])) || slugify(title) || page.id

  return {
    id: page.id,
    title,
    slug,
    date: find('date', 'date')?.date?.start ?? page.created_time.slice(0, 10),
    category: find('category', 'select')?.select?.name ?? 'Misc',
    summary: plain(find('summary', 'rich_text')?.rich_text ?? []),
    url: page.url,
    editedAt: page.last_edited_time
  }
}

let cached: Promise<Post[]> | undefined

/**
 * Published posts, newest first. Every page of the site asks for the list (the sidebar shows category counts), so a
 * build fetches it once. The dev server fetches it each time so edits in Notion show up on reload.
 */
export function getPosts(): Promise<Post[]> {
  if (import.meta.env.DEV) return fetchPosts()
  return (cached ??= fetchPosts())
}

/** Fetches the list from Notion, newest first. If the database has a "Published" checkbox only ticked posts are returned, otherwise every page is. */
export async function fetchPosts(): Promise<Post[]> {
  const notion = client()

  // Notion databases hold their rows in a "data source"; use the first one
  const database = await notion.databases.retrieve({ database_id: databaseId })
  if (!('data_sources' in database) || database.data_sources.length === 0) {
    throw new Error('That Notion database has no data source the integration can see. Share it with the integration.')
  }
  const dataSource = database.data_sources[0].id

  const schema = await notion.dataSources.retrieve({ data_source_id: dataSource })
  const published = Object.entries(schema.properties).find(
    ([name, property]) => name.toLowerCase() === 'published' && property.type === 'checkbox'
  )

  const pages: PageObjectResponse[] = []
  for await (const page of iteratePaginatedAPI(notion.dataSources.query, {
    data_source_id: dataSource,
    ...(published && { filter: { property: published[0], checkbox: { equals: true } } })
  })) {
    if (isFullPage(page)) pages.push(page)
  }

  return withUniqueSlugs(pages.map(toPost).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')))
}

// Two pages can have the same title; the older one gets -2, -3, … so every post keeps its own address
function withUniqueSlugs(posts: Post[]): Post[] {
  const used = new Set<string>()
  return posts.map((post) => {
    let slug = post.slug
    for (let n = 2; used.has(slug); n++) slug = `${post.slug}-${n}`
    used.add(slug)
    return { ...post, slug }
  })
}

/** The post's content as markdown, straight from Notion's API. */
export async function getPostMarkdown(id: string): Promise<string> {
  const page = await client().pages.retrieveMarkdown({ page_id: id })
  if (page.truncated) console.warn(`Notion truncated the markdown for page ${id}`)
  return page.markdown
}

// Notion tags with nothing to show; browsers would treat them as unclosed elements
const emptyTags = /<empty-block\b[^>]*\/>/g

// A table-of-contents block has no content of its own; leave a marker where it was so the contents can be built there
const contentsBlock = /<table_of_contents\b[^>]*\/>/g

/** Notion's markdown as HTML, with its headings structured below the page title (see structureHeadings). */
export function markdownToHtml(markdown: string): string {
  const cleaned = markdown.replace(emptyTags, '').replace(contentsBlock, '\n<!--contents-->\n')
  return structureHeadings(marked.parse(cleaned, { async: false }))
}

/** The post's content as HTML. */
export async function getPostHtml(id: string): Promise<string> {
  return markdownToHtml(await getPostMarkdown(id))
}
