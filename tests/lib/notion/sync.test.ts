import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { categories, posts } from '@/db/schema'
import type { Post } from '@/lib/types'

const mocks = vi.hoisted(() => ({
  fetchPosts: vi.fn(),
  getPostMarkdown: vi.fn(),
  imageStore: vi.fn(),
  hasUnstoredImages: vi.fn(),
  store: vi.fn(),
  purgePages: vi.fn()
}))

vi.mock('@/lib/notion/posts', () => ({ fetchPosts: mocks.fetchPosts }))
vi.mock('@/lib/notion/client', () => ({
  getPageMarkdown: mocks.getPostMarkdown,
  markdownToHtml: (markdown: string) => `<p>${markdown}</p>`
}))
vi.mock('@/lib/storage/images', () => ({ imageStore: mocks.imageStore }))
vi.mock('@/lib/cache/purge', () => ({ purgePages: mocks.purgePages }))

const { isSyncing, syncPosts } = await import('@/lib/notion/sync')

const page = (id: string, overrides: Partial<Post> = {}): Post => ({
  id,
  title: `Guide ${id}`,
  slug: `guide-${id}`,
  createdAt: '2026-01-01T09:00:00.000Z',
  category: 'Dev',
  categoryNotionId: 'notion-dev',
  status: 'Done',
  publishedAt: '2026-01-01',
  editedAt: '2026-02-02T00:00:00.000Z',
  ...overrides
})

const stored = () => db.select().from(posts).all()

beforeEach(() => {
  db.delete(posts).run()
  db.delete(categories).run()
  mocks.fetchPosts.mockReset().mockResolvedValue([])
  mocks.getPostMarkdown.mockReset().mockImplementation(async (id: string) => `markdown of ${id}`)
  mocks.hasUnstoredImages.mockReset().mockReturnValue(false)
  mocks.store.mockReset().mockImplementation(async (markdown: string) => ({
    markdown: `${markdown} (images stored)`,
    summary: { uploaded: 1, reused: 2, failed: 0 }
  }))
  mocks.purgePages.mockReset().mockResolvedValue(undefined)
  mocks.imageStore.mockReset().mockReturnValue({ hasUnstoredImages: mocks.hasUnstoredImages, store: mocks.store })
})

describe('syncPosts', () => {
  it('stores new pages with their markdown and html', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ total: 2, created: 2, updated: 0, unchanged: 0, removed: 0, contentFetched: 2 })
    expect(result.images).toEqual({ uploaded: 2, reused: 4, failed: 0 })
    expect(typeof result.seconds).toBe('number')

    const [a] = await db.select().from(posts).where(eq(posts.notionPageId, 'a'))
    expect(a).toMatchObject({
      title: 'Guide a',
      slug: 'guide-a',
      status: 'Done',
      publishedAt: '2026-01-01',
      notionPageId: 'a',
      markdown: 'markdown of a (images stored)',
      html: '<p>markdown of a (images stored)</p>',
      createdAt: new Date('2026-01-01T09:00:00.000Z'),
      updatedAt: new Date('2026-02-02T00:00:00.000Z')
    })
  })

  it('links each guide to its category, sharing one row per category', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b'), page('c', { category: 'Home Lab', categoryNotionId: 'notion-lab' })])

    // Act
    await syncPosts()

    // Assert
    const rows = db
      .select({ id: posts.notionPageId, category: categories.name })
      .from(posts)
      .innerJoin(categories, eq(posts.categoryId, categories.id))
      .orderBy(posts.notionPageId)
      .all()
    expect(rows).toEqual([
      { id: 'a', category: 'Dev' },
      { id: 'b', category: 'Dev' },
      { id: 'c', category: 'Home Lab' }
    ])
    expect(db.select().from(categories).all()).toHaveLength(2)
  })

  it('gives each category a UUID and the id of its option in Notion', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b', { category: 'Misc', categoryNotionId: null })])

    // Act
    await syncPosts()

    // Assert
    const rows = db.select().from(categories).orderBy(categories.name).all()
    expect(rows.map((row) => row.name)).toEqual(['Dev', 'Misc'])
    expect(rows.map((row) => row.notionId)).toEqual(['notion-dev', null])
    expect(rows[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('fills in the Notion id of a category that was stored without one', async () => {
    // Arrange
    db.insert(categories).values({ id: 'cat-dev', name: 'Dev' }).run()
    mocks.fetchPosts.mockResolvedValue([page('a')])

    // Act
    await syncPosts()

    // Assert
    expect(db.select().from(categories).all()).toEqual([{ id: 'cat-dev', notionId: 'notion-dev', name: 'Dev' }])
  })

  it('renames a category when its option is renamed in Notion', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    const [before] = db.select().from(categories).all()
    mocks.fetchPosts.mockResolvedValue([page('a', { category: 'Development', editedAt: '2026-03-03T00:00:00.000Z' })])

    // Act
    await syncPosts()

    // Assert
    expect(db.select().from(categories).all()).toEqual([{ id: before.id, notionId: 'notion-dev', name: 'Development' }])
  })

  it('moves a guide to another category when it changes in Notion', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([
      page('a', { category: 'Tech', categoryNotionId: 'notion-tech', editedAt: '2026-03-03T00:00:00.000Z' })
    ])

    // Act
    await syncPosts()

    // Assert
    const [row] = db.select({ category: categories.name }).from(posts).innerJoin(categories, eq(posts.categoryId, categories.id)).all()
    expect(row.category).toBe('Tech')
  })

  it('gives each guide its own UUID and keeps it when the guide is synced again', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])
    await syncPosts()
    const before = new Map(stored().map((row) => [row.notionPageId, row.id]))
    mocks.fetchPosts.mockResolvedValue([page('a', { title: 'Renamed', editedAt: '2026-03-03T00:00:00.000Z' }), page('b')])

    // Act
    await syncPosts()

    // Assert
    const after = new Map(stored().map((row) => [row.notionPageId, row.id]))
    expect(after).toEqual(before)
    expect(before.get('a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(before.get('a')).not.toBe(before.get('b'))
  })

  it('stops before changing anything when the image settings are missing', async () => {
    // Arrange
    mocks.imageStore.mockImplementation(() => {
      throw new Error('Set R2_BUCKET to store images in R2')
    })

    // Act
    const result = syncPosts()

    // Assert
    await expect(result).rejects.toThrow('R2_BUCKET')
    expect(mocks.fetchPosts).not.toHaveBeenCalled()
  })

  it('does not fetch content again for pages that have not changed', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    mocks.getPostMarkdown.mockClear()

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ created: 0, updated: 0, unchanged: 1, contentFetched: 0 })
    expect(mocks.getPostMarkdown).not.toHaveBeenCalled()
    expect(stored()[0].markdown).toBe('markdown of a (images stored)')
  })

  it('fetches again and updates a page edited in Notion', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([page('a', { title: 'Renamed', editedAt: '2026-03-03T00:00:00.000Z' })])
    mocks.getPostMarkdown.mockResolvedValue('new text')

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ created: 0, updated: 1, unchanged: 0, contentFetched: 1 })
    expect(stored()[0]).toMatchObject({
      title: 'Renamed',
      markdown: 'new text (images stored)',
      updatedAt: new Date('2026-03-03T00:00:00.000Z')
    })
  })

  it('tries again for a page whose images were not all copied', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    mocks.hasUnstoredImages.mockReturnValue(true)

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ updated: 1, contentFetched: 1 })
  })

  it('fetches content for a stored row that has none yet', async () => {
    // Arrange
    db.insert(categories).values({ id: 'cat-dev', name: 'Dev' }).run()
    db.insert(posts)
      .values({
        id: 'a',
        notionPageId: 'a',
        categoryId: 'cat-dev',
        title: 'A',
        slug: 'guide-a',
        markdown: null,
        html: null,
        updatedAt: new Date('2026-02-02T00:00:00.000Z')
      })
      .run()
    mocks.fetchPosts.mockResolvedValue([page('a')])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ created: 0, updated: 1 })
    expect(stored()[0].html).toContain('markdown of a')
  })

  it('also fills in a row that has markdown but no html', async () => {
    // Arrange
    db.insert(categories).values({ id: 'cat-dev', name: 'Dev' }).run()
    db.insert(posts)
      .values({
        id: 'a',
        notionPageId: 'a',
        categoryId: 'cat-dev',
        title: 'A',
        slug: 'guide-a',
        markdown: 'text',
        html: null,
        updatedAt: new Date('2026-02-02T00:00:00.000Z')
      })
      .run()
    mocks.fetchPosts.mockResolvedValue([page('a')])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ updated: 1 })
  })

  it('removes guides that are no longer in Notion', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([page('a')])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ removed: 1, unchanged: 1 })
    expect(stored().map((row) => row.notionPageId)).toEqual(['a'])
  })

  it('keeps what is stored when Notion returns no pages', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ total: 0, removed: 0 })
    expect(stored()).toHaveLength(1)
  })

  it('handles more pages than it fetches at once', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue(Array.from({ length: 8 }, (_, i) => page(`p${i}`)))
    let active = 0
    let peak = 0
    mocks.getPostMarkdown.mockImplementation(async (id: string) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active--
      return `markdown of ${id}`
    })

    // Act
    const result = await syncPosts()

    // Assert
    expect(result.created).toBe(8)
    expect(peak).toBeLessThanOrEqual(3)
    expect(stored()).toHaveLength(8)
  })

  it('shares one sync between callers that overlap', async () => {
    // Arrange
    let release!: (pages: Post[]) => void
    mocks.fetchPosts.mockReturnValue(new Promise<Post[]>((resolve) => (release = resolve)))

    // Act
    const first = syncPosts()
    const second = syncPosts()
    const runningDuring = isSyncing()
    release([page('a')])
    await first

    // Assert
    expect(second).toBe(first)
    expect(runningDuring).toBe(true)
    expect(mocks.fetchPosts).toHaveBeenCalledOnce()
    expect(isSyncing()).toBe(false)
  })

  it('can sync again after a failure', async () => {
    // Arrange
    mocks.fetchPosts.mockRejectedValueOnce(new Error('Notion is down'))
    const failed = syncPosts()
    await expect(failed).rejects.toThrow('Notion is down')
    mocks.fetchPosts.mockResolvedValue([page('a')])

    // Act
    const result = await syncPosts()

    // Assert
    expect(isSyncing()).toBe(false)
    expect(result.created).toBe(1)
  })

  it('saves the guides it has fetched when a later one fails', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue(Array.from({ length: 5 }, (_, i) => page(`p${i}`)))
    mocks.getPostMarkdown.mockImplementation(async (id: string) => {
      if (id === 'p4') throw new Error('Too many requests')
      return `markdown of ${id}`
    })

    // Act
    const result = syncPosts()

    // Assert
    await expect(result).rejects.toThrow('Too many requests')
    expect(
      stored()
        .map((row) => row.notionPageId)
        .sort()
    ).toEqual(['p0', 'p1', 'p2'])
  })

  it('leaves out a new page whose address an older one has, and reports it', async () => {
    // Arrange
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.fetchPosts.mockResolvedValue([
      page('b', { slug: 'same', createdAt: '2026-02-01T00:00:00.000Z' }),
      page('a', { slug: 'same' }),
      page('c')
    ])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result).toMatchObject({ total: 3, created: 2, unchanged: 0 })
    expect(result.slugClashes).toEqual([{ title: 'Guide b', slug: 'same', keptSlug: null }])
    expect(
      stored()
        .map((row) => row.notionPageId)
        .sort()
    ).toEqual(['a', 'c'])
  })

  it('keeps a stored guide at its old address when it asks for a taken one', async () => {
    // Arrange
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([
      page('a'),
      page('b', { slug: 'guide-a', title: 'Edited', editedAt: '2026-03-03T00:00:00.000Z' }),
      page('c', { slug: 'guide-b' })
    ])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result.slugClashes).toEqual([
      { title: 'Edited', slug: 'guide-a', keptSlug: 'guide-b' },
      { title: 'Guide c', slug: 'guide-b', keptSlug: null }
    ])
    expect(stored().find((row) => row.notionPageId === 'b')).toMatchObject({ slug: 'guide-b', title: 'Edited' })
  })

  it.each([
    ['edited', '2026-03-03T00:00:00.000Z'],
    ['unchanged', '2026-02-02T00:00:00.000Z']
  ])('lets two %s guides swap addresses', async (_, editedAt) => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([page('a', { slug: 'guide-b', editedAt }), page('b', { slug: 'guide-a', editedAt })])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result.slugClashes).toEqual([])
    expect(new Map(stored().map((row) => [row.notionPageId, row.slug]))).toEqual(
      new Map([
        ['a', 'guide-b'],
        ['b', 'guide-a']
      ])
    )
  })

  it('renders an unchanged guide again from its stored markdown', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('a')])
    await syncPosts()
    db.update(posts).set({ html: 'old rendering' }).run()
    mocks.getPostMarkdown.mockClear()

    // Act
    await syncPosts()

    // Assert
    expect(stored()[0].html).toBe('<p>markdown of a (images stored)</p>')
    expect(mocks.getPostMarkdown).not.toHaveBeenCalled()
  })

  it('takes an address back from a page that had just claimed it', async () => {
    // Arrange
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.fetchPosts.mockResolvedValue([page('a'), page('b')])
    await syncPosts()
    mocks.fetchPosts.mockResolvedValue([
      page('a'),
      page('b', { slug: 'guide-a', createdAt: '2026-03-01T00:00:00.000Z' }),
      page('c', { slug: 'guide-b' })
    ])

    // Act
    const result = await syncPosts()

    // Assert
    expect(result.slugClashes).toEqual([
      { title: 'Guide c', slug: 'guide-b', keptSlug: null },
      { title: 'Guide b', slug: 'guide-a', keptSlug: 'guide-b' }
    ])
    expect(
      stored()
        .map((row) => row.notionPageId)
        .sort()
    ).toEqual(['a', 'b'])
  })
})

describe('syncPosts and the cached pages', () => {
  it('clears them once a new guide has been stored', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('one')])
    let storedWhenCleared = 0
    mocks.purgePages.mockImplementation(async () => {
      storedWhenCleared = stored().length
    })

    // Act
    await syncPosts()

    // Assert
    expect(mocks.purgePages).toHaveBeenCalledOnce()
    expect(storedWhenCleared).toBe(1)
  })

  it('clears them when a guide has been edited', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('one')])
    await syncPosts()
    mocks.purgePages.mockClear()
    mocks.fetchPosts.mockResolvedValue([page('one', { title: 'New title', editedAt: '2026-03-03T00:00:00.000Z' })])

    // Act
    await syncPosts()

    // Assert
    expect(mocks.purgePages).toHaveBeenCalledOnce()
  })

  it('clears them when the sync fails part way', async () => {
    // Arrange
    mocks.fetchPosts.mockResolvedValue([page('one')])
    mocks.getPostMarkdown.mockRejectedValue(new Error('Notion is down'))

    // Act
    const result = syncPosts()

    // Assert
    await expect(result).rejects.toThrow('Notion is down')
    expect(mocks.purgePages).toHaveBeenCalledOnce()
  })

  it('leaves them alone when Notion could not be read', async () => {
    // Arrange
    mocks.fetchPosts.mockRejectedValue(new Error('Notion is down'))

    // Act
    const result = syncPosts()

    // Assert
    await expect(result).rejects.toThrow('Notion is down')
    expect(mocks.purgePages).not.toHaveBeenCalled()
  })

  it('fails the sync when they cannot be cleared', async () => {
    // Arrange
    mocks.purgePages.mockRejectedValue(new Error('purge refused'))

    // Act
    const result = syncPosts()

    // Assert
    await expect(result).rejects.toThrow('purge refused')
  })
})
