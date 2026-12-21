const heading = /<h([1-6])>([\s\S]*?)<\/h\1>/g
const contentsMarker = '<!--contents-->'

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')

const textOf = (html: string) => decode(html.replace(/<[^>]+>/g, '')).trim()

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

type Entry = { level: number; id: string; text: string }

/**
 * Puts a post's headings in order under the page title and links to them.
 *
 * The page title is the h1, so the highest heading in the content becomes h2 whatever level it had in Notion, and the
 * rest keep their depth below it. Each heading gets an id. Where the post has a table-of-contents block (marked in
 * the markdown as <!--contents-->) a list of links to its headings is put in its place.
 */
export function structureHeadings(html: string): string {
  const found = [...html.matchAll(heading)]
  if (found.length === 0) return html.replace(contentsMarker, '')

  const shift = 2 - Math.min(...found.map((match) => Number(match[1])))
  const used = new Map<string, number>()
  const entries: Entry[] = []

  const structured = html.replace(heading, (_, original: string, inner: string) => {
    const level = Math.min(6, Math.max(2, Number(original) + shift))
    const text = textOf(inner)
    const base = slugify(text) || 'section'
    const count = used.get(base) ?? 0
    used.set(base, count + 1)
    const id = count === 0 ? base : `${base}-${count + 1}`

    entries.push({ level, id, text })
    return `<h${level} id="${id}">${inner}</h${level}>`
  })

  return structured.replace(contentsMarker, contents(entries))
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

type Node = Entry & { children: Node[] }

/** A nested list: each heading goes under the nearest heading above it that has a smaller level */
function contents(entries: Entry[]) {
  const roots: Node[] = []
  const ancestors: Node[] = []

  for (const entry of entries) {
    const node: Node = { ...entry, children: [] }
    while (ancestors.length > 0 && ancestors[ancestors.length - 1].level >= node.level) ancestors.pop()
    ;(ancestors[ancestors.length - 1]?.children ?? roots).push(node)
    ancestors.push(node)
  }

  const list = (nodes: Node[], classes: string): string =>
    `<ul class="${classes}">${nodes
      .map(
        (node) =>
          `<li><a class="no-underline! hover:underline!" href="#${node.id}">${escape(node.text)}</a>${
            node.children.length > 0 ? list(node.children, 'mt-1 flex list-none! flex-col gap-1 pl-4!') : ''
          }</li>`
      )
      .join('')}</ul>`

  return `<nav aria-label="Contents" class="rounded-lg border border-rule bg-panel px-4 py-3"><p class="m-0 mb-2 font-mono text-[13px] font-medium text-muted">Contents</p>${list(roots, 'm-0! flex list-none! flex-col gap-1 pl-0!')}</nav>`
}
