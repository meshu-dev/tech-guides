<script lang="ts">
  import { filter, highlight, matches } from '../lib/filter.svelte'

  type Guide = { slug: string; title: string; category: string; date: string | null; dateLabel: string }
  const { guides }: { guides: Guide[] } = $props()

  const shown = $derived(guides.filter((guide) => matches(guide.title, guide.category)))
</script>

<div class="mb-2 flex items-baseline justify-between border-b border-rule pb-3">
  <h1 class="text-2xl font-semibold tracking-tight">
    {filter.category === 'All' ? 'All guides' : `${filter.category} guides`}
  </h1>
  <span class="font-mono text-[13px] text-muted">{shown.length}</span>
</div>

<div>
  {#each shown as guide (guide.slug)}
    {@const title = highlight(guide.title)}
    <a
      href={`/blog/${guide.slug}/`}
      class="-mx-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 gap-y-1 rounded-lg px-2.5 py-3 hover:bg-panel max-sm:grid-cols-1"
    >
      <span class="text-[1.05rem] font-semibold">
        {title.before}{#if title.match}<mark class="rounded-xs bg-accent/25 text-inherit">{title.match}</mark>{/if}{title.after}
      </span>
      <span class="flex items-center gap-3 font-mono text-[13px] text-muted tabular-nums">
        <!-- The category chip only shows in the All list, where it is the one thing that tells the guides apart -->
        {#if filter.category === 'All'}
          <em class="min-w-[4.6rem] rounded border border-rule bg-panel px-2 py-px text-center font-medium not-italic text-ink">
            {guide.category}
          </em>
        {/if}
        <time datetime={guide.date ?? undefined} class="min-w-[6.4rem] text-right max-sm:min-w-0 max-sm:text-left">
          {guide.dateLabel}
        </time>
      </span>
    </a>
  {/each}
</div>

{#if shown.length === 0}
  <p class="py-8 text-muted">No guide matches that search. Clear it or pick another category.</p>
{/if}
