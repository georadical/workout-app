<script lang="ts">
  // Form for ONE set ("Add work"). Each save appends the set to the record of the
  // selected date (id `${key}:${date}`), so a day's work is built set by set.
  import type { WorkItem } from '$lib/catalog';
  import type { Rec } from '$lib/db';
  import { BW_MODES, exType, modeHasLoad, weightHint, type BwMode } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import * as ToggleGroup from '$lib/components/ui/toggle-group';
  import { cn } from '$lib/utils';

  let { it, cur, onclose, onsaved }: { it: WorkItem; cur?: Rec; onclose: () => void; onsaved?: () => void } = $props();
  // `it` / `cur` are fixed while the form is open (it is recreated on each open).
  // svelte-ignore state_referenced_locally
  const t = exType(it);
  // svelte-ignore state_referenced_locally
  const prevSet: any = cur?.sets?.[cur.sets.length - 1];
  // Start from the previous set of THIS day (same mode / load), never from older sessions.
  let m = $state<BwMode>(prevSet?.m || 'bw');
  let w = $state(prevSet?.w != null ? String(prevSet.w) : '');
  let r = $state('');
  let sec = $state('');
  let err = $state(false);
  let unit = $derived(app.exUnit(it.exerciseId));
  // svelte-ignore state_referenced_locally
  const setNo = (cur?.sets?.length || 0) + 1;

  const num = (v: string | number) => (String(v).trim() === '' || isNaN(+v) ? null : +v);
  // svelte-ignore state_referenced_locally
  const repHint = it.repRange ? (it.repRange[0] === it.repRange[1] ? `${it.repRange[0]}` : `${it.repRange[0]}–${it.repRange[1]}`) : 'reps';

  async function save() {
    const ww = String(w).trim(), rr = String(r).trim(), ss = String(sec).trim();
    let set: any = null;
    if (t === 'weight') { if (ww !== '' || rr !== '') set = { w: num(ww), r: num(rr) }; }
    else if (t === 'bw') { if (rr !== '') set = modeHasLoad(m) ? { m, w: num(ww), r: num(rr) } : { m, r: num(rr) }; }
    else if (t === 'amrap') { if (rr !== '') set = { r: num(rr) }; }
    else if (ss !== '') set = { sec: num(ss) };
    if (!set) { err = true; return; }
    const key = app.recKey(it);
    const ts = Date.now();
    const rec: Rec = { id: `${key}:${app.date}`, key, date: app.date, ts, updatedAt: ts, type: t, sets: [...(cur?.sets || []), set] };
    if (t === 'weight' || t === 'bw') rec.unit = cur?.unit || unit;
    await app.save(rec);
    (onsaved ?? onclose)();
  }
  function setUnit(u: string) { if (u && u !== unit) app.setUnit(it.exerciseId, u); }
  const inputCls = 'h-11 min-w-0 flex-1 text-center tabular px-1';
  // a day's record keeps the unit it was started with
  // svelte-ignore state_referenced_locally
  const unitLocked = !!cur?.sets?.length;
  const shownUnit = $derived(unitLocked ? cur!.unit || 'kg' : unit);
</script>

<div class="set-form">
  <div class="mb-2 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">Set {setNo}<span class="font-medium normal-case tracking-normal text-dim"> · plan {it.sets}</span></div>
  {#if t === 'bw'}
    <ToggleGroup.Root type="single" value={m} onValueChange={(v) => v && (m = v as BwMode)} class="mode-tog mb-3 grid w-full grid-cols-4">
      {#each BW_MODES as bm}
        <ToggleGroup.Item value={bm.m} data-m={bm.m} class={cn('mt px-1', m === bm.m && 'on')} aria-label={bm.label}>{bm.short}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  {/if}
  {#if !unitLocked && (t === 'weight' || (t === 'bw' && modeHasLoad(m)))}
    <div class="unit-tog mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">
      <span>Unit</span>
      <ToggleGroup.Root type="single" value={unit} onValueChange={(v) => setUnit(v as string)}>
        {#each ['kg', 'lb'] as u}
          <ToggleGroup.Item value={u} data-u={u} class={cn('ut', unit === u && 'on')}>{u}</ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </div>
  {/if}
  <div class="setrow mb-2 flex items-center gap-2">
    {#if t === 'weight' || (t === 'bw' && modeHasLoad(m))}
      <Input class={cn('w', inputCls)} type="number" inputmode="decimal" placeholder={t === 'bw' ? (m === 'add' ? '+' : '−') + shownUnit : shownUnit} bind:value={w} oninput={() => (err = false)} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">{shownUnit}</span>
    {/if}
    {#if t === 'time'}
      <Input class={cn('sec', inputCls)} type="number" inputmode="numeric" placeholder="sec" bind:value={sec} oninput={() => (err = false)} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">sec</span>
    {:else}
      <Input class={cn('r', inputCls)} type="number" inputmode="numeric" placeholder={repHint} bind:value={r} oninput={() => (err = false)} />
      <span class="unit w-7 shrink-0 text-[11px] uppercase text-dim">rep</span>
    {/if}
  </div>
  {#if t === 'weight' || (t === 'bw' && modeHasLoad(m))}
    <p class="w-hint -mt-1 mb-2 text-[11px] text-dim">{weightHint(it.exerciseId, t === 'bw' ? m : undefined)}</p>
  {/if}
  {#if err}<p class="mb-2 text-xs text-destructive">Fill in the set first.</p>{/if}
  <div class="flex gap-2">
    <Button variant="outline" class="cancel h-12 flex-1 text-xs uppercase" onclick={onclose}>Cancel</Button>
    <Button class="save h-12 flex-[2] text-sm font-extrabold uppercase tracking-[.06em]" onclick={save}>Save set</Button>
  </div>
</div>
