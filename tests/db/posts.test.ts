import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { db } from '@/db'
import { categories, posts } from '@/db/schema'
import { batch } from '@/db'
import { categoryId, upsertCategories } from '@/db/queries/categories'
import { deletePostsByNotionPageIds, getPostBySlug, getPostHtml, getPosts, getStoredPosts, upsertPost } from '@/db/queries/posts'

const row = (id: string, overrides: Partial<typeof posts.$inferInsert> = {}): typeof posts.$inferInsert => ({
  id,
  title: `Guide ${id}`,
  slug: `guide-${id}`,
  categoryId: 'cat-dev',
  createdAt: new Date('2026-01-01T09:00:00.000Z'),
  status: 'Done',
  publishedAt: '2026-01-01',
  notionPageId: `notion-${id}`,
  markdown: '# Hi',
  html: '<h2>Hi</h2>',
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  ...overrides
})

beforeEach(() => {
  // Only the clock is faked, so what counts as a future date never changes
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-07-01T12:00:00.000Z') })
  db.delete(posts).run()
  db.delete(categories).run()
  db.insert(categories).values({ id: 'cat-dev', notionId: 'n-dev', name: 'Dev' }).run()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('getPosts', () => {
  it('returns no guides for an empty database', async () => {
    // Arrange
    // (the table is empty)

    // Act
    const result = await getPosts()

    // Assert
    expect(result).toEqual([])
  })

  it('only returns guides that are Done', async () => {
    // Arrange
    db.insert(posts)
      .values([row('Done'), row('started', { status: 'Not started' }), row('writing', { status: 'In progress' })])
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result.map((post) => post.id)).toEqual(['Done'])
  })

  it('leaves out guides with a published date in the future', async () => {
    // Arrange
    db.insert(posts)
      .values([
        row('past', { publishedAt: '2026-06-30' }),
        row('today', { publishedAt: '2026-07-01' }),
        row('today-later', { publishedAt: '2026-07-01T18:00:00.000+00:00' }),
        row('tomorrow', { publishedAt: '2026-07-02' }),
        row('undated', { publishedAt: null })
      ])
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result.map((post) => post.id).sort()).toEqual(['past', 'today', 'today-later', 'undated'])
  })

  it('shows a scheduled guide once its day comes', async () => {
    // Arrange
    db.insert(posts)
      .values(row('tomorrow', { publishedAt: '2026-07-02' }))
      .run()
    vi.setSystemTime(new Date('2026-07-02T00:00:00.000Z'))

    // Act
    const result = await getPosts()

    // Assert
    expect(result.map((post) => post.id)).toEqual(['tomorrow'])
  })

  it('says no guides are finished when every guide is still being written', async () => {
    // Arrange
    db.insert(posts)
      .values(row('a', { status: 'In progress' }))
      .run()

    // Act
    const result = getPosts()

    // Assert
    await expect(result).resolves.toEqual([])
  })

  it('returns guides newest first, then by title in reverse', async () => {
    // Arrange
    db.insert(posts)
      .values([
        row('old', { createdAt: new Date('2025-01-01T09:00:00.000Z'), publishedAt: null, title: 'Old' }),
        row('b', { publishedAt: '2026-06-01', title: 'B guide' }),
        row('a', { publishedAt: null, createdAt: new Date('2026-06-01T09:00:00.000Z'), title: 'A guide' })
      ])
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result.map((post) => post.id)).toEqual(['b', 'a', 'old'])
  })

  it('shows the category with a capital first letter without changing the stored one', async () => {
    // Arrange
    db.insert(categories).values({ id: 'cat-lab', name: 'home lab' }).run()
    db.insert(posts)
      .values(row('x', { categoryId: 'cat-lab' }))
      .run()

    // Act
    const [post] = await getPosts()

    // Assert
    expect(post.category).toBe('Home lab')
    expect(db.select().from(categories).all()).toContainEqual({ id: 'cat-lab', notionId: null, name: 'home lab' })
  })

  it('returns the details the pages need', async () => {
    // Arrange
    db.insert(posts).values(row('x')).run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result).toEqual([
      {
        id: 'x',
        title: 'Guide x',
        slug: 'guide-x',
        createdAt: '2026-01-01T09:00:00.000Z',
        category: 'Dev',
        categoryNotionId: 'n-dev',
        status: 'Done',
        publishedAt: '2026-01-01',
        editedAt: '2026-01-02T00:00:00.000Z'
      }
    ])
  })
})

describe('getPostBySlug', () => {
  it('returns the guide at an address', async () => {
    // Arrange
    db.insert(posts)
      .values([row('a'), row('b')])
      .run()

    // Act
    const post = await getPostBySlug('guide-b')

    // Assert
    expect(post).toMatchObject({ id: 'b', title: 'Guide b', slug: 'guide-b' })
  })

  it('returns nothing for a guide that is not Done', async () => {
    // Arrange
    db.insert(posts)
      .values(row('a', { status: 'In progress' }))
      .run()

    // Act
    const post = await getPostBySlug('guide-a')

    // Assert
    expect(post).toBeUndefined()
  })

  it('returns nothing for a guide with a published date in the future', async () => {
    // Arrange
    db.insert(posts)
      .values(row('a', { publishedAt: '2026-07-02' }))
      .run()

    // Act
    const post = await getPostBySlug('guide-a')

    // Assert
    expect(post).toBeUndefined()
  })

  it('returns nothing when no guide has that address', async () => {
    // Arrange
    db.insert(posts).values(row('a')).run()

    // Act
    const post = await getPostBySlug('nope')

    // Assert
    expect(post).toBeUndefined()
  })
})

describe('getPostHtml', () => {
  it('returns the stored html', async () => {
    // Arrange
    db.insert(posts)
      .values(row('x', { html: '<p>Stored</p>' }))
      .run()

    // Act
    const html = await getPostHtml('x')

    // Assert
    expect(html).toBe('<p>Stored</p>')
  })

  it('says which guide has no content yet', async () => {
    // Arrange
    db.insert(posts)
      .values(row('x', { html: null }))
      .run()

    // Act
    const result = getPostHtml('x')

    // Assert
    await expect(result).rejects.toThrow('The guide "Guide x" has no content stored yet')
  })

  it('names the id when the guide does not exist', async () => {
    // Arrange
    // (no guide is stored)

    // Act
    const result = getPostHtml('missing')

    // Assert
    await expect(result).rejects.toThrow('The guide "missing" has no content stored yet')
  })
})

describe('getStoredPosts', () => {
  it('maps each stored post by its Notion page', async () => {
    // Arrange
    db.insert(posts)
      .values([row('a'), row('b', { markdown: null, html: null })])
      .run()

    // Act
    const stored = await getStoredPosts()

    // Assert
    expect([...stored.keys()].sort()).toEqual(['notion-a', 'notion-b'])
    expect(stored.get('notion-a')).toEqual({
      notionPageId: 'notion-a',
      slug: 'guide-a',
      markdown: '# Hi',
      html: '<h2>Hi</h2>',
      updatedAt: new Date('2026-01-02T00:00:00.000Z')
    })
    expect(stored.get('notion-b')?.markdown).toBeNull()
  })
})

describe('deletePostsByNotionPageIds', () => {
  it('deletes only the named posts, splitting a long list into several statements', async () => {
    // Arrange
    const ids = Array.from({ length: 120 }, (_, i) => `n${i}`)
    db.insert(posts)
      .values([...ids.map((id) => row(id, { notionPageId: id })), row('keep')])
      .run()

    // Act
    const statements = deletePostsByNotionPageIds(ids)
    await batch(statements)

    // Assert
    expect(statements).toHaveLength(3)
    expect(
      db
        .select()
        .from(posts)
        .all()
        .map((post) => post.id)
    ).toEqual(['keep'])
  })

  it('makes no statements for an empty list', () => {
    // Arrange
    const ids: string[] = []

    // Act
    const statements = deletePostsByNotionPageIds(ids)

    // Assert
    expect(statements).toEqual([])
  })
})

describe('upsertPost', () => {
  it('stores a post, then updates the one for the same Notion page', async () => {
    // Arrange
    const { id: _id, ...fields } = row('a')
    const post = { ...fields, categoryId: categoryId('Dev') }

    // Act
    await batch([upsertPost(post), upsertPost({ ...post, title: 'Renamed' })])

    // Assert
    const stored = db.select().from(posts).where(eq(posts.notionPageId, 'notion-a')).all()
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ title: 'Renamed', categoryId: 'cat-dev' })
  })
})

describe('upsertCategories', () => {
  it('stores every category in the map', async () => {
    // Arrange
    const wanted = new Map<string, string | null>([
      ['Lab', 'n-lab'],
      ['Misc', null]
    ])

    // Act
    await batch(upsertCategories(wanted))

    // Assert
    const names = db
      .select()
      .from(categories)
      .all()
      .map((category) => category.name)
      .sort()
    expect(names).toEqual(['Dev', 'Lab', 'Misc'])
  })
})
