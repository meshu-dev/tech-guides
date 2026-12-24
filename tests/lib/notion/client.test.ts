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
  return import('@/lib/notion/client')
}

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

describe('getPageMarkdown', () => {
  it('returns the markdown Notion sends', async () => {
    // Arrange
    notion.pages.retrieveMarkdown.mockResolvedValue({ markdown: '# Hi', truncated: false })
    const { getPageMarkdown } = await load()

    // Act
    const markdown = await getPageMarkdown('page-1')

    // Assert
    expect(markdown).toBe('# Hi')
    expect(notion.pages.retrieveMarkdown).toHaveBeenCalledWith({ page_id: 'page-1' })
  })

  it('warns when Notion cut the page short', async () => {
    // Arrange
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    notion.pages.retrieveMarkdown.mockResolvedValue({ markdown: 'Part', truncated: true })
    const { getPageMarkdown } = await load()

    // Act
    const markdown = await getPageMarkdown('page-2')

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
