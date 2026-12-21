<script lang="ts">
  import { onMount } from 'svelte'

  // The contents list the guide already has, shown beside it and following the reader
  const { html }: { html: string } = $props()

  let rail: HTMLElement
  let barTop = $state(0)
  let barHeight = $state(0)
  let ready = $state(false)

  onMount(() => {
    const links = [...rail.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
    const headings = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1)))).filter((el) => el !== null)

    // The current section is the last heading that has passed the upper part of the screen
    function update() {
      let current = 0
      headings.forEach((heading, index) => {
        if (heading.getBoundingClientRect().top <= window.innerHeight * 0.3) current = index
      })
      links.forEach((link, index) => (index === current ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current')))

      const active = links[current]
      if (active) {
        const box = rail.getBoundingClientRect()
        const item = active.getBoundingClientRect()
        barTop = item.top - box.top
        barHeight = item.height
        ready = true
      }
    }

    update()
    addEventListener('scroll', update, { passive: true })
    addEventListener('resize', update)
    return () => {
      removeEventListener('scroll', update)
      removeEventListener('resize', update)
    }
  })
</script>

<aside class="sticky top-7 hidden max-h-[calc(100vh-3.5rem)] self-start overflow-y-auto pt-7 rail:block" aria-label="On this page">
  <div
    bind:this={rail}
    class="relative border-l border-rule pl-3 [&_a]:block [&_a]:py-1 [&_a]:text-sm [&_a]:leading-snug [&_a]:text-muted [&_a]:hover:text-ink [&_a[aria-current]]:font-semibold [&_a[aria-current]]:text-ink [&_nav]:border-0 [&_nav]:bg-transparent [&_nav]:p-0 [&_nav]:rounded-none [&_ul]:m-0"
  >
    <span
      aria-hidden="true"
      class="absolute -left-px w-0.5 bg-accent {ready ? 'transition-[top,height] duration-200 motion-reduce:transition-none' : ''}"
      style:top="{barTop}px"
      style:height="{barHeight}px"
    ></span>
    {@html html.replace(' data-contents-inline', '').replace('>Contents<', '>On this page<')}
  </div>
</aside>
