<script lang="ts">
  import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils';
  let { ref = $bindable(null), class: className, ...restProps }: ToggleGroupPrimitive.ItemProps = $props();
</script>
<ToggleGroupPrimitive.Item
  bind:ref
  data-slot="toggle-group-item"
  class={cn('bg-secondary text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground inline-flex h-8 items-center justify-center rounded-md border px-4 text-sm font-bold data-[state=on]:border-transparent', className)}
  {...restProps}
/>
