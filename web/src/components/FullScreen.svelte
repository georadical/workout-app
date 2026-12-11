<script lang="ts">
  // Full-screen overlay (Adherence / Dashboard) built on the Sheet component.
  import type { Snippet } from 'svelte';
  import * as Sheet from '$lib/components/ui/sheet';
  import { Button } from '$lib/components/ui/button';
  import X from '@lucide/svelte/icons/x';
  let { open = $bindable(false), title, id, children }: { open?: boolean; title: string; id: string; children: Snippet } = $props();
</script>
<Sheet.Root bind:open>
  <Sheet.Content side="full" {id} class="gap-0">
    <div class="flex items-center justify-between px-5 pt-3.5 pb-1.5">
      <Sheet.Title class="text-[17px]">{title}</Sheet.Title>
      <Sheet.Close>
        {#snippet child({ props })}<Button {...props} variant="outline" size="sm" class="t-close rounded-full bg-card">Close <X /></Button>{/snippet}
      </Sheet.Close>
    </div>
    <div class="mx-auto w-full max-w-[560px] flex-1 overflow-y-auto px-[18px] pt-2.5 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
      {@render children()}
    </div>
  </Sheet.Content>
</Sheet.Root>
