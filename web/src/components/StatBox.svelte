<script lang="ts">
  import * as Card from '$lib/components/ui/card';
  let { value, label, id, labelId }: { value: string | number; label: string; id?: string; labelId?: string } = $props();
</script>
<Card.Root class="min-w-20 flex-1 p-3">
  <b {id} class="tabular block text-2xl font-extrabold">{value}</b>
  <small id={labelId} class="mt-0.5 block text-[10px] uppercase tracking-[.08em] text-muted-foreground">{label}</small>
</Card.Root>
