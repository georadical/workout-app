<script lang="ts">
  import type { WorkItem } from '$lib/catalog';
  import { getLogs, latest, type Rec } from '$lib/db';
  import { exType, todayStr } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { Input } from '$lib/components/ui/input';
  import * as ToggleGroup from '$lib/components/ui/toggle-group';
  import Check from '@lucide/svelte/icons/check';
  import { cn } from '$lib/utils';
  import SaveButton from './SaveButton.svelte';

  let { it }: { it: WorkItem } = $props();
  // `it` is fixed per card (cards are keyed), so reading it once is intended.
  // svelte-ignore state_referenced_locally
  const t = exType(it);
  let prev = $state<Rec | undefined>();
  // svelte-ignore state_referenced_locally
  let rows = $state(Array.from({ length: it.sets }, () => ({ w: '', r: '', sec: '', ok: false })));
  let unit = $derived(app.exUnit(it.exerciseId));

  $effect(() => { getLogs(app.recKey(it)).then((l) => (prev = latest(l))); });

  const num = (v: string | number) => (String(v).trim() === '' || isNaN(+v) ? null : +v);
  async function save() {
    const sets: any[] = [];
    rows.forEach((r) => {
      const w = String(r.w).trim(), rr = String(r.r).trim(), s = String(r.sec).trim();
      if (t === 'weight') { if (w !== '' || rr !== '') sets.push({ w: num(w), r: num(rr) }); }
      else if (t === 'amrap') { if (rr !== '') sets.push({ r: num(rr) }); }
      else if (s !== '') sets.push({ sec: num(s) });
    });
    if (!sets.length) return false;
    const key = app.recKey(it);
    const rec: Rec = { id: `${key}:${todayStr()}`, key, date: todayStr(), ts: Date.now(), type: t, sets };
    if (t === 'weight') rec.unit = unit;
    await app.save(rec);
    return true;
  }
  function setUnit(u: string) {
    if (!u || u === unit) return;
    app.setUnit(it.exerciseId, u);
    rows = Array.from({ length: it.sets }, () => ({ w: '', r: '', sec: '', ok: false })); // classic rebuilds the panel
  }
  const ph = (i: number, k: string, fb: string) => (prev?.sets?.[i]?.[k] ?? fb) + '';
  const inputCls = 'h-11 flex-1 text-center tabular px-2';
</script>

{#if t === 'weight'}
  <div class="unit-tog mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">
    <span>Unit</span>
    <ToggleGroup.Root type="single" value={unit} onValueChange={(v) => setUnit(v as string)}>
      {#each ['kg', 'lb'] as u}
        <ToggleGroup.Item value={u} data-u={u} class={cn('ut', unit === u && 'on')}>{u}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </div>
{/if}
{#each rows as row, i (i)}
  <div class="setrow mb-2 flex items-center gap-2">
    <span class="sn w-6 shrink-0 text-center text-xs font-bold text-muted-foreground">{i + 1}</span>
    {#if t === 'weight'}
      <Input class={cn('w', inputCls)} type="number" inputmode="decimal" placeholder={ph(i, 'w', unit)} bind:value={row.w} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">{unit}</span>
      <Input class={cn('r', inputCls)} type="number" inputmode="numeric" placeholder={ph(i, 'r', 'reps')} bind:value={row.r} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">rep</span>
    {:else if t === 'amrap'}
      <Input class={cn('r', inputCls)} type="number" inputmode="numeric" placeholder={ph(i, 'r', 'reps')} bind:value={row.r} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">rep</span>
    {:else}
      <Input class={cn('sec', inputCls)} type="number" inputmode="numeric" placeholder={ph(i, 'sec', 'sec')} bind:value={row.sec} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">sec</span>
    {/if}
    <button
      class={cn('done-set flex h-11 w-11 shrink-0 items-center justify-center rounded-md border', row.ok ? 'ok border-transparent bg-primary text-primary-foreground' : 'bg-secondary text-primary')}
      onclick={() => (row.ok = !row.ok)} aria-label="Set done"><Check class="size-4" /></button>
  </div>
{/each}
<SaveButton label="Save session" onsave={save} />
