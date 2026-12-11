<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { cn, type WithElementRef } from '$lib/utils';
  let { ref = $bindable(null), value = $bindable(), class: className, ...restProps }: WithElementRef<HTMLInputAttributes> = $props();
</script>
<input
  bind:this={ref}
  bind:value
  data-slot="input"
  class={cn(
    'bg-secondary placeholder:text-muted-foreground/70 flex h-11 w-full min-w-0 rounded-md border px-3 text-base font-semibold outline-none transition-[color,box-shadow] focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-50',
    className
  )}
  {...restProps}
/>
