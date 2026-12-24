import { describe, expect, it } from 'vite-plus/test'
import { capitalize, formatDate, formatMonth } from '@/lib/ui/format'

describe('formatDate', () => {
  it('writes the day, short month and year', () => {
    // Arrange
    const date = '2026-12-15'

    // Act
    const result = formatDate(date)

    // Assert
    expect(result).toBe('15 Dec 2026')
  })

  it('does not shift the day with the time zone', () => {
    // Arrange
    const date = '2026-01-01'

    // Act
    const result = formatDate(date)

    // Assert
    expect(result).toBe('1 Jan 2026')
  })
})

describe('formatMonth', () => {
  it('writes only the month and year', () => {
    // Arrange
    const date = '2026-12-15'

    // Act
    const result = formatMonth(date)

    // Assert
    expect(result).toBe('Dec 2026')
  })
})

describe('capitalize', () => {
  it('turns the first character into a capital', () => {
    // Arrange
    const text = 'dev'

    // Act
    const result = capitalize(text)

    // Assert
    expect(result).toBe('Dev')
  })

  it('leaves the other characters and an empty text alone', () => {
    // Arrange
    const texts = ['home Lab', 'Tech', '']

    // Act
    const results = texts.map(capitalize)

    // Assert
    expect(results).toEqual(['Home Lab', 'Tech', ''])
  })
})
