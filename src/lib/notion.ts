import { Client, isFullPage, iteratePaginatedAPI } from '@notionhq/client'
import type { PageObjectResponse } from '@notionhq/client'
import { marked } from 'marked'
import type { Post, Property } from './types'

const token = import.meta.env.NOTION_TOKEN
// Accepts a bare ID, a dashed ID, or a whole pasted URL: the database ID is the first 32 hex characters
const databaseId = (import.meta.env.NOTION_DATABASE_ID ?? '').replace(/-/g, '').match(/[0-9a-f]{32}/i)?.[0] ?? ''

function client() {
  if (!token || !databaseId) {
    throw new Error('Set NOTION_TOKEN and NOTION_DATABASE_ID (see .env.example)')
  }
  // NOTION_BASE_URL is only for pointing tests at a fake API
  return new Client({ auth: token, baseUrl: import.meta.env.NOTION_BASE_URL })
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
    summary: plain(find('summary', 'rich_text')?.rich_text ?? []),
    url: page.url
  }
}

/** Published posts, newest first. If the database has a "Published" checkbox only ticked posts are built, otherwise every page is. */
export async function getPosts(): Promise<Post[]> {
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

  return pages.map(toPost).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
}

/** The post's content as markdown, straight from Notion's API. */
export async function getPostMarkdown(id: string): Promise<string> {
  const page = await client().pages.retrieveMarkdown({ page_id: id })
  if (page.truncated) console.warn(`Notion truncated the markdown for page ${id}`)
  return page.markdown
}

// Notion tags with nothing to show; browsers would treat them as unclosed elements
const emptyTags = /<(empty-block|table_of_contents)\b[^>]*\/>/g

/** The post's content as HTML. */
export async function getPostHtml(id: string): Promise<string> {
  const markdown = (await getPostMarkdown(id)).replace(emptyTags, '')
  return marked.parse(markdown, { async: false })
}
