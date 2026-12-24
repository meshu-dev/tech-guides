import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const sync = vi.hoisted(() => ({ syncPosts: vi.fn(), isSyncing: vi.fn() }))
vi.mock('@/lib/notion/sync', () => sync)

const { POST, prerender } = await import('@/pages/api/sync')

const result = {
  total: 2,
  created: 1,
  updated: 1,
  unchanged: 0,
  removed: 0,
  contentFetched: 2,
  images: { uploaded: 0, reused: 0, failed: 0 },
  seconds: 0.1
}

function call(headers: Record<string, string> = {}, query = '', locals: object = {}) {
  const url = new URL(`/api/sync${query}`, process.env.SITE_URL)
  const request = new Request(url, { method: 'POST', headers })
  return POST({ request, url, locals } as unknown as Parameters<typeof POST>[0]) as Promise<Response>
}

const bearer = (secret: string) => ({ authorization: `Bearer ${secret}` })

beforeEach(() => {
  vi.stubEnv('WEBHOOK_SECRET', 'top-secret')
  sync.syncPosts.mockReset().mockResolvedValue(result)
  sync.isSyncing.mockReset().mockReturnValue(false)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('POST /api/sync', () => {
  it('runs on the server, not at build time', () => {
    // Arrange
    // (the module is imported at the top of the file)

    // Act
    const value = prerender

    // Assert
    expect(value).toBe(false)
  })

  it('refuses when the server has no secret', async () => {
    // Arrange
    vi.stubEnv('WEBHOOK_SECRET', '')

    // Act
    const response = await call(bearer('anything'))

    // Assert
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'WEBHOOK_SECRET is not set on the server.' })
    expect(sync.syncPosts).not.toHaveBeenCalled()
  })

  it('refuses a request with no token', async () => {
    // Arrange
    const headers = {}

    // Act
    const response = await call(headers)

    // Assert
    expect(response.status).toBe(401)
    expect(sync.syncPosts).not.toHaveBeenCalled()
  })

  it('refuses a wrong token of the same length', async () => {
    // Arrange
    const headers = bearer('top-secreT')

    // Act
    const response = await call(headers)

    // Assert
    expect(response.status).toBe(401)
  })

  it('refuses a wrong token of another length', async () => {
    // Arrange
    const headers = bearer('short')

    // Act
    const response = await call(headers)

    // Assert
    expect(response.status).toBe(401)
  })

  it('accepts the token whatever the case of "Bearer"', async () => {
    // Arrange
    const headers = { authorization: 'bearer top-secret' }

    // Act
    const response = await call(headers)

    // Assert
    expect(response.status).toBe(202)
  })

  it('starts the sync and answers straight away', async () => {
    // Arrange
    const headers = bearer('top-secret')

    // Act
    const response = await call(headers)

    // Assert
    expect(response.status).toBe(202)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await response.json()).toEqual({ status: 'started' })
    expect(sync.syncPosts).toHaveBeenCalledOnce()
  })

  it('says so when a sync is already running', async () => {
    // Arrange
    sync.isSyncing.mockReturnValue(true)

    // Act
    const response = await call(bearer('top-secret'))

    // Assert
    expect(response.status).toBe(202)
    expect(await response.json()).toEqual({ status: 'already running' })
  })

  it('does not crash when a background sync fails', async () => {
    // Arrange
    sync.syncPosts.mockRejectedValue(new Error('Notion is down'))

    // Act
    const response = await call(bearer('top-secret'))

    // Assert
    expect(response.status).toBe(202)
    await vi.waitFor(() => expect(console.error).toHaveBeenCalledWith('[sync] failed:', expect.any(Error)))
  })

  it('tells a Worker the sync is still going after it has answered', async () => {
    // Arrange
    const waitUntil = vi.fn()
    let finish!: (value: typeof result) => void
    const job = new Promise<typeof result>((resolve) => (finish = resolve))
    sync.syncPosts.mockReturnValue(job)

    // Act
    const response = await call(bearer('top-secret'), '', { cfContext: { waitUntil } })
    finish(result)

    // Assert
    expect(response.status).toBe(202)
    expect(waitUntil).toHaveBeenCalledOnce()
    await expect(waitUntil.mock.calls[0][0]).resolves.toEqual(result)
  })

  it('waits for the result with ?wait=true', async () => {
    // Arrange
    const headers = bearer('top-secret')

    // Act
    const response = await call(headers, '?wait=true')

    // Assert
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'done', ...result })
    expect(console.log).toHaveBeenCalledWith('[sync]', JSON.stringify(result))
  })

  it('reports a failure with ?wait=true', async () => {
    // Arrange
    sync.syncPosts.mockRejectedValue(new Error('Notion is down'))

    // Act
    const response = await call(bearer('top-secret'), '?wait=true')

    // Assert
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ status: 'failed', error: 'Notion is down' })
  })

  it('reports a failure that is not an Error', async () => {
    // Arrange
    sync.syncPosts.mockRejectedValue('plain text')

    // Act
    const response = await call(bearer('top-secret'), '?wait=true')

    // Assert
    expect(await response.json()).toEqual({ status: 'failed', error: 'plain text' })
  })

  it('treats other values of wait as no', async () => {
    // Arrange
    const headers = bearer('top-secret')

    // Act
    const response = await call(headers, '?wait=false')

    // Assert
    expect(response.status).toBe(202)
  })
})
