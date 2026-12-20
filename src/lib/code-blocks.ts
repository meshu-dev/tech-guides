export type Segment = { type: 'html'; html: string } | { type: 'code'; language: string; code: string }

const codeBlock = /<pre><code(?: class="language-([\w-]+)")?>([\s\S]*?)<\/code><\/pre>/g

// marked escapes these characters in code; a component shows the text as it is, so turn them back
const unescapeHtml = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')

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
