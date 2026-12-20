import { Client, isFullPage, iteratePaginatedAPI } from '@notionhq/client'
import type { PageObjectResponse } from '@notionhq/client'
import { NotionToMarkdown } from 'notion-to-md'
import { marked } from 'marked'

export type Post = {
  id: string
  title: string
  slug: string
  date: string | null
  summary: string
  url: string
}

type Property = PageObjectResponse['properties'][string]

const token = import.meta.env.NOTION_TOKEN
const databaseId = import.meta.env.NOTION_DATABASE_ID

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
    date: find('date', 'date')?.date?.start ?? null,
    summary: plain(find('summary', 'rich_text')?.rich_text ?? []),
    url: page.url
  }
}

// Notion databases hold their rows in a "data source"; use the first one
async function dataSourceId(notion: Client) {
  const database = await notion.databases.retrieve({ database_id: databaseId })
  if (!('data_sources' in database) || database.data_sources.length === 0) {
    throw new Error('That Notion database has no data source the integration can see. Share it with the integration.')
  }
  return database.data_sources[0].id
}

/** Published posts, newest first. A post is published when its "Published" checkbox is ticked. */
export async function getPosts(): Promise<Post[]> {
  const notion = client()
  const pages: PageObjectResponse[] = []

  for await (const page of iteratePaginatedAPI(notion.dataSources.query, {
    data_source_id: await dataSourceId(notion),
    filter: { property: 'Published', checkbox: { equals: true } }
  })) {
    if (isFullPage(page)) pages.push(page)
  }

  return pages.map(toPost).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
}

/** The post's Notion blocks as HTML. */
export async function getPostHtml(id: string): Promise<string> {
  const n2m = new NotionToMarkdown({ notionClient: client() })
  const blocks = await n2m.pageToMarkdown(id)
  return marked.parse(n2m.toMarkdownString(blocks).parent ?? '', { async: false })
}
