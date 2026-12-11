<script lang="ts">
  import type { WorkItem } from '$lib/catalog';
  import { getLogs, latest, type Rec } from '$lib/db';
  import { BW_MODES, exType, modeHasLoad, todayStr, type BwMode } from '$lib/logic';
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
  const blank = (): { w: string; r: string; sec: string; ok: boolean; m: BwMode } => ({ w: '', r: '', sec: '', ok: false, m: 'bw' });
  // svelte-ignore state_referenced_locally
  let rows = $state(Array.from({ length: it.sets }, blank));
  let unit = $derived(app.exUnit(it.exerciseId));
  let touched = false; // user changed a mode: don't overwrite with last session's modes

  $effect(() => {
    getLogs(app.recKey(it)).then((l) => {
      prev = latest(l);
      // bodyweight exercises start from last session's mode per set
      if (t === 'bw' && prev?.type === 'bw' && !touched) {
        const ps = prev.sets || [];
        rows.forEach((row, i) => { const p = ps[i] || ps[ps.length - 1]; if (p?.m) row.m = p.m; });
      }
    });
  });
  const modeOf = (m: string) => BW_MODES.find((x) => x.m === m) || BW_MODES[0];
  const allMode = $derived(rows.every((r) => r.m === rows[0].m) ? rows[0].m : '');
  function setAllModes(m: string) { if (!m) return; touched = true; rows.forEach((r) => (r.m = m as BwMode)); }
  function cycleMode(row: { m: BwMode }) {
    touched = true;
    const i = BW_MODES.findIndex((x) => x.m === row.m);
    row.m = BW_MODES[(i + 1) % BW_MODES.length].m;
  }
  const anyLoad = $derived(rows.some((r) => modeHasLoad(r.m)));

  const num = (v: string | number) => (String(v).trim() === '' || isNaN(+v) ? null : +v);
  async function save() {
    const sets: any[] = [];
    rows.forEach((r) => {
      const w = String(r.w).trim(), rr = String(r.r).trim(), s = String(r.sec).trim();
      if (t === 'weight') { if (w !== '' || rr !== '') sets.push({ w: num(w), r: num(rr) }); }
      else if (t === 'bw') { if (rr !== '') sets.push(modeHasLoad(r.m) ? { m: r.m, w: num(w), r: num(rr) } : { m: r.m, r: num(rr) }); }
      else if (t === 'amrap') { if (rr !== '') sets.push({ r: num(rr) }); }
      else if (s !== '') sets.push({ sec: num(s) });
    });
    if (!sets.length) return false;
    const key = app.recKey(it);
    const rec: Rec = { id: `${key}:${todayStr()}`, key, date: todayStr(), ts: Date.now(), type: t, sets };
    if (t === 'weight' || t === 'bw') rec.unit = unit;
    if (t === 'bw') rec.updatedAt = rec.ts;
    await app.save(rec);
    return true;
  }
  function setUnit(u: string) {
    if (!u || u === unit) return;
    app.setUnit(it.exerciseId, u);
    if (t === 'weight') rows = Array.from({ length: it.sets }, blank); // classic rebuilds the panel
  }
  const ph = (i: number, k: string, fb: string) => (prev?.sets?.[i]?.[k] ?? fb) + '';
  const inputCls = 'h-11 min-w-0 flex-1 text-center tabular px-1';
</script>

{#if t === 'bw'}
  <div class="mode-tog mb-3 flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">
    <span class="w-full">All sets</span>
    <ToggleGroup.Root type="single" class="grid w-full grid-cols-4" value={allMode} onValueChange={(v) => setAllModes(v as string)}>
      {#each BW_MODES as bm}
        <ToggleGroup.Item value={bm.m} data-m={bm.m} class={cn('mt px-1', allMode === bm.m && 'on')} aria-label={bm.label}>{bm.short}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </div>
{/if}
{#if t === 'weight' || (t === 'bw' && anyLoad)}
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
    {:else if t === 'bw'}
      <button type="button" class={cn('mode h-11 w-[58px] shrink-0 rounded-md border text-[11px] font-bold uppercase', row.m === 'bw' ? 'bg-secondary text-muted-foreground' : row.m === 'add' ? 'border-primary/50 text-primary' : 'border-warning/50 text-warning')}
        data-m={row.m} onclick={() => cycleMode(row)} aria-label="Set mode: {modeOf(row.m).label}">{modeOf(row.m).short}</button>
      {#if modeHasLoad(row.m)}
        <Input class={cn('w', inputCls)} type="number" inputmode="decimal" placeholder={row.m === 'add' ? '+' + unit : '−' + unit} bind:value={row.w} />
      {/if}
      <Input class={cn('r', inputCls)} type="number" inputmode="numeric" placeholder={ph(i, 'r', 'reps')} bind:value={row.r} />
      {#if !modeHasLoad(row.m)}<span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">rep</span>{/if}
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
