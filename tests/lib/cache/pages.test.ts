import { describe, expect, it, vi } from 'vite-plus/test'
import { cachePage, PAGES_MAX_AGE, PAGES_TAG } from '@/lib/cache/pages'
import { purgePages } from '@/lib/cache/purge'

describe('cachePage', () => {
  it('caches the page under the tag a sync purges', () => {
    // Arrange
    const cache = { enabled: true, set: vi.fn() }

    // Act
    cachePage(cache)

    // Assert
    expect(cache.set).toHaveBeenCalledWith({ maxAge: PAGES_MAX_AGE, tags: [PAGES_TAG] })
  })

  it('does nothing where no cache is configured', () => {
    // Arrange
    const cache = { enabled: false, set: vi.fn() }

    // Act
    cachePage(cache)

    // Assert
    expect(cache.set).not.toHaveBeenCalled()
  })
})

describe('purgePages without a cache', () => {
  it('has nothing to do', async () => {
    // Arrange
    // (the Node build caches nothing)

    // Act
    const result = purgePages()

    // Assert
    await expect(result).resolves.toBeUndefined()
  })
})
