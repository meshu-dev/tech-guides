import { Client, isFullPage, iteratePaginatedAPI } from '@notionhq/client'
import type { PageObjectResponse } from '@notionhq/client'
import { marked } from 'marked'
import { structureHeadings } from '@/lib/notion/headings'
import type { Property } from '@/lib/types'

// Nothing in this file knows what the pages are about, so it works for any Notion database.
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

export type FetchPagesOptions = {
  /** The name of a checkbox property. When the database has one, only the pages where it is ticked are returned. */
  tickedProperty?: string
}

/** Every page of the database. */
export async function fetchPages({ tickedProperty }: FetchPagesOptions = {}): Promise<PageObjectResponse[]> {
  const notion = client()

  // Notion databases hold their rows in a "data source"; use the first one
  const database = await notion.databases.retrieve({ database_id: databaseId })
  if (!('data_sources' in database) || database.data_sources.length === 0) {
    throw new Error('That Notion database has no data source the integration can see. Share it with the integration.')
  }
  const dataSource = database.data_sources[0].id

  const schema = await notion.dataSources.retrieve({ data_source_id: dataSource })
  const checkbox =
    tickedProperty &&
    Object.entries(schema.properties).find(
      ([name, property]) => name.toLowerCase() === tickedProperty.toLowerCase() && property.type === 'checkbox'
    )

  const pages: PageObjectResponse[] = []
  for await (const page of iteratePaginatedAPI(notion.dataSources.query, {
    data_source_id: dataSource,
    ...(checkbox && { filter: { property: checkbox[0], checkbox: { equals: true } } })
  })) {
    if (isFullPage(page)) pages.push(page)
  }
  return pages
}

/** A page's content as markdown, straight from Notion's API. */
export async function getPageMarkdown(id: string): Promise<string> {
  const page = await client().pages.retrieveMarkdown({ page_id: id })
  if (page.truncated) console.warn(`Notion truncated the markdown for page ${id}`)
  return page.markdown
}

/** The text of Notion's rich text. */
export const plain = (items: { plain_text: string }[]) => items.map((item) => item.plain_text).join('')

/** The property with this name (any letter case) and type, or undefined when the page has none. */
export function findProperty<T extends Property['type']>(page: PageObjectResponse, name: string, type: T) {
  return Object.entries(page.properties).find(([key, value]) => key.toLowerCase() === name.toLowerCase() && value.type === type)?.[1] as
    | Extract<Property, { type: T }>
    | undefined
}

/** The page's title, from whichever property is the title. */
export function findTitle(page: PageObjectResponse): string | undefined {
  const property = Object.values(page.properties).find((value) => value.type === 'title')
  return property?.type === 'title' ? plain(property.title) : undefined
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
