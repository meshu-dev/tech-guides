import { describe, expect, it } from 'vite-plus/test'
import { isIndented, splitCodeBlocks } from '@/lib/ui/code-blocks'

describe('splitCodeBlocks', () => {
  it('returns one html segment when there is no code', () => {
    // Arrange
    const html = '<p>Hello</p>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments).toEqual([{ type: 'html', html: '<p>Hello</p>' }])
  })

  it('returns nothing for empty or blank html', () => {
    // Arrange
    const empty = ''
    const blank = '  \n '

    // Act
    const fromEmpty = splitCodeBlocks(empty)
    const fromBlank = splitCodeBlocks(blank)

    // Assert
    expect(fromEmpty).toEqual([])
    expect(fromBlank).toEqual([])
  })

  it('splits the text around a code block and keeps the language', () => {
    // Arrange
    const html = '<p>Before</p><pre><code class="language-bash">ls -la</code></pre><p>After</p>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments).toEqual([
      { type: 'html', html: '<p>Before</p>' },
      { type: 'code', language: 'bash', code: 'ls -la' },
      { type: 'html', html: '<p>After</p>' }
    ])
  })

  it('uses an empty language when the block has none', () => {
    // Arrange
    const html = '<pre><code>plain</code></pre>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments).toEqual([{ type: 'code', language: '', code: 'plain' }])
  })

  it('turns escaped characters in code back into text', () => {
    // Arrange
    const html = '<pre><code class="language-html">&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;</code></pre>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments).toEqual([{ type: 'code', language: 'html', code: `<a href="x">Tom & Jerry's</a>` }])
  })

  it('handles several code blocks in a row', () => {
    // Arrange
    const html = '<pre><code class="language-sh">a</code></pre><pre><code class="language-sh">b</code></pre>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments.map((segment) => segment.type)).toEqual(['code', 'code'])
  })

  it('keeps multi-line code as written', () => {
    // Arrange
    const html = '<pre><code class="language-sh">one\ntwo\n</code></pre>'

    // Act
    const segments = splitCodeBlocks(html)

    // Assert
    expect(segments).toEqual([{ type: 'code', language: 'sh', code: 'one\ntwo\n' }])
  })
})

describe('isIndented', () => {
  it('is true when a line starts with a space or tab', () => {
    // Arrange
    const codes = ['services:\n  app:\n', 'if (a) {\n\tb()\n}']

    // Act
    const results = codes.map(isIndented)

    // Assert
    expect(results).toEqual([true, true])
  })

  it('is false for plain commands and blank lines', () => {
    // Arrange
    const codes = ['docker pull floci/floci:latest', 'one\n   \ntwo\n', '']

    // Act
    const results = codes.map(isIndented)

    // Assert
    expect(results).toEqual([false, false, false])
  })
})
