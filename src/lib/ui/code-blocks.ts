import { unescapeHtml } from '@/lib/utils/text'

export type Segment = { type: 'html'; html: string } | { type: 'code'; language: string; code: string }

const codeBlock = /<pre><code(?: class="language-([\w-]+)")?>([\s\S]*?)<\/code><\/pre>/g

/** Splits a post's HTML into the text around its code blocks and the code blocks themselves */
export function splitCodeBlocks(html: string): Segment[] {
  const segments: Segment[] = []
  let last = 0

  for (const match of html.matchAll(codeBlock)) {
    const before = html.slice(last, match.index)
    if (before.trim()) segments.push({ type: 'html', html: before })
    segments.push({ type: 'code', language: match[1] ?? '', code: unescapeHtml(match[2]) })
    last = match.index + match[0].length
  }

  const rest = html.slice(last)
  if (rest.trim()) segments.push({ type: 'html', html: rest })
  return segments
}

/** Whether any line starts with a space or tab. Wrapping such code would put the rest of a long line at the left edge, as if it were not indented. */
export const isIndented = (code: string) => /^[ \t]+\S/m.test(code)
