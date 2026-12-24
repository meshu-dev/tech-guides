import type { PageObjectResponse } from '@notionhq/client'
import type { PostRow } from '@/db/schema'
import type { PostStatus } from '@/lib/enums'

export type Post = {
  id: string
  category: string
  /** The id of the category's option in Notion, when Notion gave one */
  categoryNotionId: string | null
  title: string
  slug: string
  /** The Notion Status property. A guide without one, or with a status we do not know, is Not started. */
  status: PostStatus
  /** The day the guide was published (YYYY-MM-DD), when Notion has it */
  publishedAt: string | null
  /** When the page was created in Notion (ISO time) */
  createdAt: string
  /** When the page was last edited in Notion */
  editedAt: string
}

/** A row of the posts table, without its content, with the name and Notion id of its category, as the posts queries select it */
export type PostWithCategory = { post: Omit<PostRow, 'markdown' | 'html'>; category: string; categoryNotionId: string | null }

export type Property = PageObjectResponse['properties'][string]
