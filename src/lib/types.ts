import type { PageObjectResponse } from '@notionhq/client'
import type { PostStatus } from '@/lib/enums'

export type Post = {
  id: string
  title: string
  slug: string
  date: string | null
  /** The day the guide was published (YYYY-MM-DD) */
  publishedAt: string | null
  category: string
  /** The id of the category's option in Notion, when Notion gave one */
  categoryNotionId: string | null
  /** The Notion Status property. A guide without one, or with a status we do not know, is Not started. */
  status: PostStatus
  /** When the page was last edited in Notion */
  editedAt: string
}

export type Property = PageObjectResponse['properties'][string]
