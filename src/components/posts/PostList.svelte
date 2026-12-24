<script lang="ts">
  import { filter, highlight, matches } from '@/lib/ui/filter.svelte'

  type Post = { slug: string; title: string; category: string; date: string; dateLabel: string }
  const { posts }: { posts: Post[] } = $props()

  const shown = $derived(posts.filter((post) => matches(post.title, post.category)))
</script>

<div class="mb-2 border-b border-rule pb-3">
  <h1 class="text-2xl font-semibold tracking-tight">
    {filter.category === 'All' ? 'All guides' : `${filter.category} guides`}
  </h1>
</div>

<div>
  {#each shown as post (post.slug)}
    {@const title = highlight(post.title)}
    <a
      href={`/${post.slug}/`}
      class="-mx-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-5 gap-y-1 rounded-lg px-2.5 py-3 hover:bg-panel max-sm:grid-cols-1"
    >
      <span class="text-[1.05rem] font-semibold">
        {title.before}{#if title.match}<mark class="rounded-xs bg-accent/25 text-inherit">{title.match}</mark>{/if}{title.after}
      </span>
      <span class="flex items-center gap-3 font-mono text-[13px] text-muted tabular-nums">
        <!-- The category chip only shows in the All list, where it is the one thing that tells the posts apart -->
        {#if filter.category === 'All'}
          <em class="min-w-[4.6rem] rounded border border-rule bg-panel px-2 py-px text-center font-medium not-italic text-ink lowercase">
            {post.category}
          </em>
        {/if}
        <time datetime={post.date} class="min-w-[6.4rem] text-right max-sm:min-w-0 max-sm:text-left">
          {post.dateLabel}
        </time>
      </span>
    </a>
  {/each}
</div>

{#if posts.length === 0}
  <p class="py-8 text-muted">There are no guides yet.</p>
{:else if shown.length === 0}
  <p class="py-8 text-muted">No guide matches that search. Clear it or pick another category.</p>
{/if}
