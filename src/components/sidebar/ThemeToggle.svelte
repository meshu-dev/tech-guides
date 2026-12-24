<script lang="ts">
  import { onMount } from 'svelte'

  let dark = $state(false)

  // Follows the system setting until the visitor uses the toggle, then their choice is kept
  const read = () => {
    const chosen = document.documentElement.dataset.theme
    dark = chosen ? chosen === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  }

  onMount(() => {
    read()
    const system = matchMedia('(prefers-color-scheme: dark)')
    system.addEventListener('change', read)
    return () => system.removeEventListener('change', read)
  })

  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage can be blocked; the choice then lasts until the page is reloaded
    }
    dark = next === 'dark'
  }
</script>

<button
  type="button"
  aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
  aria-pressed={dark}
  onclick={toggle}
  class="group grid size-9 pointer-coarse:size-11 cursor-pointer place-items-center rounded-lg border border-rule bg-panel text-ink hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
>
  <!-- Moon in light mode (switches to dark), sun in dark mode (switches to light) -->
  <svg class="size-[18px] group-aria-pressed:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
  <svg class="hidden size-[18px] group-aria-pressed:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
</button>
