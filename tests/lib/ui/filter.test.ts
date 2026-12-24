import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

// The file is written with Svelte runes; outside Svelte $state just holds the object
vi.stubGlobal('$state', <T>(value: T) => value)
const { filter, matches, highlight, syncWithAddress } = await import('@/lib/ui/filter.svelte')

beforeEach(() => {
  filter.q = ''
  filter.category = 'All'
  filter.onHome = false
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.stubGlobal('$state', <T>(value: T) => value)
})

describe('matches', () => {
  it('matches everything when nothing is chosen', () => {
    // Arrange
    // (the filter starts on All with no search)

    // Act
    const result = matches('Docker Compose', 'Dev')

    // Assert
    expect(result).toBe(true)
  })

  it('filters by category', () => {
    // Arrange
    filter.category = 'Tech'

    // Act
    const otherCategory = matches('Docker Compose', 'Dev')
    const sameCategory = matches('Nextcloud', 'Tech')

    // Assert
    expect(otherCategory).toBe(false)
    expect(sameCategory).toBe(true)
  })

  it('searches the title without caring about case or surrounding spaces', () => {
    // Arrange
    filter.q = '  DOCKER '

    // Act
    const found = matches('Docker Compose', 'Dev')
    const notFound = matches('Nextcloud', 'Tech')

    // Assert
    expect(found).toBe(true)
    expect(notFound).toBe(false)
  })

  it('needs both the category and the search to match', () => {
    // Arrange
    filter.category = 'Tech'
    filter.q = 'docker'

    // Act
    const result = matches('Docker Compose', 'Dev')

    // Assert
    expect(result).toBe(false)
  })
})

describe('highlight', () => {
  it('returns the whole title when there is no search', () => {
    // Arrange
    // (the search is empty)

    // Act
    const result = highlight('Docker Compose')

    // Assert
    expect(result).toEqual({ before: 'Docker Compose', match: '', after: '' })
  })

  it('returns the whole title when nothing matches', () => {
    // Arrange
    filter.q = 'zzz'

    // Act
    const result = highlight('Docker Compose')

    // Assert
    expect(result).toEqual({ before: 'Docker Compose', match: '', after: '' })
  })

  it('splits the title around the first match and keeps its original case', () => {
    // Arrange
    filter.q = 'COMP'

    // Act
    const result = highlight('Docker Compose')

    // Assert
    expect(result).toEqual({ before: 'Docker ', match: 'Comp', after: 'ose' })
  })
})

describe('syncWithAddress', () => {
  function stubBrowser(location: { pathname: string; hash: string; search: string }) {
    let onHashChange: (() => void) | undefined
    const removed = vi.fn()
    vi.stubGlobal('location', location)
    vi.stubGlobal('addEventListener', (_type: string, handler: () => void) => (onHashChange = handler))
    vi.stubGlobal('removeEventListener', removed)
    return { fireHashChange: () => onHashChange?.(), removed }
  }

  it('does nothing away from the home page', () => {
    // Arrange
    stubBrowser({ pathname: '/some-guide/', hash: '#Dev', search: '?q=pi' })

    // Act
    const stop = syncWithAddress(['All', 'Dev'])

    // Assert
    expect(stop).toBeUndefined()
    expect(filter.onHome).toBe(false)
    expect(filter.category).toBe('All')
    expect(filter.q).toBe('')
  })

  it('reads the category and search from the address', () => {
    // Arrange
    stubBrowser({ pathname: '/', hash: '#Dev', search: '?q=pi' })

    // Act
    syncWithAddress(['All', 'Dev'])

    // Assert
    expect(filter.onHome).toBe(true)
    expect(filter.category).toBe('Dev')
    expect(filter.q).toBe('pi')
  })

  it('falls back to All for an unknown category and an empty search', () => {
    // Arrange
    stubBrowser({ pathname: '/', hash: '#Nope', search: '' })

    // Act
    syncWithAddress(['All', 'Dev'])

    // Assert
    expect(filter.category).toBe('All')
    expect(filter.q).toBe('')
  })

  it('follows the address as it changes and stops when cleaned up', () => {
    // Arrange
    const location = { pathname: '/', hash: '', search: '' }
    const browser = stubBrowser(location)
    const stop = syncWithAddress(['All', 'Dev', 'Home Lab'])!

    // Act
    location.hash = '#Home%20Lab'
    browser.fireHashChange()
    stop()

    // Assert
    expect(filter.category).toBe('Home Lab')
    expect(browser.removed).toHaveBeenCalledOnce()
  })
})
