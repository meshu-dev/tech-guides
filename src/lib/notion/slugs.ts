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

  const clashing = new Set<string>()
  let slugs: Map<string, string>
  let found: boolean

  // A guide that stays at its old address takes that address from whoever asked for it, so go round until nothing changes
  do {
    found = false
    slugs = new Map()
    for (const page of ordered) {
      const old = stored.get(page.id)?.slug
      if (clashing.has(page.id) && old) slugs.set(page.id, old)
    }
    const taken = new Set(slugs.values())
    for (const page of ordered) {
      if (clashing.has(page.id)) continue
      if (taken.has(page.slug)) {
        clashing.add(page.id)
        found = true
      } else {
        taken.add(page.slug)
        slugs.set(page.id, page.slug)
      }
    }
  } while (found)

  const clashes: SlugClash[] = ordered
    .filter((page) => clashing.has(page.id))
    .map((page) => ({ title: page.title, slug: page.slug, keptSlug: slugs.get(page.id) ?? null }))

  return { slugs, clashes }
}
