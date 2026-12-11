<script lang="ts">
  import { Tabs as TabsPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils';
  let { ref = $bindable(null), class: className, ...restProps }: TabsPrimitive.ListProps = $props();
</script>
<TabsPrimitive.List bind:ref data-slot="tabs-list" class={cn('bg-card inline-flex w-full items-center gap-1 rounded-lg border p-1', className)} {...restProps} />
