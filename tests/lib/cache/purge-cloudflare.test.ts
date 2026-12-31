import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const cache = vi.hoisted(() => ({ purge: vi.fn() }))
vi.mock('cloudflare:workers', () => ({ cache }))

const { purgePages } = await import('@/lib/cache/purge-cloudflare')

beforeEach(() => {
  cache.purge.mockReset().mockResolvedValue({ success: true, errors: [] })
})

describe('purgePages on Cloudflare', () => {
  it('purges the pages by their tag', async () => {
    // Arrange
    // (the purge succeeds)

    // Act
    await purgePages()

    // Assert
    expect(cache.purge).toHaveBeenCalledWith({ tags: ['guides'] })
  })

  it('reports a purge that was refused', async () => {
    // Arrange
    cache.purge.mockResolvedValue({ success: false, errors: [{ message: 'rate limited' }] })

    // Act
    const result = purgePages()

    // Assert
    await expect(result).rejects.toThrow('rate limited')
  })
})
