import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const aws = vi.hoisted(() => ({ send: vi.fn(), clients: [] as Record<string, unknown>[] }))

vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    send = aws.send
    constructor(config: Record<string, unknown>) {
      aws.clients.push(config)
    }
  },
  HeadObjectCommand: class {
    kind = 'head'
    constructor(public input: Record<string, unknown>) {}
  },
  PutObjectCommand: class {
    kind = 'put'
    constructor(public input: Record<string, unknown>) {}
  }
}))

const { imageStore, imageUrls } = await import('@/lib/storage/images')

const PUBLIC = 'https://cdn.example.com/guides'
const sent = (kind: string) => aws.send.mock.calls.map(([command]) => command).filter((command) => command.kind === kind)

function image(body: string | Uint8Array = 'pixels', type: string | null = 'image/png', init: ResponseInit = {}) {
  // A string body gets a text/plain type of its own, so send bytes when the test wants no type at all
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body
  return new Response(bytes as BodyInit, { status: 200, headers: type ? { 'content-type': type } : {}, ...init })
}

beforeEach(() => {
  aws.send.mockReset()
  aws.clients.length = 0
  vi.stubEnv('R2_ACCOUNT_ID', 'acct')
  vi.stubEnv('R2_ACCESS_KEY_ID', 'key')
  vi.stubEnv('R2_SECRET_ACCESS_KEY', 'secret')
  vi.stubEnv('R2_BUCKET', 'bucket')
  vi.stubEnv('R2_PUBLIC_URL', `${PUBLIC}/`)
  vi.stubEnv('R2_ENDPOINT', undefined)
  // nothing found by default, so the image is uploaded
  aws.send.mockImplementation(async (command) => {
    if (command.kind === 'head') throw Object.assign(new Error('NotFound'), { $metadata: { httpStatusCode: 404 } })
    return {}
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('imageUrls', () => {
  it('finds markdown and html images', () => {
    // Arrange
    const markdown = '![a](https://x.test/a.png) text <img class="c" src="https://x.test/b.jpg"> ![c](https://x.test/c.gif)'

    // Act
    const urls = imageUrls(markdown)

    // Assert
    expect(urls).toEqual(['https://x.test/a.png', 'https://x.test/c.gif', 'https://x.test/b.jpg'])
  })

  it('lists each address once', () => {
    // Arrange
    const markdown = '![a](https://x.test/a.png) ![b](https://x.test/a.png)'

    // Act
    const urls = imageUrls(markdown)

    // Assert
    expect(urls).toEqual(['https://x.test/a.png'])
  })

  it('ignores addresses that are not http(s)', () => {
    // Arrange
    const markdown = '![a](data:image/png;base64,AAAA) ![b](/local.png) ![c](ftp://x.test/c.png)'

    // Act
    const urls = imageUrls(markdown)

    // Assert
    expect(urls).toEqual([])
  })

  it('returns nothing when there are no images', () => {
    // Arrange
    const markdown = 'just text'

    // Act
    const urls = imageUrls(markdown)

    // Assert
    expect(urls).toEqual([])
  })
})

describe('imageStore settings', () => {
  it('names every missing setting', () => {
    // Arrange
    vi.stubEnv('R2_BUCKET', undefined)
    vi.stubEnv('R2_PUBLIC_URL', '')

    // Act
    const open = () => imageStore()

    // Assert
    expect(open).toThrow('Set R2_BUCKET, R2_PUBLIC_URL to store images in R2')
  })

  it('trims trailing slashes from the public address', () => {
    // Arrange
    // (beforeEach sets the address with a trailing slash)

    // Act
    const store = imageStore()

    // Assert
    expect(store.publicUrl).toBe(PUBLIC)
  })

  it('talks to the account endpoint by default', () => {
    // Arrange
    // (beforeEach sets the account and leaves R2_ENDPOINT unset)

    // Act
    imageStore()

    // Assert
    expect(aws.clients[0]).toMatchObject({ endpoint: 'https://acct.r2.cloudflarestorage.com', region: 'auto', forcePathStyle: true })
  })

  it('uses R2_ENDPOINT when one is set', () => {
    // Arrange
    vi.stubEnv('R2_ENDPOINT', 'http://localhost:9000')

    // Act
    imageStore()

    // Assert
    expect(aws.clients[0]).toMatchObject({ endpoint: 'http://localhost:9000' })
  })
})

describe('hasUnstoredImages', () => {
  it('is true while an image points somewhere else', () => {
    // Arrange
    const store = imageStore()

    // Act
    const result = store.hasUnstoredImages('![a](https://notion.test/a.png)')

    // Assert
    expect(result).toBe(true)
  })

  it('is false once every image is in the bucket', () => {
    // Arrange
    const store = imageStore()

    // Act
    const result = store.hasUnstoredImages(`![a](${PUBLIC}/images/a.png)`)

    // Assert
    expect(result).toBe(false)
  })

  it('is false when there are no images', () => {
    // Arrange
    const store = imageStore()

    // Act
    const result = store.hasUnstoredImages('text')

    // Assert
    expect(result).toBe(false)
  })
})

describe('store', () => {
  it('uploads an image and points the markdown at the copy', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('pixels', 'image/png'))
    )

    // Act
    const { markdown, summary } = await imageStore().store('Intro ![a](https://notion.test/a.png?sig=1) end')

    // Assert
    expect(summary).toEqual({ uploaded: 1, reused: 0, failed: 0 })
    expect(markdown).toMatch(new RegExp(`^Intro !\\[a\\]\\(${PUBLIC}/images/[0-9a-f]{32}\\.png\\) end$`))
    const [put] = sent('put')
    expect(put.input).toMatchObject({
      Bucket: 'bucket',
      ContentType: 'image/png',
      CacheControl: 'public, max-age=31536000, immutable'
    })
    expect(put.input.Key).toMatch(/^images\/[0-9a-f]{32}\.png$/)
  })

  it('names the file after its content so equal images share one file', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('same bytes'))
    )

    // Act
    const { markdown } = await imageStore().store('![a](https://notion.test/a.png) ![b](https://notion.test/b.png)')

    // Assert
    const keys = [...markdown.matchAll(/images\/[0-9a-f]{32}\.png/g)].map((match) => match[0])
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
  })

  it('reuses an image that is already in the bucket', async () => {
    // Arrange
    aws.send.mockImplementation(async () => ({}))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image())
    )

    // Act
    const { summary } = await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(summary).toEqual({ uploaded: 0, reused: 1, failed: 0 })
    expect(sent('put')).toHaveLength(0)
  })

  it('leaves images that are already stored alone', async () => {
    // Arrange
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const markdown = `![a](${PUBLIC}/images/a.png)`

    // Act
    const result = await imageStore().store(markdown)

    // Assert
    expect(result).toEqual({ markdown, summary: { uploaded: 0, reused: 0, failed: 0 } })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('picks the extension from the content type', async () => {
    // Arrange
    const types: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/gif': 'gif',
      'image/webp': 'webp',
      'image/avif': 'avif',
      'image/svg+xml': 'svg'
    }

    for (const [type, extension] of Object.entries(types)) {
      aws.send.mockClear()
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => image(`bytes ${type}`, `${type}; charset=binary`))
      )

      // Act
      const { markdown } = await imageStore().store('![a](https://notion.test/a)')

      // Assert
      expect(markdown).toMatch(new RegExp(`\\.${extension}\\)$`))
    }
  })

  it('falls back to the extension in the address for other image types', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('bytes', 'image/bmp'))
    )

    // Act
    const { markdown } = await imageStore().store('![a](https://notion.test/photo.BMP?x=1)')

    // Assert
    expect(markdown).toMatch(/\.bmp\)$/)
  })

  it('copies images with no usable type or extension as .img', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('bytes', 'image/x-unknown'))
    )

    // Act
    const { markdown } = await imageStore().store('![a](https://notion.test/)')

    // Assert
    expect(markdown).toMatch(/\.img\)$/)
  })

  it('keeps the original link when the download fails', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('gone', { status: 403, statusText: 'Forbidden' }))
    )
    const markdown = '![a](https://notion.test/a.png)'

    // Act
    const result = await imageStore().store(markdown)

    // Assert
    expect(result.markdown).toBe(markdown)
    expect(result.summary).toEqual({ uploaded: 0, reused: 0, failed: 1 })
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('could not copy https://notion.test/a.png'), '403 Forbidden')
  })

  it('refuses things that are not images', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('<html>', 'text/html'))
    )

    // Act
    const result = await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(result.summary.failed).toBe(1)
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), 'not an image (text/html)')
  })

  it('refuses responses without a content type', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image('x', null))
    )

    // Act
    await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), 'not an image (no content type)')
  })

  it('refuses images over 25 MB', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image(new Uint8Array(25 * 1024 * 1024 + 1)))
    )

    // Act
    const result = await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(result.summary.failed).toBe(1)
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), 'larger than 25 MB')
  })

  it('counts a bucket error other than "not found" as a failure', async () => {
    // Arrange
    aws.send.mockRejectedValue(Object.assign(new Error('AccessDenied'), { $metadata: { httpStatusCode: 403 } }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image())
    )

    // Act
    const result = await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(result.summary.failed).toBe(1)
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), 'AccessDenied')
  })

  it('reports errors that are not Error objects', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject('offline'))
    )

    // Act
    await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), 'offline')
  })

  it('copes with a bucket error that has no status', async () => {
    // Arrange
    aws.send.mockRejectedValue(new Error('boom'))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => image())
    )

    // Act
    const result = await imageStore().store('![a](https://notion.test/a.png)')

    // Assert
    expect(result.summary.failed).toBe(1)
  })

  it('copies many images, a few at a time', async () => {
    // Arrange
    let active = 0
    let peak = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        active++
        peak = Math.max(peak, active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        active--
        return image(`bytes of ${url}`)
      })
    )
    const markdown = Array.from({ length: 9 }, (_, i) => `![i${i}](https://notion.test/${i}.png)`).join('\n')

    // Act
    const { summary, markdown: result } = await imageStore().store(markdown)

    // Assert
    expect(summary.uploaded).toBe(9)
    expect(peak).toBeLessThanOrEqual(4)
    expect(result).not.toContain('notion.test')
  })
})
