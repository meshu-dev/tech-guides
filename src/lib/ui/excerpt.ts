import { unescapeHtml } from '@/lib/utils/text'

const MAX_LENGTH = 160

/** The start of a guide's first paragraph as plain text, for the page's description. Undefined when it has none. */
export function excerpt(html: string): string | undefined {
  // Paragraphs from markdown have no attributes, which leaves out the heading of the contents list
  // Quotes are usually side notes, so they are no summary of the guide
  const body = html.replace(/<blockquote>[\s\S]*?<\/blockquote>/g, '')
  for (const [, inner] of body.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
    const text = unescapeHtml(inner.replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim()
    if (!text) continue
    if (text.length <= MAX_LENGTH) return text
    return `${text.slice(0, MAX_LENGTH).replace(/\s+\S*$/, '')}…`
  }
}
