import { describe, expect, it } from 'vite-plus/test'
import { excerpt } from '@/lib/ui/excerpt'

describe('excerpt', () => {
  it('takes the first paragraph as plain text, skipping the contents heading', () => {
    // Arrange
    const html = '<nav><p class="m-0">Contents</p></nav><h2>Title</h2><p>Set up <strong>Pi</strong> &amp;\n go</p><p>More</p>'

    // Act
    const result = excerpt(html)

    // Assert
    expect(result).toBe('Set up Pi & go')
  })

  it('cuts a long paragraph at a word', () => {
    // Arrange
    const html = `<p>${'word '.repeat(50)}</p>`

    // Act
    const result = excerpt(html)

    // Assert
    expect(result).toBe(`${'word '.repeat(32).trim()}…`)
  })

  it('returns nothing when there is no paragraph with text', () => {
    // Arrange
    const html = '<h2>Title</h2><p><img src="a.png"></p><blockquote>\n<p>Careful</p>\n</blockquote>'

    // Act
    const result = excerpt(html)

    // Assert
    expect(result).toBeUndefined()
  })
})
