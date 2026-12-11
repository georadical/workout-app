<script lang="ts">
  import { P } from '$lib/catalog';
  import { equivalentsOf } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { Button } from '$lib/components/ui/button';
  import * as Card from '$lib/components/ui/card';
  import Plus from '@lucide/svelte/icons/plus';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';

  let open = $state(false);
  let all = $state(false);
  const eff = $derived(app.effectiveIds());
  const suggestions = $derived.by(() => {
    const out: string[] = [];
    app.baseWork.forEach((it) => equivalentsOf(it.exerciseId).forEach((id) => { if (!eff.has(id) && !out.includes(id)) out.push(id); }));
    return out;
  });
  const groups = $derived(P.exerciseGroups.filter((g) => g.id !== 'cardio').map((g) => ({ ...g, avail: g.exerciseIds.filter((id) => !eff.has(id) && P.exercises[id]) })).filter((g) => g.avail.length));
  async function add(id: string) { await app.addExercise(id); open = false; all = false; }
</script>

{#snippet opt(id: string)}
  <button class="swopt rounded-md border bg-secondary px-3 py-2.5 text-left text-sm font-semibold active:bg-accent" data-id={id} onclick={() => add(id)}>
    {P.exercises[id].name}<small class="mt-px block text-[11px] font-medium text-dim">{P.exercises[id].muscles || ''}</small>
  </button>
{/snippet}

<Button id="addExBtn" variant="dashed" class="add-ex mb-3.5 h-12 w-full rounded-xl" onclick={() => (open = !open)}><Plus />Agregar ejercicio</Button>
{#if open}
  <Card.Root id="addPanel" class="addpanel open -mt-1.5 mb-3.5 gap-1.5 p-3.5">
    {#if !all}
      <div class="mb-1 text-[11px] font-bold uppercase tracking-[.08em] text-muted-foreground">Suggested · equivalent to today’s work</div>
      <div class="flex flex-col gap-1.5">
        {#each suggestions as id (id)}{#if P.exercises[id]}{@render opt(id)}{/if}{:else}<div class="text-[13px] text-dim">No suggestions left — open all groups.</div>{/each}
      </div>
      <Button variant="ghost" class="mt-2 border border-dashed" onclick={() => (all = true)}>Ver todos los grupos <ChevronDown /></Button>
    {:else}
      {#each groups as g (g.id)}
        <div class="mt-2.5 mb-1.5 text-[11px] font-bold uppercase tracking-[.08em] text-muted-foreground">{g.name}</div>
        <div class="flex flex-col gap-1.5">{#each g.avail as id (id)}{@render opt(id)}{/each}</div>
      {/each}
      <Button variant="ghost" class="mt-2 border border-dashed" onclick={() => (all = false)}><ChevronUp />Solo sugerencias</Button>
    {/if}
  </Card.Root>
{/if}
