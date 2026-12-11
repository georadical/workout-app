<script lang="ts">
  import type { Session } from '$lib/catalog';
  import { getLogs, latest, type Rec } from '$lib/db';
  import { todayStr } from '$lib/logic';
  import { app } from '$lib/state.svelte';
  import * as Card from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import SaveButton from './SaveButton.svelte';

  let { cardio }: { cardio: NonNullable<Session['cardio']> } = $props();
  let open = $state(false);
  let last = $state<Rec | undefined>();
  let f = $state({ min: '', km: '', vmax: '', avgHr: '', peakHr: '', modality: '' });

  $effect(() => { app.version; getLogs(app.cardioKey).then((l) => (last = latest(l))); });

  const lastText = $derived.by(() => {
    const x = last?.fields || {}; const b: string[] = [];
    if (x.min != null) b.push(x.min + ' min'); if (x.km != null) b.push(x.km + ' km'); if (x.vmax != null) b.push(x.vmax + ' km/h');
    if (x.avgHr != null) b.push('avg ' + x.avgHr); if (x.peakHr != null) b.push('peak ' + x.peakHr); if (x.modality) b.push(x.modality);
    return b.join(' · ');
  });
  const pv = $derived(last?.fields || {});

  async function save() {
    const out: Record<string, any> = {};
    (['min', 'km', 'vmax', 'avgHr', 'peakHr'] as const).forEach((k) => { const v = String(f[k]).trim(); if (v !== '' && !isNaN(+v)) out[k] = +v; });
    if (f.modality.trim() !== '') out.modality = f.modality.trim();
    if (!Object.keys(out).length) return false;
    const key = app.cardioKey;
    await app.save({ id: `${key}:${todayStr()}`, key, date: todayStr(), ts: Date.now(), kind: 'cardio', fields: out });
    return true;
  }
  const fields = [
    [['min', 'Time', 'min', 'decimal', 'cmin'], ['km', 'Distance', 'km', 'decimal', 'ckm'], ['vmax', 'Max spd', 'km/h', 'decimal', 'cvmax']],
    [['avgHr', 'Avg HR', 'bpm', 'numeric', 'cavg'], ['peakHr', 'Peak HR', 'bpm', 'numeric', 'cpeak']],
  ] as const;
</script>

<Card.Root id="cardioCard" class="mb-3.5 bg-gradient-to-br from-card to-secondary p-3.5">
  <div class="text-[10px] font-bold uppercase tracking-[.16em] text-warning">{cardio.type}</div>
  <h3 class="mt-1 mb-1 text-[15px] font-bold">{cardio.protocol}</h3>
  <p class="text-xs leading-snug text-muted-foreground">{cardio.description}</p>
  <div id="cardio-last" class="tabular mt-2 text-[11px] text-dim">
    {#if last && lastText}last <b class="font-semibold text-success">{last.date}</b>: {lastText}{:else}last: —{/if}
  </div>
  <Button id="cardioLogBtn" variant="outline" class="logbtn mt-3 w-full text-xs uppercase tracking-[.04em]" onclick={() => (open = !open)}>Log cardio</Button>
  {#if open}
    <div id="cardio-log" class="log open pt-3">
      {#each fields as row}
        <div class="mb-2 flex gap-2">
          {#each row as [k, label, ph, mode, cls]}
            <div class="min-w-0 flex-1">
              <Label class="mb-1 block">{label}</Label>
              <Input class="{cls} text-center" type="number" inputmode={mode} placeholder={String(pv[k] ?? ph)} bind:value={f[k]} />
            </div>
          {/each}
          {#if row.length === 2}
            <div class="min-w-0 flex-1">
              <Label class="mb-1 block">Modality</Label>
              <Input class="cmod text-center" type="text" placeholder={pv.modality ?? 'bike…'} bind:value={f.modality} />
            </div>
          {/if}
        </div>
      {/each}
      <SaveButton id="cardioSave" label="Save cardio" onsave={save} />
    </div>
  {/if}
</Card.Root>
