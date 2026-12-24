import type { Post } from '@/lib/types'

export type SlugClash = {
  title: string
  /** The address the page asked for, which another guide already has */
  slug: string
  /** The address the guide stays at, or null for a new guide, which is not stored */
  keptSlug: string | null
}

/**
 * Decides which address each page gets, because two guides cannot share one. The guide already at an address keeps it,
 * otherwise the oldest page gets it. A stored guide that loses stays at its old address; a new one is left out.
 */
export function assignSlugs(pages: Post[], stored: Map<string, { slug: string }>) {
  const holds = (page: Post) => Number(stored.get(page.id)?.slug === page.slug)
  const ordered = [...pages].sort((a, b) => holds(b) - holds(a) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))

  const owners = new Map<string, Post>()
  const clashing = new Set<Post>()

  // A stored guide that loses goes back to its old address, moving on whoever had just taken it. A page moved back is
  // never moved again, because no other stored guide has that old address.
  const lose = (page: Post) => {
    clashing.add(page)
    const old = stored.get(page.id)?.slug
    if (!old) return
    const evicted = owners.get(old)
    owners.set(old, page)
    if (evicted) lose(evicted)
  }

  for (const page of ordered) {
    if (owners.has(page.slug)) lose(page)
    else owners.set(page.slug, page)
  }

  const slugs = new Map([...owners].map(([slug, page]) => [page.id, slug]))
  const clashes: SlugClash[] = ordered
    .filter((page) => clashing.has(page))
    .map((page) => ({ title: page.title, slug: page.slug, keptSlug: slugs.get(page.id) ?? null }))

  return { slugs, clashes }
}
