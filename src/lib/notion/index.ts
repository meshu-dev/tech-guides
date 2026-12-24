import { Client, isFullPage, iteratePaginatedAPI } from '@notionhq/client'
import type { PageObjectResponse } from '@notionhq/client'
import { marked } from 'marked'
import { PostStatus, postStatuses } from '@/lib/enums'
import { structureHeadings } from '@/lib/notion/headings'
import type { Post, Property } from '@/lib/types'

// Read at runtime (process.env) when the built server runs, and from .env (import.meta.env) in dev and builds
const token = process.env.NOTION_TOKEN ?? import.meta.env?.NOTION_TOKEN
// Accepts a bare ID, a dashed ID, or a whole pasted URL: the database ID is the first 32 hex characters
const databaseId =
  (process.env.NOTION_DATABASE_ID ?? import.meta.env?.NOTION_DATABASE_ID ?? '').replace(/-/g, '').match(/[0-9a-f]{32}/i)?.[0] ?? ''

function client() {
  if (!token || !databaseId) {
    throw new Error('Set NOTION_TOKEN and NOTION_DATABASE_ID (see .env.example)')
  }
  // NOTION_BASE_URL is only for pointing tests at a fake API
  return new Client({ auth: token, baseUrl: process.env.NOTION_BASE_URL ?? import.meta.env?.NOTION_BASE_URL })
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
    properties.find(([key, value]) => key.toLowerCase() === name && value.type === type)?.[1] as Extract<Property, { type: T }> | undefined

  const titleProperty = properties.find(([, value]) => value.type === 'title')?.[1] as Extract<Property, { type: 'title' }> | undefined
  const title = titleProperty ? plain(titleProperty.title) : 'Untitled'
  // The slug comes from the URL property (a URL or text property), then the title
  const urlProperty = find('url', 'url')?.url ?? plain(find('url', 'rich_text')?.rich_text ?? [])
  // A whole address (https://site/my-guide) gives its last part
  const slug = slugify(urlProperty.replace(/\/+$/, '').split('/').pop() ?? '') || slugify(title) || page.id
  const category = find('category', 'select')?.select
  const publishedAt = find('date', 'date')?.date?.start ?? null
  const statusName = find('status', 'status')?.status?.name ?? find('status', 'select')?.select?.name
  const status = postStatuses.find((known) => known === statusName) ?? PostStatus.NotStarted

  return {
    id: page.id,
    category: category?.name ?? 'Misc',
    categoryNotionId: category?.id ?? null,
    title,
    slug,
    status,
    publishedAt,
    createdAt: page.created_time,
    editedAt: page.last_edited_time
  }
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

  return pages.map(toPost).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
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
