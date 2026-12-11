<script lang="ts">
  import { Label as LabelPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils';
  let { ref = $bindable(null), class: className, ...restProps }: LabelPrimitive.RootProps = $props();
</script>
<LabelPrimitive.Root bind:ref data-slot="label" class={cn('text-muted-foreground text-[10px] font-bold uppercase tracking-[.1em]', className)} {...restProps} />
