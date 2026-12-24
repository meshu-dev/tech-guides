<script lang="ts">
  import { isIndented } from '@/lib/ui/code-blocks'

  type Props = { language: string; code: string }
  const { language, code }: Props = $props()
  const scrolls = $derived(isIndented(code))

  let codeElement: HTMLElement
  let label = $state('Copy')

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      label = 'Copied'
    } catch {
      // Clipboard access can be refused; select the text so it can be copied by hand
      getSelection()?.selectAllChildren(codeElement)
      label = 'Selected'
    }
    setTimeout(() => (label = 'Copy'), 1600)
  }
</script>

<div class="overflow-hidden rounded-[10px] border border-rule bg-code">
  <div class="flex items-center justify-between pt-1.5 pr-2 pl-3.5 font-mono text-xs text-[#a59fc0]">
    <span>{language}</span>
    <!-- On touch screens the area that responds to a tap reaches past the button's edges -->
    <button
      type="button"
      onclick={copy}
      class="relative cursor-pointer rounded-[5px] bg-[#2a2250] px-2.5 py-1 font-mono text-xs font-medium text-[#ece8f8] hover:bg-[#3a3070] pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-top-1.5 pointer-coarse:after:-bottom-3.5 focus-visible:outline-2 focus-visible:outline-accent"
    >
      {label}
    </button>
  </div>
  <!-- Long commands wrap; indented code scrolls sideways instead, to keep its shape. No whitespace inside pre, or it would show in the code -->
  <pre class="m-0 overflow-x-auto px-3.5 pt-1.5 pb-3.5 font-mono text-[14.5px] leading-relaxed text-[#ece8f8]"><code bind:this={codeElement} class="border-0! bg-transparent! p-0! {scrolls ? 'whitespace-pre' : 'whitespace-pre-wrap wrap-anywhere'}">{code}</code></pre>
</div>
