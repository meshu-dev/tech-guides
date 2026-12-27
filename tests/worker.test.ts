import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const sync = vi.hoisted(() => ({ syncPosts: vi.fn() }))
vi.mock('@/lib/notion/sync', () => sync)
vi.mock('@astrojs/cloudflare/handler', () => ({ handle: vi.fn() }))

const { default: worker } = await import('@/worker')
const { handle } = await import('@astrojs/cloudflare/handler')

beforeEach(() => {
  sync.syncPosts.mockReset().mockResolvedValue({ total: 2 })
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('worker', () => {
  it('serves requests with Astro', () => {
    // Arrange
    // (the module is imported at the top of the file)

    // Act
    const value = worker.fetch

    // Assert
    expect(value).toBe(handle)
  })

  it('syncs and logs the result when the cron trigger fires', async () => {
    // Arrange
    // (the sync succeeds)

    // Act
    await worker.scheduled()

    // Assert
    expect(sync.syncPosts).toHaveBeenCalledOnce()
    expect(console.log).toHaveBeenCalledWith('[sync]', '{"total":2}')
  })

  it('fails the run when the sync fails', async () => {
    // Arrange
    sync.syncPosts.mockRejectedValue(new Error('Notion is down'))

    // Act
    const result = worker.scheduled()

    // Assert
    await expect(result).rejects.toThrow('Notion is down')
  })
})
