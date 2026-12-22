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
  return import('@/lib/notion')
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
    Status: { type: 'status', status: { name: 'Published' } },
    Date: { type: 'date', date: { start: '2026-03-04' } },
    Category: { type: 'select', select: { name: 'Dev' } },
    Summary: { type: 'rich_text', rich_text: text('About ' + title) },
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
    notion.results = [full('a', 'Old', { Date: { type: 'date', date: { start: '2025-01-01' } } }), full('b', 'New')]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(posts.map((post) => post.id)).toEqual(['b', 'a'])
    expect(posts[0]).toEqual({
      id: 'b',
      title: 'New',
      slug: 'new',
      date: '2026-03-04',
      publishedAt: '2026-03-04',
      category: 'Dev',
      status: 'Published',
      summary: 'About New',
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

  it('reads the status from a select property and leaves it empty when there is none', async () => {
    // Arrange
    notion.results = [
      full('a', 'A', { Status: { type: 'select', select: { name: 'Draft' } } }),
      page('b', { Name: { type: 'title', title: text('B') } })
    ]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(Object.fromEntries(posts.map((post) => [post.id, post.status]))).toEqual({ a: 'Draft', b: '' })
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
    expect(post).toMatchObject({ title: 'Untitled', slug: 'untitled', date: '2026-05-06', category: 'Misc', summary: '' })
  })

  it('uses the creation date when the Date property is empty', async () => {
    // Arrange
    notion.results = [full('a', 'Undated', { Date: { type: 'date', date: null } })]
    const { fetchPosts } = await load()

    // Act
    const [post] = await fetchPosts()

    // Assert
    expect(post.date).toBe('2026-01-01')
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

  it('gives pages with the same title their own address', async () => {
    // Arrange
    notion.results = [
      full('a', 'Same', { Date: { type: 'date', date: { start: '2026-03-03' } } }),
      full('b', 'Same', { Date: { type: 'date', date: { start: '2026-03-02' } } }),
      full('c', 'Same', { Date: { type: 'date', date: { start: '2026-03-01' } } })
    ]
    const { fetchPosts } = await load()

    // Act
    const posts = await fetchPosts()

    // Assert
    expect(posts.map((post) => post.slug)).toEqual(['same', 'same-2', 'same-3'])
  })
})

describe('getPostMarkdown', () => {
  it('returns the markdown Notion sends', async () => {
    // Arrange
    notion.pages.retrieveMarkdown.mockResolvedValue({ markdown: '# Hi', truncated: false })
    const { getPostMarkdown } = await load()

    // Act
    const markdown = await getPostMarkdown('page-1')

    // Assert
    expect(markdown).toBe('# Hi')
    expect(notion.pages.retrieveMarkdown).toHaveBeenCalledWith({ page_id: 'page-1' })
  })

  it('warns when Notion cut the page short', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    notion.pages.retrieveMarkdown.mockResolvedValue({ markdown: 'Part', truncated: true })
    const { getPostMarkdown } = await load()

    // Act
    const markdown = await getPostMarkdown('page-2')

    // Assert
    expect(markdown).toBe('Part')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('page-2'))
  })
})

describe('markdownToHtml', () => {
  it('renders markdown and gives the headings ids', async () => {
    // Arrange
    const { markdownToHtml } = await load()

    // Act
    const html = markdownToHtml('# Title\n\nSome **bold** text')

    // Assert
    expect(html).toContain('<h2 id="title">Title</h2>')
    expect(html).toContain('<strong>bold</strong>')
  })

  it('removes empty blocks', async () => {
    // Arrange
    const { markdownToHtml } = await load()

    // Act
    const html = markdownToHtml('One\n<empty-block/>\nTwo')

    // Assert
    expect(html).not.toContain('empty-block')
  })

  it('turns a table of contents block into a list of the headings', async () => {
    // Arrange
    const { markdownToHtml } = await load()

    // Act
    const html = markdownToHtml('<table_of_contents color="gray"/>\n# First\n# Second')

    // Assert
    expect(html).toContain('<nav aria-label="Contents"')
    expect(html).toContain('href="#first"')
    expect(html).toContain('href="#second"')
    expect(html).not.toContain('table_of_contents')
  })
})
