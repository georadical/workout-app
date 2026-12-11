<script lang="ts">
  import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils';
  let { ref = $bindable(null), value = $bindable(), class: className, ...restProps }: ToggleGroupPrimitive.RootProps = $props();
</script>
<ToggleGroupPrimitive.Root bind:ref bind:value={value as never} data-slot="toggle-group" class={cn('flex items-center gap-1.5', className)} {...restProps} />
