<script lang="ts">
  import { exIcon } from '$lib/icons';
  import { cn } from '$lib/utils';
  let { id, class: className = '' }: { id: string; class?: string } = $props();
  const ic = $derived(exIcon(id));
</script>
<span
  class={cn('ex-icon flex items-center justify-center rounded-xl border [&_svg]:size-7', className)}
  style="color:{ic.color};background:color-mix(in oklab,{ic.color} 13%,transparent);border-color:color-mix(in oklab,{ic.color} 28%,transparent)"
  data-kind={ic.kind} aria-hidden="true">{@html ic.svg}</span>
