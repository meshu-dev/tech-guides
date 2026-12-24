import type { PageObjectResponse } from '@notionhq/client'
import { PostStatus, postStatuses } from '@/lib/enums'
import { fetchPages, findProperty, findTitle, plain } from '@/lib/notion/client'
import type { Post } from '@/lib/types'

// What is specific to the guides: which Notion properties mean what, and how a guide's content becomes HTML.

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

function toPost(page: PageObjectResponse): Post {
  const title = findTitle(page) ?? 'Untitled'
  // The slug comes from the URL property (a URL or text property), then the title
  const urlProperty = findProperty(page, 'url', 'url')?.url ?? plain(findProperty(page, 'url', 'rich_text')?.rich_text ?? [])
  // A whole address (https://site/my-guide) gives its last part
  const slug = slugify(urlProperty.replace(/\/+$/, '').split('/').pop() ?? '') || slugify(title) || page.id
  const category = findProperty(page, 'category', 'select')?.select
  const publishedAt = findProperty(page, 'date', 'date')?.date?.start ?? null
  const statusName = findProperty(page, 'status', 'status')?.status?.name ?? findProperty(page, 'status', 'select')?.select?.name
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
  const pages = await fetchPages({ tickedProperty: 'Published' })
  return pages.map(toPost).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
