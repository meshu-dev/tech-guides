import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const worker = vi.hoisted(() => ({
  env: { R2_PUBLIC_URL: 'https://cdn.example.com/guides/' as string | undefined, BUCKET: { head: vi.fn(), put: vi.fn() } }
}))

// The Worker's own module does not exist outside a Worker, so it is replaced
vi.mock('cloudflare:workers', () => worker)

const { openBucket } = await import('@/lib/storage/bucket-r2')

beforeEach(() => {
  worker.env.R2_PUBLIC_URL = 'https://cdn.example.com/guides/'
  worker.env.BUCKET.head.mockReset()
  worker.env.BUCKET.put.mockReset().mockResolvedValue({})
})

describe('openBucket on a Worker', () => {
  it('asks for the public address when it is missing', () => {
    // Arrange
    worker.env.R2_PUBLIC_URL = undefined

    // Act
    const open = () => openBucket()

    // Assert
    expect(open).toThrow('Set R2_PUBLIC_URL to store images in R2')
  })

  it('trims trailing slashes from the public address', () => {
    // Arrange
    // (the address is set with a trailing slash above)

    // Act
    const bucket = openBucket()

    // Assert
    expect(bucket.publicUrl).toBe('https://cdn.example.com/guides')
  })

  it('says a file exists when the bucket has it', async () => {
    // Arrange
    worker.env.BUCKET.head.mockResolvedValue({ key: 'images/a.png' })

    // Act
    const exists = await openBucket().exists('images/a.png')

    // Assert
    expect(exists).toBe(true)
    expect(worker.env.BUCKET.head).toHaveBeenCalledWith('images/a.png')
  })

  it('says a file does not exist when the bucket has none', async () => {
    // Arrange
    worker.env.BUCKET.head.mockResolvedValue(null)

    // Act
    const exists = await openBucket().exists('images/a.png')

    // Assert
    expect(exists).toBe(false)
  })

  it('puts a file in the bucket with its type and cache settings', async () => {
    // Arrange
    const body = new Uint8Array([1, 2, 3])

    // Act
    await openBucket().put('images/a.png', body, 'image/png', 'public, max-age=1')

    // Assert
    expect(worker.env.BUCKET.put).toHaveBeenCalledWith('images/a.png', body, {
      httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=1' }
    })
  })
})
