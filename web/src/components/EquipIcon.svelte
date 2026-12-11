<script lang="ts">
  import { iconFor } from '$lib/catalog';
  import { cn } from '$lib/utils';
  let { id, class: className = '' }: { id: string; class?: string } = $props();
</script>
<span class={cn('inline-flex [&_svg]:size-full', className)} aria-hidden="true">{@html iconFor(id)}</span>
