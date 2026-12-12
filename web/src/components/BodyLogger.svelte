<script lang="ts">
  import { allRecords, type Rec } from '$lib/db';
  import { MEASURES, convW, todayStr } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as ToggleGroup from '$lib/components/ui/toggle-group';
  import { cn } from '$lib/utils';
  import SaveButton from './SaveButton.svelte';

  let prev = $state<Record<string, number>>({});
  let vals = $state<Record<string, string>>({});
  $effect(() => {
    allRecords().then((all) => {
      const b = all.filter((r) => String(r.key) === 'body').sort((a, c) => (a.date! < c.date! ? -1 : 1));
      prev = b.length ? b[b.length - 1].m || {} : {};
    });
  });
  async function save() {
    const m: Record<string, number> = {};
    Object.entries(vals).forEach(([k, v]) => { const s = String(v ?? '').trim(); if (s !== '' && !isNaN(+s)) m[k] = +s; });
    if (!Object.keys(m).length) return false;
    // one record per day: merge with what was already logged today (e.g. weight in the morning, waist later)
    const id = `body:${todayStr()}`;
    const old = (await allRecords()).find((r) => r.id === id);
    const prevM = { ...(old?.m || {}) };
    if (prevM.bw != null && (old!.bwUnit || 'kg') !== app.bwUnit) prevM.bw = +convW(prevM.bw, old!.bwUnit || 'kg', app.bwUnit).toFixed(2);
    const rec: Rec = { id, key: 'body', date: todayStr(), ts: Date.now(), kind: 'body', bwUnit: app.bwUnit, m: { ...prevM, ...m } };
    await app.save(rec);
    return true;
  }
</script>

<div id="body-log" class="log open mb-4">
  <div class="unit-tog mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.1em] text-muted-foreground">
    <span>Bodyweight unit</span>
    <ToggleGroup.Root type="single" value={app.bwUnit} onValueChange={(v) => v && app.setBwUnit(v as string)}>
      {#each ['kg', 'lb'] as u}<ToggleGroup.Item value={u} data-u={u} class={cn('ut', app.bwUnit === u && 'on')}>{u}</ToggleGroup.Item>{/each}
    </ToggleGroup.Root>
  </div>
  {#each MEASURES as m (m.k)}
    {@const u = m.k === 'bw' ? app.bwUnit : m.unit}
    <div class="mb-2 flex items-center gap-2">
      <Label class="w-[90px] shrink-0">{m.label}</Label>
      <Input class="bm flex-1 text-center" data-k={m.k} type="number" inputmode="decimal" placeholder={String(prev[m.k] ?? u)} bind:value={vals[m.k]} />
      <span class="w-7 shrink-0 text-[11px] uppercase text-dim">{u}</span>
    </div>
  {/each}
  <SaveButton id="bodySave" label="Save body" onsave={save} />
</div>
