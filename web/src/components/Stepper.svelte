<script lang="ts">
  import * as Card from '$lib/components/ui/card';
  import { Label } from '$lib/components/ui/label';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  let { label, value = $bindable(0), step = 1, min = 0, max = 999, seconds = true, onchange = () => {} }:
    { label: string; value?: number; step?: number; min?: number; max?: number; seconds?: boolean; onchange?: () => void } = $props();
  function bump(d: number) { value = Math.max(min, Math.min(max, value + d * step)); onchange(); }
  const btn = 'flex size-8 items-center justify-center rounded-md bg-secondary active:bg-phase active:text-primary-foreground';
</script>
<Card.Root class="min-w-0 flex-1 basis-0 rounded-xl px-3 py-2.5">
  <Label class="mb-1.5 block">{label}</Label>
  <div class="flex items-center justify-between">
    <button class={btn} onclick={() => bump(-1)} aria-label="Less"><Minus class="size-4" /></button>
    <span class="tabular text-lg font-bold">{value}{seconds ? 's' : ''}</span>
    <button class={btn} onclick={() => bump(1)} aria-label="More"><Plus class="size-4" /></button>
  </div>
</Card.Root>
