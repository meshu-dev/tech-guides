import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const d1 = vi.hoisted(() => ({ batch: vi.fn(), drizzle: vi.fn() }))
const binding = { name: 'the DB binding' }

// The Worker's own module and the D1 driver do not exist outside a Worker, so both are replaced
vi.mock('cloudflare:workers', () => ({ env: { DB: binding } }))
vi.mock('drizzle-orm/d1', () => ({ drizzle: d1.drizzle }))

beforeEach(() => {
  d1.batch.mockReset().mockResolvedValue([])
  d1.drizzle.mockReset().mockReturnValue({ batch: d1.batch })
})

async function load() {
  vi.resetModules()
  return import('@/db/d1')
}

describe('D1 database', () => {
  it('opens the database bound to the Worker as DB', async () => {
    // Arrange
    // (the bound database is declared in the mock above)

    // Act
    await load()

    // Assert
    expect(d1.drizzle).toHaveBeenCalledWith(binding, expect.objectContaining({ schema: expect.any(Object) }))
  })

  it('applies statements together with a D1 batch', async () => {
    // Arrange
    const { batch } = await load()
    const statements = [{ statement: 1 }, { statement: 2 }] as never[]

    // Act
    await batch(statements)

    // Assert
    expect(d1.batch).toHaveBeenCalledWith(statements)
  })

  it('does not call D1 when there is nothing to apply', async () => {
    // Arrange
    const { batch } = await load()

    // Act
    await batch([])

    // Assert
    expect(d1.batch).not.toHaveBeenCalled()
  })
})
