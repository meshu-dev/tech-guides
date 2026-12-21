import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { db } from '@/db'
import { categories, posts } from '@/db/schema'
import { getPostBySlug, getPostHtml, getPosts } from '@/lib/posts'

const row = (id: string, overrides: Partial<typeof posts.$inferInsert> = {}): typeof posts.$inferInsert => ({
  id,
  title: `Guide ${id}`,
  slug: `guide-${id}`,
  categoryId: 1,
  date: '2026-01-01',
  summary: '',
  url: `https://notion.test/${id}`,
  markdown: '# Hi',
  html: '<h2>Hi</h2>',
  notionEditedAt: '2026-01-02T00:00:00.000Z',
  ...overrides
})

beforeEach(() => {
  db.delete(posts).run()
  db.delete(categories).run()
  db.insert(categories).values({ id: 1, name: 'Dev' }).run()
})

describe('getPosts', () => {
  it('explains how to fill an empty database', async () => {
    // Arrange
    // (the table is empty)

    // Act
    const result = getPosts()

    // Assert
    await expect(result).rejects.toThrow(/no guides in the database yet.*POST <site>\/api\/sync/)
  })

  it('returns guides newest first, then by title in reverse', async () => {
    // Arrange
    db.insert(posts)
      .values([
        row('old', { date: '2025-01-01', title: 'Old' }),
        row('b', { date: '2026-06-01', title: 'B guide' }),
        row('a', { date: '2026-06-01', title: 'A guide' })
      ])
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result.map((post) => post.id)).toEqual(['b', 'a', 'old'])
  })

  it('returns the details the pages need', async () => {
    // Arrange
    db.insert(posts)
      .values(row('x', { summary: 'About x' }))
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result).toEqual([
      {
        id: 'x',
        title: 'Guide x',
        slug: 'guide-x',
        date: '2026-01-01',
        category: 'Dev',
        summary: 'About x',
        url: 'https://notion.test/x',
        editedAt: '2026-01-02T00:00:00.000Z'
      }
    ])
  })

  it('uses an empty edit time when the guide has none', async () => {
    // Arrange
    db.insert(posts)
      .values(row('x', { notionEditedAt: null }))
      .run()

    // Act
    const result = await getPosts()

    // Assert
    expect(result[0].editedAt).toBe('')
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
