<script lang="ts">
  import { onMount } from 'svelte'
  import { filter, syncWithAddress } from '@/lib/ui/filter.svelte'

  type Props = { categories: { name: string; count: number }[] }
  const { categories }: Props = $props()

  onMount(() => syncWithAddress(categories.map((category) => category.name)))

  const href = (name: string) => (name === 'All' ? '/' : `/#${encodeURIComponent(name)}`)

  // On the home page "All" clears the filter in place instead of reloading the page
  function show(event: MouseEvent, name: string) {
    if (!filter.onHome || name !== 'All') return
    event.preventDefault()
    history.pushState(null, '', '/')
    filter.category = 'All'
  }
</script>

<!-- The search text is at least 16px, or Safari on an iPhone zooms in when it is tapped -->
<form action="/" role="search" onsubmit={(event) => filter.onHome && event.preventDefault()}>
  <input
    id="q"
    name="q"
    type="search"
    placeholder={`Search ${categories[0]?.count ?? 0} guides`}
    aria-label="Search guides"
    autocomplete="off"
    bind:value={filter.q}
    class="w-full rounded-lg border border-rule bg-panel px-3 py-2.5 font-mono text-base text-ink placeholder:text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-accent/30"
  />
</form>

<nav aria-label="Categories" class="flex flex-row flex-wrap gap-x-4 gap-y-1 md:flex-col md:gap-0.5">
  {#each categories as category (category.name)}
    <a
      href={href(category.name)}
      onclick={(event) => show(event, category.name)}
      aria-current={filter.onHome && filter.category === category.name}
      class="flex items-baseline justify-between gap-2 border-b-2 border-transparent py-1.5 font-medium text-muted hover:text-ink pointer-coarse:py-2 aria-[current=true]:border-accent aria-[current=true]:text-ink md:rounded-md md:border-b-0 md:border-l-2 md:px-2.5 md:hover:bg-panel md:aria-[current=true]:bg-panel"
    >
      {category.name}
      <span class="font-mono text-[13px]">{category.count}</span>
    </a>
  {/each}
</nav>
