<script lang="ts">
  import { Tabs as TabsPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils';
  let { ref = $bindable(null), class: className, ...restProps }: TabsPrimitive.TriggerProps = $props();
</script>
<TabsPrimitive.Trigger
  bind:ref
  data-slot="tabs-trigger"
  class={cn('text-muted-foreground data-[state=active]:bg-secondary data-[state=active]:text-foreground inline-flex h-9 flex-1 items-center justify-center rounded-md px-3 text-sm font-bold transition-colors', className)}
  {...restProps}
/>
