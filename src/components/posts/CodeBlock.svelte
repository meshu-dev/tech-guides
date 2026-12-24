<script lang="ts">
  type Props = { language: string; code: string }
  const { language, code }: Props = $props()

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
    <button
      type="button"
      onclick={copy}
      class="cursor-pointer rounded-[5px] bg-[#2a2250] px-2.5 py-1 font-mono text-xs font-medium text-[#ece8f8] hover:bg-[#3a3070] focus-visible:outline-2 focus-visible:outline-accent"
    >
      {label}
    </button>
  </div>
  <!-- Long commands wrap instead of scrolling sideways. No whitespace inside pre, or it would show in the code -->
  <pre class="m-0 px-3.5 pt-1.5 pb-3.5 font-mono text-[14.5px] leading-relaxed text-[#ece8f8]"><code bind:this={codeElement} class="border-0! bg-transparent! p-0! whitespace-pre-wrap wrap-anywhere">{code}</code></pre>
</div>
