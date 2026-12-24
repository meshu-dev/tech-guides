import { beforeEach, afterEach, describe, expect, it, vi } from 'vite-plus/test'

const notion = vi.hoisted(() => ({
  databases: { retrieve: vi.fn() },
  dataSources: { retrieve: vi.fn() },
  pages: { retrieveMarkdown: vi.fn() },
  results: [] as unknown[],
  queries: [] as unknown[],
  clientOptions: [] as unknown[]
}))

vi.mock('@notionhq/client', () => ({
  Client: class {
    databases = notion.databases
    dataSources = notion.dataSources
    pages = notion.pages
    constructor(options: unknown) {
      notion.clientOptions.push(options)
    }
  },
  isFullPage: (page: object) => 'properties' in page,
  iteratePaginatedAPI: async function* (_fn: unknown, args: unknown) {
    notion.queries.push(args)
    for (const result of notion.results) yield result
  }
}))

const DATABASE_ID = '0123456789abcdef0123456789abcdef'

/** Loads a fresh copy of the module, because it reads the environment when it is first imported */
async function load(env: Record<string, string | undefined> = {}) {
  vi.resetModules()
  vi.stubEnv('NOTION_TOKEN', 'secret_token')
  vi.stubEnv('NOTION_DATABASE_ID', DATABASE_ID)
  vi.stubEnv('NOTION_BASE_URL', undefined)
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
  return import('@/lib/notion/posts')
}

const text = (content: string) => [{ plain_text: content }]

function page(id: string, properties: Record<string, unknown>, created = '2026-01-01T10:00:00.000Z') {
  return {
    object: 'page',
    id,
    url: `https://notion.test/${id}`,
    created_time: created,
    last_edited_time: '2026-02-02T10:00:00.000Z',
    properties
  }
}

const full = (id: string, title: string, extra: Record<string, unknown> = {}) =>
  page(id, {
    Name: { type: 'title', title: text(title) },
    URL: { type: 'url', url: null },
    Status: { type: 'status', status: { name: 'Done' } },
    Published: { type: 'date', date: { start: '2026-03-04' } },
    Category: { type: 'select', select: { id: 'opt-dev', name: 'Dev' } },
    ...extra
  })

beforeEach(() => {
  notion.results = []
  notion.queries = []
  notion.clientOptions = []
  notion.databases.retrieve.mockReset().mockResolvedValue({ data_sources: [{ id: 'source-1' }] })
  notion.dataSources.retrieve.mockReset().mockResolvedValue({ properties: {} })
  notion.pages.retrieveMarkdown.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('fetchPosts', () => {
  it('asks for the settings when they are missing', async () => {
    // Arrange
    const { fetchPosts } = await load({ NOTION_TOKEN: '' })

    // Act
    const result = fetchPosts()

    // Assert
    await expect(result).rejects.toThrow('Set NOTION_TOKEN and NOTION_DATABASE_ID')
  })

  it('finds the database ID inside a pasted address', async () => {
    // Arrange
    const { fetchPosts } = await load({ NOTION_DATABASE_ID: `https://www.notion.so/${DATABASE_ID}?v=fedcba9876543210fedcba9876543210` })

    // Act
    await fetchPosts()

    // Assert
    expect(notion.databases.retrieve).toHaveBeenCalledWith({ database_id: DATABASE_ID })
  })

  it('accepts a database ID with dashes', async () => {
    // Arrange
    const { fetchPosts } = await load({ NOTION_DATABASE_ID: '01234567-89ab-cdef-0123-456789abcdef' })

    // Act
    await fetchPosts()

    // Assert
    expect(notion.databases.retrieve).toHaveBeenCalledWith({ database_id: DATABASE_ID })
  })

  it('passes a custom API address to the client', async () => {
    // Arrange
    const { fetchPosts } = await load({ NOTION_BASE_URL: 'http://localhost:9999' })

    // Act
    await fetchPosts()

    // Assert
    expect(notion.clientOptions[0]).toEqual({ auth: 'secret_token', baseUrl: 'http://localhost:9999' })
  })

  it('explains when the database has no data source the integration can see', async () => {
    // Arrange
    notion.databases.retrieve.mockResolvedValue({ data_sources: [] })
    const { fetchPosts } = await load()

    // Act
    const result = fetchPosts()

    // Assert
    await expect(result).rejects.toThrow('no data source')
  })

  it('explains when the response is not a database', async () => {
    // Arrange
    notion.databases.retrieve.mockResolvedValue({})
    const { fetchPosts } = await load()

    // Act
    const result = fetchPosts()

    // Assert
    await expect(result).rejects.toThrow('no data source')
  })

  it('returns every page, newest first, with its details', async () => {
    // Arrange
    notion.results = [{ ...full('a', 'Old'), created_time: '2025-01-01T10:00:00.000Z' }, full('b', 'New')]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(posts.map((post) => post.id)).toEqual(['b', 'a'])
    expect(posts[0]).toEqual({
      id: 'b',
      title: 'New',
      slug: 'new',
      createdAt: '2026-01-01T10:00:00.000Z',
      publishedAt: '2026-03-04',
      category: 'Dev',
      categoryNotionId: 'opt-dev',
      status: 'Done',
      editedAt: '2026-02-02T10:00:00.000Z'
    })
    expect(notion.queries[0]).toEqual({ data_source_id: 'source-1' })
  })

  it('only asks for ticked pages when the database has a Published checkbox', async () => {
    // Arrange
    notion.dataSources.retrieve.mockResolvedValue({ properties: { published: { type: 'checkbox' } } })
    const { fetchPosts } = await load()

    // Act
    await fetchPosts()

    // Assert
    expect(notion.queries[0]).toEqual({ data_source_id: 'source-1', filter: { property: 'published', checkbox: { equals: true } } })
  })

  it('ignores a Published property that is not a checkbox', async () => {
    // Arrange
    notion.dataSources.retrieve.mockResolvedValue({ properties: { Published: { type: 'select' } } })
    const { fetchPosts } = await load()

    // Act
    await fetchPosts()

    // Assert
    expect(notion.queries[0]).toEqual({ data_source_id: 'source-1' })
  })

  it('skips results that are not full pages', async () => {
    // Arrange
    notion.results = [{ object: 'page', id: 'partial' }, full('a', 'Whole')]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(posts.map((post) => post.id)).toEqual(['a'])
  })

  it('uses the URL property when it is filled in', async () => {
    // Arrange
    notion.results = [full('a', 'Some Title', { URL: { type: 'rich_text', rich_text: text('My Custom Slug!') } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.slug).toBe('my-custom-slug')
  })

  it('takes the last part of a whole address in the URL property', async () => {
    // Arrange
    notion.results = [full('a', 'Some Title', { URL: { type: 'url', url: 'https://example.com/guides/My-Guide/' } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.slug).toBe('my-guide')
  })

  it('reads the status from a select property', async () => {
    // Arrange
    notion.results = [full('a', 'A', { Status: { type: 'select', select: { name: 'In progress' } } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.status).toBe('In progress')
  })

  it('treats a missing or unknown status as Not started', async () => {
    // Arrange
    notion.results = [
      full('a', 'A', { Status: { type: 'status', status: { name: 'Archived' } } }),
      full('b', 'B', { Status: { type: 'status', status: null } }),
      page('c', { Name: { type: 'title', title: text('C') } })
    ]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(posts.map((post) => post.status)).toEqual(['Not started', 'Not started', 'Not started'])
  })

  it('falls back to the page id when the title has no usable characters', async () => {
    // Arrange
    notion.results = [full('page-id-1', '???')]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.slug).toBe('page-id-1')
  })

  it('uses defaults for a page with few properties', async () => {
    // Arrange
    notion.results = [page('a', {}, '2026-05-06T08:00:00.000Z')]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post).toMatchObject({
      title: 'Untitled',
      slug: 'untitled',
      createdAt: '2026-05-06T08:00:00.000Z',
      publishedAt: null,
      category: 'Misc'
    })
  })

  it('leaves the published date empty when the Published date is empty', async () => {
    // Arrange
    notion.results = [full('a', 'Undated', { Published: { type: 'date', date: null } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.publishedAt).toBeNull()
  })

  it('falls back to Misc when no category is chosen', async () => {
    // Arrange
    notion.results = [full('a', 'Loose', { Category: { type: 'select', select: null } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.category).toBe('Misc')
  })

  it('ignores a property that has the right name but the wrong type', async () => {
    // Arrange
    notion.results = [full('a', 'Odd', { Category: { type: 'rich_text', rich_text: text('Dev') } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.category).toBe('Misc')
  })
})
