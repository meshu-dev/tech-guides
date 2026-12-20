import type { PageObjectResponse } from '@notionhq/client'

export type Post = {
  id: string
  title: string
  slug: string
  date: string | null
  category: string
  summary: string
  url: string
  /** When the page was last edited in Notion */
  editedAt: string
}

export type Property = PageObjectResponse['properties'][string]
