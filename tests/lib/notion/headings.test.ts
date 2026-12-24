import { describe, expect, it } from 'vite-plus/test'
import { structureHeadings } from '@/lib/notion/headings'

const marker = '<!--contents-->'

describe('structureHeadings', () => {
  it('leaves html without headings alone and drops the contents marker', () => {
    // Arrange
    const plain = '<p>Hi</p>'
    const withMarker = `${marker}<p>Hi</p>`

    // Act
    const fromPlain = structureHeadings(plain)
    const fromMarker = structureHeadings(withMarker)

    // Assert
    expect(fromPlain).toBe('<p>Hi</p>')
    expect(fromMarker).toBe('<p>Hi</p>')
  })

  it('moves the highest heading to h2 and keeps the depth below it', () => {
    // Arrange
    const html = '<h1>Intro</h1><h3>Deep</h3>'

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toBe('<h2 id="intro">Intro</h2><h4 id="deep">Deep</h4>')
  })

  it('does not move headings that already start at h2', () => {
    // Arrange
    const html = '<h2>A</h2><h3>B</h3>'

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toBe('<h2 id="a">A</h2><h3 id="b">B</h3>')
  })

  it('never goes deeper than h6', () => {
    // Arrange
    const html = '<h1>A</h1><h6>B</h6>'

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toContain('<h6 id="b">B</h6>')
  })

  it('gives repeated headings their own ids', () => {
    // Arrange
    const html = '<h2>Setup</h2><h2>Setup</h2><h2>Setup</h2>'

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toContain('id="setup"')
    expect(result).toContain('id="setup-2"')
    expect(result).toContain('id="setup-3"')
  })

  it('falls back to "section" when a heading has no letters or digits', () => {
    // Arrange
    const html = '<h2>!!!</h2>'

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toBe('<h2 id="section">!!!</h2>')
  })

  it('reads the text of headings that hold other tags and entities', () => {
    // Arrange
    const html = `<h2>Tom &amp; <em>Jerry</em>'s &lt;tips&gt;</h2>${marker}`

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toContain('id="tom-jerry-s-tips"')
    expect(result).toContain("Tom &amp; Jerry's &lt;tips&gt;</a>")
    expect(result).toContain('href="#tom-jerry-s-tips"')
  })

  it('replaces the marker with a contents list of links', () => {
    // Arrange
    const html = `${marker}<h2>One</h2><h2>Two</h2>`

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toContain('<nav aria-label="Contents"')
    expect(result).toContain('href="#one"')
    expect(result).toContain('href="#two"')
    expect(result).not.toContain(marker)
  })

  it('nests headings under the nearest heading above that is higher up', () => {
    // Arrange
    const html = `${marker}<h1>A</h1><h2>B</h2><h3>C</h3><h2>D</h2>`

    // Act
    const nav = structureHeadings(html).match(/<nav[\s\S]*<\/nav>/)![0]

    // Assert
    // the list itself, A's children and B's children
    expect(nav.match(/<ul/g)).toHaveLength(3)
    expect(nav.indexOf('href="#d"')).toBeGreaterThan(nav.indexOf('href="#c"'))
    // D is a sibling of B, so it opens its own item inside A's list
    expect(nav).toMatch(/<\/li><li><a[^>]*href="#d"/)
  })

  it('copes with headings that skip a level or go back up', () => {
    // Arrange
    const html = `${marker}<h2>A</h2><h4>B</h4><h3>C</h3>`

    // Act
    const nav = structureHeadings(html).match(/<nav[\s\S]*<\/nav>/)![0]

    // Assert
    expect(nav).toContain('href="#a"')
    expect(nav).toContain('href="#b"')
    expect(nav).toContain('href="#c"')
  })

  it('escapes the heading text shown in the contents', () => {
    // Arrange
    const html = `${marker}<h2>A &lt;b&gt; &amp; c</h2>`

    // Act
    const result = structureHeadings(html)

    // Assert
    expect(result).toContain('>A &lt;b&gt; &amp; c</a>')
  })
})
