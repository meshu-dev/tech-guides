import type { PageObjectResponse } from '@notionhq/client'

export type Post = {
  id: string
  title: string
  slug: string
  date: string | null
  /** The day the guide was published (YYYY-MM-DD) */
  publishedAt: string | null
  category: string
  /** The Notion Status property, or empty when the database has none */
  status: string
  summary: string
  /** When the page was last edited in Notion */
  editedAt: string
}

export type Property = PageObjectResponse['properties'][string]
