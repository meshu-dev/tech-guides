/**
 * What the sidebar's search box and category links ask the guide list to show.
 * The sidebar and the list are separate islands, and both import this one object.
 */
export const filter = $state({
  q: '',
  category: 'All',
  /** Only the home page has a list to filter; elsewhere the sidebar links to it */
  onHome: false
})

export function matches(title: string, category: string) {
  return (
    (filter.category === 'All' || category === filter.category) &&
    title.toLowerCase().includes(filter.q.trim().toLowerCase())
  )
}

/** The title split around the first match for the search, so the match can be marked */
export function highlight(title: string) {
  const term = filter.q.trim()
  const at = term ? title.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (at < 0) return { before: title, match: '', after: '' }
  return { before: title.slice(0, at), match: title.slice(at, at + term.length), after: title.slice(at + term.length) }
}

/** Reads the category from the address (/#Dev) and the search from /?q=, and keeps the category following the address */
export function syncWithAddress(categories: string[]) {
  filter.onHome = location.pathname === '/'
  if (!filter.onHome) return

  const read = () => {
    const name = decodeURIComponent(location.hash.slice(1))
    filter.category = categories.includes(name) ? name : 'All'
  }
  filter.q = new URLSearchParams(location.search).get('q') ?? ''
  read()
  addEventListener('hashchange', read)
  return () => removeEventListener('hashchange', read)
}
