<script lang="ts">
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import { cn, type WithElementRef } from '$lib/utils';
  let { ref = $bindable(null), value = $bindable(), class: className, children, ...restProps }: WithElementRef<HTMLSelectAttributes> = $props();
</script>
<select
  bind:this={ref}
  bind:value
  data-slot="native-select"
  class={cn('bg-secondary h-11 w-full appearance-none rounded-md border px-3 text-[15px] font-semibold outline-none focus-visible:border-primary', className)}
  {...restProps}
>
  {@render children?.()}
</select>
