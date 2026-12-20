import type { PageObjectResponse } from '@notionhq/client'

export type Post = {
  id: string
  title: string
  slug: string
  date: string | null
  summary: string
  url: string
}

export type Property = PageObjectResponse['properties'][string]
